#!/usr/bin/env python3
"""Collect new reading candidates from RSS/Atom feeds, listing pages and Hacker News.

Writes data/candidates.json: items not already in docs/data/items.json and
published within --days. The daily routine summarises and scores them, then
appends them to docs/data/items.json. Standard library only.
"""
import argparse
import hashlib
import html
import json
import os
import re
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36 reading-list/1.0"
TRACKING = re.compile(r"^(utm_|ref$|ref_src$|source$|r$|s$|publication_id$|post_id$|isFreemail$|triedRedirect$)")
def _ssl_ctx():
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        ctx = ssl.create_default_context()
        if not ssl.get_default_verify_paths().cafile and os.path.exists("/etc/ssl/cert.pem"):
            ctx.load_verify_locations("/etc/ssl/cert.pem")
        return ctx


SSL_CTX = _ssl_ctx()
LINK_CAP = 15  # links checked per listing page per run (each needs a page fetch for its date)


def canon(url: str) -> str:
    p = urllib.parse.urlsplit(url.strip())
    q = [(k, v) for k, v in urllib.parse.parse_qsl(p.query) if not TRACKING.match(k)]
    path = p.path.rstrip("/") or "/"
    return urllib.parse.urlunsplit((p.scheme.lower(), p.netloc.lower().removeprefix("www."), path, urllib.parse.urlencode(q), ""))


def item_id(url: str) -> str:
    return hashlib.sha1(canon(url).encode()).hexdigest()[:12]


ALT_UA = "Mozilla/5.0 (compatible; reading-list/1.0; +https://github.com/viveksinha/reading-list)"


def get(url: str, timeout=20) -> bytes:
    try:
        data = _get(url, UA, timeout)
    except urllib.error.HTTPError as exc:
        if exc.code not in (400, 403, 406):
            raise
        data = _get(url, ALT_UA, timeout)  # some sites reject one UA or the other
    return data


def _get(url, ua, timeout):
    req = urllib.request.Request(url, headers={"User-Agent": ua, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as r:
        data = r.read()
    if data[:2] == b"\x1f\x8b":
        import gzip
        data = gzip.decompress(data)
    return data.lstrip(b"\xef\xbb\xbf \r\n\t")


def clean(text: str, limit=800) -> str:
    text = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", text or "", flags=re.S | re.I)
    text = html.unescape(re.sub(r"<[^>]+>", " ", text))
    text = re.sub(r"\s+", " ", text).strip()
    return text[:limit]


def parse_date(s: str):
    if not s:
        return None
    s = s.strip()
    try:
        d = parsedate_to_datetime(s)
    except (TypeError, ValueError):
        try:
            d = datetime.fromisoformat(s.replace("Z", "+00:00"))
        except ValueError:
            return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


DATE_PATTERNS = [  # best first: explicit publish metadata, then JSON, then a <time> tag
    r'<meta[^>]+(?:property|name|itemprop)="(?:article:published_time|og:published_time|datePublished|date|pubdate|publish-date|publication_date|parsely-pub-date|sailthru\.date|dc\.date)"[^>]+content="([^"]+)"',
    r'<meta[^>]+content="([^"]+)"[^>]+(?:property|name|itemprop)="(?:article:published_time|datePublished|pubdate|publish-date)"',
    r'"datePublished"\s*:\s*"([^"]+)"',
    r'"(?:publishedAt|published_at|publishDate|publishedOn|firstPublishedAt)"\s*:\s*"([^"]+)"',
    r'<time[^>]+datetime="([^"]+)"',
    r'<time[^>]*>\s*([A-Z][a-z]+ \d{1,2}, \d{4})\s*</time>',  # last resort: a visible date, e.g. "November 30, 2026"
]


def article_date(page: str):
    """Publish date from an article page's metadata, or None."""
    for pat in DATE_PATTERNS:
        for m in re.finditer(pat, page, flags=re.I):
            raw = m.group(1).strip()
            if re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw):
                raw += "T12:00:00+00:00"  # date only: assume midday UTC
            elif re.fullmatch(r"[A-Z][a-z]+ \d{1,2}, \d{4}", raw):
                try:
                    raw = datetime.strptime(raw, "%B %d, %Y").strftime("%Y-%m-%dT12:00:00+00:00")
                except ValueError:
                    continue
            d = parse_date(raw)
            if d and datetime(2000, 1, 1, tzinfo=timezone.utc) < d <= datetime.now(timezone.utc) + timedelta(days=1):
                return d
    return None


def local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def child(el, name):
    for c in el:
        if local(c.tag) == name:
            return c
    return None


def text_of(el, *names):
    for n in names:
        c = child(el, n)
        if c is not None and (c.text or "").strip():
            return c.text.strip()
    return ""


def parse_feed(data: bytes):
    root = ET.fromstring(data)
    entries = [e for e in root.iter() if local(e.tag) in ("item", "entry")]
    out = []
    for e in entries:
        link = text_of(e, "link")
        if not link:
            for c in e:
                if local(c.tag) == "link" and c.get("rel", "alternate") == "alternate" and c.get("href"):
                    link = c.get("href")
                    break
        if not link:
            continue
        desc = text_of(e, "encoded", "description", "summary", "content")
        out.append({
            "title": clean(text_of(e, "title"), 300),
            "url": link,
            "published": parse_date(text_of(e, "pubDate", "published", "updated", "date")),
            "excerpt": clean(desc),
        })
    return out


def fetch_feed(src):
    try:
        return src, parse_feed(get(src["url"])), None
    except Exception as exc:  # report and continue; one bad feed must not stop the run
        return src, [], f"{type(exc).__name__}: {exc}"


def fetch_page(src):
    try:
        body = get(src["url"]).decode("utf-8", "replace")
    except Exception as exc:
        return src, [], f"{type(exc).__name__}: {exc}"
    links = []
    for href in re.findall(r'href="([^"#?]+)"', body):
        if re.match(src["pattern"], href) and not (src.get("exclude") and re.match(src["exclude"], href)) and href not in links:
            links.append(href)
    out = []
    for href in links[:LINK_CAP]:
        url = src.get("base", "") + href
        slug = href.rstrip("/").rsplit("/", 1)[-1].replace("-", " ")
        # Listing pages carry no dates. Use the article's own publish date; no date = skip,
        # so an old post is never stamped with today's date.
        pub = None
        try:
            pub = article_date(get(url).decode("utf-8", "replace"))
        except Exception:
            pass
        if pub:
            out.append({"title": slug.capitalize(), "url": url, "published": pub, "excerpt": "", "needs_title": True})
    return src, out, None


def fetch_hn(cfg, since: datetime):
    q = urllib.parse.urlencode({
        "tags": "story",
        "numericFilters": f"created_at_i>{int(since.timestamp())},points>={cfg['min_points']}",
        "hitsPerPage": 300,
    })
    hits = json.loads(get(f"https://hn.algolia.com/api/v1/search_by_date?{q}"))["hits"]
    kws = [k.lower() for k in cfg["keywords"]]
    # General AI stories flood HN, so they need far more points than data and product stories.
    ai_kws = [k.lower() for k in cfg.get("ai_keywords", [])]
    ai_min = cfg.get("ai_min_points", cfg["min_points"])
    # Watch terms (people, publications) are taken at any score: their posts often get few points.
    watch = [w.lower() for w in cfg.get("watch", [])]
    for w in watch:
        wq = urllib.parse.urlencode({
            "query": w, "tags": "story", "restrictSearchableAttributes": "title",
            "numericFilters": f"created_at_i>{int(since.timestamp())}", "hitsPerPage": 50,
        })
        hits += json.loads(get(f"https://hn.algolia.com/api/v1/search_by_date?{wq}"))["hits"]
    out, seen = [], set()
    for h in hits:
        title = h.get("title") or ""
        t = f" {title.lower()} "
        if h["objectID"] in seen:
            continue
        if not any(k in t for k in kws + watch):
            if not (any(k in t for k in ai_kws) and (h.get("points") or 0) >= ai_min):
                continue
        seen.add(h["objectID"])
        hn_url = f"https://news.ycombinator.com/item?id={h['objectID']}"
        out.append({
            "title": title, "url": h.get("url") or hn_url,
            "published": datetime.fromtimestamp(h["created_at_i"], timezone.utc),
            "excerpt": "", "discussion_url": hn_url, "points": h.get("points"),
        })
    return out


def fetch_hf_papers(cfg, since: datetime):
    """Most-upvoted papers from Hugging Face Daily Papers (community-curated arXiv picks)."""
    papers = json.loads(get("https://huggingface.co/api/daily_papers?limit=100"))
    out = []
    for p in sorted(papers, key=lambda p: -p["paper"].get("upvotes", 0)):
        pub = parse_date(p.get("publishedAt", ""))
        if p["paper"].get("upvotes", 0) < cfg["min_upvotes"] or not pub or pub < since:
            continue
        out.append({
            "title": p["title"], "url": f"https://huggingface.co/papers/{p['paper']['id']}",
            "published": pub, "excerpt": clean(p.get("summary", "")),
            "points": p["paper"]["upvotes"], "image": p.get("thumbnail") or "",
        })
    return out[: cfg["max_per_run"]]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=3, help="look-back window")
    ap.add_argument("--out", default=str(ROOT / "data" / "candidates.json"))
    args = ap.parse_args()

    since = datetime.now(timezone.utc) - timedelta(days=args.days)
    cfg = json.loads((ROOT / "sources.json").read_text())
    items_path = ROOT / "docs" / "data" / "items.json"
    known = {canon(i["url"]) for i in json.loads(items_path.read_text())} if items_path.exists() else set()

    cands, errors, seen = [], {}, set(known)

    def add(src, entry, kind=None):
        key = canon(entry["url"])
        if key in seen:
            return
        seen.add(key)
        pub = entry.get("published")
        cands.append({
            "id": item_id(entry["url"]),
            "title": entry["title"], "url": entry["url"],
            "source_id": src["id"], "source": src["name"], "group": src["group"],
            "kind": kind or src["kind"],
            "published": (pub or datetime.now(timezone.utc)).isoformat(timespec="seconds"),
            "excerpt": entry.get("excerpt", ""),
            **({"discussion_url": entry["discussion_url"]} if entry.get("discussion_url") else {}),
            **({"points": entry["points"]} if entry.get("points") else {}),
            **({"needs_title": True} if entry.get("needs_title") else {}),
            **({"image": entry["image"]} if entry.get("image") else {}),
        })

    with ThreadPoolExecutor(max_workers=12) as pool:
        for src, entries, err in pool.map(fetch_feed, cfg["feeds"]):
            if err:
                errors[src["id"]] = err
            # Broad feeds can set "match", a regex on title + excerpt + URL, to keep only on-topic posts.
            match = re.compile(src["match"], re.I) if src.get("match") else None
            for e in entries:
                if match and not match.search(f"{e['title']} {e.get('excerpt', '')} {e['url']}"):
                    continue
                if e["published"] and e["published"] >= since:
                    add(src, e)
        for src, entries, err in pool.map(fetch_page, cfg.get("pages", [])):
            if err:
                errors[src["id"]] = err
            for e in entries:
                if e["published"] >= since:
                    add(src, e)

    try:
        hn_src = {"id": "hackernews", "name": "Hacker News", "group": "community", "kind": "community"}
        for e in fetch_hn(cfg["hackernews"], since):
            add(hn_src, e)
    except Exception as exc:
        errors["hackernews"] = f"{type(exc).__name__}: {exc}"

    if cfg.get("hf_papers"):
        try:
            hf_src = {"id": "hf-papers", "name": "Hugging Face Papers", "group": "ai", "kind": "paper"}
            for e in fetch_hf_papers(cfg["hf_papers"], since):
                add(hf_src, e)
        except Exception as exc:
            errors["hf-papers"] = f"{type(exc).__name__}: {exc}"

    cands.sort(key=lambda c: c["published"], reverse=True)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                               "since": since.isoformat(timespec="seconds"),
                               "errors": errors, "candidates": cands}, indent=1, ensure_ascii=False))
    print(f"{len(cands)} candidates since {since:%Y-%m-%d}; {len(errors)} source errors -> {out}", file=sys.stderr)
    for k, v in errors.items():
        print(f"  ! {k}: {v}", file=sys.stderr)


if __name__ == "__main__":
    main()
