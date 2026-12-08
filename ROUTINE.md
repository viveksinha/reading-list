# Daily update routine

Run by a scheduled Claude cloud routine once a day. Steps:

1. `python3 scripts/fetch.py --days 3` — writes `data/candidates.json` (RSS feeds, listing pages,
   Hacker News, Hugging Face daily papers). Already-published URLs are skipped automatically.
   Listing-page posts are dated from the article page; posts with no findable date are dropped.
2. **Gmail** — search `label:Newsletters newer_than:3d` in the connected Gmail account.
   - Skip any email whose article is already a candidate or already in `docs/data/items.json`
     (most Substack posts arrive by RSS too).
   - For the rest (email-only newsletters, Blind digests, links the owner emailed to the
     `+reading` address), take the public article URL, its title and the publication name.
     Use `kind: "saved"` for links the owner sent to themselves, otherwise `kind: "newsletter"`.
   - Never copy email addresses, unsubscribe links, tracking or redirect URLs, or the email text.
3. Score every candidate and Gmail item using `interests.md` and write `data/scored.json`
   (`id`, `summary`, `category`, `importance`, `tags`; full item fields for Gmail items; `skip: true`
   for non-articles and the low-level posts listed in `interests.md`; `story` when several items cover the same news, including items already
   on the site). Then run `python3 scripts/merge.py`.
   Then run `python3 scripts/enrich.py`: preview images, reading times, new source logos
   (`docs/logos/`), a date check against each new article page, and the Atom feed (`docs/feed.xml`).
   Then write `docs/data/brief.json` as described in `interests.md` (picks from the last 3 days only).
   On Mondays, also write `docs/data/weekly.json`: the top 10 of the week that just ended
   (rules in `interests.md`, "Weekly top 10").
3a. **New sources** — for each Hacker News or Gmail item scored Must read or Worth it whose site is
   not in `sources.json`, check the site for an RSS/Atom feed (`<link rel="alternate">` or `/feed.xml`,
   `/rss`, `/index.xml`). If it is a blog or newsletter that publishes regularly on topics in
   `interests.md`, add it to `feeds` (company blogs, labs and personal blogs only; no news aggregators).
   Commit `sources.json` with the daily update.
4. Privacy check before committing — this must print nothing:
   `grep -niE '@gmail|wiki\.viveksinha|unsubscribe|substack\.com/redirect|list-manage' docs/data/*.json docs/feed.xml`
5. Commit `docs/data/`, `docs/logos/` and `docs/feed.xml` as `Daily update YYYY-MM-DD` and push to `main`.
   GitHub Pages republishes the site on push.
