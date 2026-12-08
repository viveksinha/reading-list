# Reading List

A daily, scored digest of writing on data infrastructure, AI, product and the future of technology, published at
**https://viveksinha.github.io/reading-list/**.

Each item is a short, machine-written summary with a link to the original. Nothing here
republishes the source text.

## How it works

```
sources.json ──► scripts/fetch.py ──► data/candidates.json ─┐
Gmail "Newsletters" label (email-only sources) ─────────────┤
                                                            ▼
                      Claude routine scores with interests.md ──► scripts/merge.py ──► docs/data/items.json ──► GitHub Pages
```

- **Sources:** company engineering blogs, AI labs, data and PM newsletters, science and
  progress writing, philosophy magazines, and writing on how AI is changing defence, medicine,
  the economy and welfare (via RSS), Hacker News (keyword + points filter), Hugging Face daily
  papers, and email-only newsletters.
- **High level only:** implementation internals, release notes, tutorials, CVE write-ups and
  customer case studies are skipped (rules in `interests.md`).
- **Annuities & Insurance:** a separate list behind a filter (off by default) for the US annuity and life
  insurance market (Wink, Retirement Income Journal, and annuity posts filtered from
  InvestmentNews and Insurance Business). Its items stay out of the main list, the daily brief and the RSS feed.
- **Scoring:** one of 16 categories, importance 1–3 (Must read / Worth it / Skim), 2–4 tags, and a
  `story` key when several sources cover the same news. The routine also writes a daily brief,
  and on Mondays a weekly top 10.
- **Daily cap:** `merge.py` keeps at most 10 Must read / Worth it cards per day, no more than 20%
  of them general AI or philosophy; the rest show as Skim. Hacker News AI stories need 150+ points.
- **Dates:** every item carries the article's own publish date. Listing-page posts without one
  are dropped rather than stamped with the day they were found.
  The rubric lives in [`interests.md`](interests.md).
- **Daily update:** see [`ROUTINE.md`](ROUTINE.md).

## Folder map

```
docs/            the site (GitHub Pages root): index.html, style.css, app.js, feed.xml (Atom),
                 data/items.json, data/brief.json, data/weekly.json, logos/
scripts/         fetch.py (collect candidates), merge.py (add scored items to the site),
                 enrich.py (preview images, reading times, logos, date check, feed)
sources.json     feeds, listing pages and Hacker News filter
interests.md     reader profile, categories, importance rubric, summary style
ROUTINE.md       the daily routine's steps
```

## Run locally

```
python3 scripts/fetch.py --days 7        # collect candidates
python3 -m http.server -d docs 8000      # preview the site at http://localhost:8000
```

## Reader features

- Three views: **All**, **Work** (data infrastructure and the data vendors' blogs) and
  **Top 10 this week** (ranked picks for the last full week).
- A daily brief at the top: what changed, with 3–5 picks.
- "New since your last visit" count and a New filter; stories covered by several sources show as
  one card with "Also covered by".
- Reading time on each card and a Quick / Long length filter; trending topics for the week.
- Keyboard: `j`/`k` move, `o` opens, `s` stars, `m` marks read, `c` copies a link, `/` searches,
  `?` lists keys. Links to a single pick (`#a-<id>`) scroll to and highlight it.
- Filters by importance, time range, read state and five category groups; star and mark-as-read;
  source logos and thumbnails; five themes, four text sizes, sans or serif, compact spacing.
- Shareable views: the URL tracks view, category group, length, importance and sort, e.g.
  `?view=work&cat=data-analytics&len=quick&imp=must-read&sort=important`. Old single-category
  links (`?cat=lakehouse`) open that category's group.
  `?cat=annuities-insurance` opens the Annuities & Insurance list. A link with any of these sets
  them all (missing ones use defaults); a bare link keeps the visitor's saved filters.
- RSS: [`feed.xml`](https://viveksinha.github.io/reading-list/feed.xml) carries Must read and Worth it picks.

Reading state and settings stay in your browser.
