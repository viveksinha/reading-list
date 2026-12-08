#!/usr/bin/env python3
"""Merge scored candidates into docs/data/items.json.

Input: data/scored.json, a list of {"id", "summary", "category", "importance", "tags"}
(optionally "title" to fix a scraped title, "story" to group posts about the same news,
or "skip": true to drop an item). Each new item gets "added" (when it joined the site).
An entry whose id is already on the site only sets that item's "story" key.
Extra items with no candidate (e.g. from Gmail) must carry the full item fields:
id, title, url, source, kind, published, summary, category, importance, tags.

After merging, the daily cap runs over the whole list (see cap()): at most DAILY_CAP
Must read / Worth it cards per publish day, and at most LIGHT_SHARE of them from the
general AI and philosophy categories. Items over the cap drop to Skim and keep their
scored importance in "capped_from", so a later run can restore them.
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from fetch import canon, item_id  # noqa: E402

CATEGORIES = {
    "Real-time Analytics", "Streaming", "Lakehouse", "Data Engineering", "Databases & Systems",
    "AI Models & Research", "AI Engineering", "AI Industry", "Product Management",
    "Growth & GTM", "Strategy & Markets", "Engineering Culture", "Philosophy & Ideas", "AI & Society",
    "Science & Progress", "Annuities & Insurance",
}
DAILY_CAP = 10
LIGHT = {"AI & Society", "AI Industry", "Philosophy & Ideas"}  # general AI and philosophy
LIGHT_SHARE = 0.2
WORK_CATEGORIES = {"Real-time Analytics", "Streaming", "Lakehouse", "Data Engineering", "Databases & Systems"}
ANNUITY = "Annuities & Insurance"  # its own list, outside the cap
KEEP = ("id", "title", "url", "source", "source_id", "group", "kind", "published",
        "summary", "category", "importance", "tags", "discussion_url", "points",
        "story", "image", "minutes", "added", "capped_from")


def cap(items):
    """Keep at most DAILY_CAP cards a day at importance 2+, and at most LIGHT_SHARE of them light.

    A card is one item, or every item sharing a story key (counted once, on its first day).
    Within a day, cards rank by importance, then how many sources covered the story,
    then work topics first, then Hacker News points. Returns how many items were demoted.
    """
    for it in items:  # start from the scored importance every run
        if "capped_from" in it:
            it["importance"] = it.pop("capped_from")
    cards = {}
    for it in items:
        if it.get("category") == ANNUITY:
            continue
        cards.setdefault(it.get("story") or it["id"], []).append(it)
    by_day = {}
    for members in cards.values():
        day = min(m["published"][:10] for m in members)
        by_day.setdefault(day, []).append(members)
    demoted = 0
    for day_cards in by_day.values():
        def rank(members):
            lead = max(members, key=lambda m: m["importance"])
            return (-lead["importance"], -len(members),
                    lead.get("category") not in WORK_CATEGORIES and lead.get("group") != "data",
                    -(lead.get("points") or 0))
        ranked = [c for c in sorted(day_cards, key=rank) if max(m["importance"] for m in c) >= 2]
        is_light = lambda c: max(c, key=lambda m: m["importance"])["category"] in LIGHT  # noqa: E731
        light = [c for c in ranked if is_light(c)]
        other = [c for c in ranked if not is_light(c)]
        # Light cards may be at most LIGHT_SHARE of the day's cards, so a quiet day gets fewer.
        n_light = min(len(light), int(DAILY_CAP * LIGHT_SHARE),
                      int(min(len(other), DAILY_CAP) * LIGHT_SHARE / (1 - LIGHT_SHARE)))
        n_other = min(len(other), DAILY_CAP - n_light)
        for c in light[n_light:] + other[n_other:]:
            for m in c:
                if m["importance"] >= 2:
                    m["capped_from"] = m["importance"]
                    m["importance"] = 1
                    demoted += 1
    return demoted


def main():
    cand_path = ROOT / "data" / "candidates.json"
    scored_path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "data" / "scored.json"
    items_path = ROOT / "docs" / "data" / "items.json"

    cands = {c["id"]: c for c in json.loads(cand_path.read_text())["candidates"]} if cand_path.exists() else {}
    items = json.loads(items_path.read_text()) if items_path.exists() else []
    known = {canon(i["url"]) for i in items}
    by_id = {i["id"]: i for i in items}

    added, grouped, problems = 0, 0, []
    for s in json.loads(scored_path.read_text()):
        if s.get("skip"):
            continue
        if s.get("id") in by_id:  # already on the site: only a story key can change
            if s.get("story"):
                by_id[s["id"]]["story"] = s["story"]
                grouped += 1
            continue
        base = dict(cands.get(s.get("id"), {}))
        base.update({k: v for k, v in s.items() if v not in (None, "")})
        base.pop("needs_title", None)
        if not base.get("url") or not base.get("title"):
            problems.append(f"{s.get('id')}: missing url/title")
            continue
        base["id"] = base.get("id") or item_id(base["url"])
        if base.get("category") not in CATEGORIES:
            problems.append(f"{base['id']}: unknown category {base.get('category')!r}")
            continue
        base["importance"] = max(1, min(3, int(base.get("importance", 1))))
        if canon(base["url"]) in known:
            continue
        known.add(canon(base["url"]))
        base["added"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        items.append({k: base[k] for k in KEEP if k in base})
        added += 1

    demoted = cap(items)
    items.sort(key=lambda i: i["published"], reverse=True)
    items_path.write_text(json.dumps(items, indent=1, ensure_ascii=False) + "\n")
    print(f"added {added}; grouped {grouped} existing; total {len(items)}; {demoted} over the daily cap shown as Skim")
    for p in problems:
        print("  !", p)


if __name__ == "__main__":
    main()
