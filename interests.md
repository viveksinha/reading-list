# Reader profile and scoring guide

The main list is for a reader who follows data infrastructure first: real-time OLAP, streaming
(Kafka, Kinesis, Flink), lakehouse and open table formats (Iceberg, Delta, Hudi, Unity / Polaris /
Glue catalogs), query engines and cloud data platforms, and AI on top of data (agents, MCP,
text-to-SQL, observability). The vendors in this market and their moves matter most. After that come
how AI systems are built, product management craft, B2B SaaS growth and pricing, and where technology
is heading. General AI news, AI and society, and philosophy are a small side dish, not the main course
(see "Daily cap").

A separate **Annuities & Insurance** section serves a second reader: a competitive analyst and
strategist in the US annuity market. It sits behind its own filter (off by default), hidden from the main list and the
RSS feed, and is scored by its own rules below.

## Categories (pick exactly one)

| Category | Covers |
|---|---|
| Real-time Analytics | OLAP engines, Pinot, Druid, ClickHouse, user-facing analytics, observability data |
| Streaming | Kafka, Flink, Kinesis, CDC, stream processing |
| Lakehouse | Iceberg, Delta, Hudi, Parquet, catalogs, warehouses, Databricks/Snowflake platform news |
| Data Engineering | pipelines, dbt, orchestration, data quality, data teams |
| Databases & Systems | storage engines, distributed systems, performance, infra engineering |
| AI Models & Research | model releases, benchmarks, research papers, training |
| AI Engineering | agents, MCP, RAG, evals, LLM apps, AI coding tools, AI for data |
| AI Industry | AI company strategy, policy, funding, market moves |
| Product Management | PM craft, discovery, roadmaps, PM careers, product leadership |
| Growth & GTM | pricing, PLG, marketing, sales, SaaS metrics |
| Strategy & Markets | tech strategy, market analysis, cloud/SaaS market, competitive moves |
| Engineering Culture | eng management, careers, org design, developer productivity |
| Science & Progress | science news, energy, chips and hardware, biotech, progress studies, how technology changes the economy |
| AI & Society | how AI changes defence and security, medicine and health, the economy and jobs, welfare and social security, poverty and opportunity, governance and law |
| Philosophy & Ideas | philosophy, ethics, mind and consciousness, meaning, history of ideas, AI and what it means to be human |
| Annuities & Insurance | US annuities (fixed, indexed, RILA, variable, MYGA, income), life insurers and their strategy, sales data, regulation, private-equity and reinsurance moves |

## Importance (1-3)

- **3 = Must read.** Moves that shift the data infrastructure market (vendor launches, funding and
  M&A, real-time / lakehouse / streaming shifts, AI-on-data moves by major vendors), major AI model
  or platform shifts, or exceptional PM / strategy writing.
- **2 = Worth reading.** The bar is high: something a busy reader would regret missing this week.
  An original argument, new data, or a material announcement, on a core topic. A solid, competent
  post that adds nothing new is 1. When unsure between 1 and 2, pick 1.
- **1 = Skim.** Tangential, promotional, routine release notes, tutorials, news recaps, takes on
  news already covered elsewhere, or weak relevance.

Vendor marketing posts default to 1 unless they announce something material.

## Daily cap

`scripts/merge.py` shows at most **10** Must read / Worth it cards per publish day, and at most
**20%** of them from AI & Society, AI Industry and Philosophy & Ideas. The rest drop to Skim
(their scored importance is kept in `capped_from`). Ties go to the story covered by more sources,
then data topics, then Hacker News points. Score honestly; the cap does the trimming. Annuities &
Insurance is outside the cap.

## Keep it high level (skip low-level posts)

The site is for big-picture reading, not implementation detail. Mark these `skip: true`:

- Implementation internals: compilers, CPU instructions, SIMD, data-structure tweaks, kernel and
  storage-engine code, benchmarks of one function, debugging war stories.
- Version bumps and release notes of tools and libraries (e.g. `datasette-charts 0.4a0`).
- Tutorials, how-tos, setup guides, "beginner's guide", single-feature walkthroughs.
- Security advisories and CVE write-ups; incident post-mortems unless the outage was industry news.
- Customer case studies and integration posts ("How X cut test time with Y").
- Show HN side projects, unless the idea itself is a notable shift.

Keep architecture shifts, product and platform launches, market and strategy moves, and essays on
where a field is going.

**ClickHouse** posts are kept only when high level: company strategy, funding and partnerships,
major product launches, and essays on where analytics is heading. Skip their engineering deep
dives, Postgres feature notes, testing and tooling posts, integrations and tutorials.

Science & Progress is scored like Philosophy & Ideas: a deep piece on where technology, science or
the economy is heading is 2, an exceptional one is 3; routine science news is 1.

Papers (Hugging Face daily papers) are 2 when the result could change how AI systems are built or
used, 3 only for a clear step change; incremental benchmark papers are 1.

AI & Society is scored on depth, not work relevance: a serious analysis of how AI is changing a
part of society (defence, medicine, jobs, welfare, inequality, law) is 2; an exceptional or widely
consequential one is 3; news items, op-eds without evidence and pieces where AI is incidental are 1.
Defence pieces with no technology angle are skipped.

Philosophy & Ideas is scored on its own terms, not work relevance: a deep, original essay is 2,
an exceptional one (or one on AI and mind/ethics) is 3; book reviews, news and light pieces are 1.

## Annuities & Insurance

Scored for a competitive analyst and strategist in the US annuity market, not for the main reader.
Use this category only for US life and annuity business; P&C, health, auto, home and Medicare
items are skipped. The "keep it high level" rules above do not apply here: carrier news *is*
the competitive intelligence.

- **3 = Must read.** Quarterly sales results and rankings (LIMRA, Wink, Beacon), product launches,
  repricing or withdrawals by major carriers, M&A and private-equity or asset-manager deals for
  insurers (Apollo/Athene, KKR/Global Atlantic, Brookfield, Blackstone), offshore or Bermuda
  reinsurance, ratings actions on major carriers, and rules that change how annuities are sold
  (DOL fiduciary rule, NAIC best-interest model, SEC rules for RILAs, state laws).
- **2 = Worth reading.** Analysis of market trends (rates and spreads, distribution shifts,
  in-plan annuities, RIA and fee-based annuities, longevity and income design), executive moves
  at top carriers, earnings commentary on annuity books, private-credit risk in insurer portfolios.
- **1 = Skim.** Routine hires and awards, small carriers, single-advisor opinion pieces.
- **Skip:** consumer explainers ("How much does a $100,000 annuity pay"), agent sales tips,
  lead-generation posts and anything outside the US market.

Tags: 2-4 lowercase keywords, the first naming the product or theme: `fia`, `rila`, `myga`,
`variable`, `income`, `life`, `regulation`, `pe-insurers`, `reinsurance`, `sales-data`,
`distribution` or `ratings`. Add the carrier name when one is central (`athene`, `jackson`).

## People to watch

Original essays, talks and long interviews by these people are importance 3. Link posts, short
notes and reposts from prolific writers (e.g. Simon Willison) keep normal scoring.

**AI**
- Cat Wu (Claude Code / Cowork product lead at Anthropic; Core Products PM lead at OpenAI from Nov 2026)
- Andrej Karpathy, Sam Altman, Dario Amodei, Demis Hassabis, Ilya Sutskever
- Leopold Aschenbrenner (Situational Awareness LP; his blog and quarterly fund letters)
- Mike Krieger, Kevin Weil, Fidji Simo, Boris Cherny (AI product leaders)
- Simon Willison, Ethan Mollick, Nathan Lambert, Jack Clark, Dwarkesh Patel, swyx
- Chip Huyen, Eugene Yan, Hamel Husain, Jason Liu, Lilian Weng, Andrew Ng, Sebastian Raschka

**Product**
- Marty Cagan, Teresa Torres, Lenny Rachitsky, Shreyas Doshi, Julie Zhuo, John Cutler
- April Dunford, Elena Verna, Kyle Poyar, Andrew Chen, Casey Winters, Ben Thompson

## Summary style

Two sentences, max ~45 words, in plain words: what it says, then why it matters. The site is
public, so write for any technical reader: no "this reader", "your product" or "your team".
No hype, no "this article explores". Don't copy the source text.
Tags: 2-4 lowercase keywords (e.g. `iceberg`, `pricing`, `agents`). For AI & Society, the first tag
is the area: `defence`, `medicine`, `economics`, `jobs`, `welfare`, `inequality`, `education`, `climate`,
`governance` or
`humanity`. For Philosophy & Ideas on AI, include `ai-philosophy`.

## Same story, several sources

When two or more items (new or already in `docs/data/items.json`) cover the same event or
announcement, give each the same `story` key: a short kebab-case slug such as `anthropic-ipo`.
The site shows one card per story and lists the other sources on it. Different angles on a broad
topic (two essays about agents) are not one story.

## Dates

`published` must be the article's own publish date. Never use the day it was found. If an item's
page shows it is older than its feed date, use the page date. An old post re-shared on Hacker
News or Lobsters keeps the discussion date, since that is when it surfaced.

## Daily brief

After scoring, write `docs/data/brief.json`:

```json
{"date": "YYYY-MM-DD", "headline": "...", "text": "...", "picks": ["<id>", "..."]}
```

- `picks`: 3-5 ids of the most important items **published in the last 3 days**, at importance 2
  or 3 after the cap, at most one from AI & Society, AI Industry or Philosophy & Ideas, never from
  Annuities & Insurance (the brief belongs to the main list) (check each
  item's `published`; never pick an older item, however important).
- `headline`: one line, under 90 characters, naming what changed, not a teaser.
- `text`: 2-3 plain sentences tying the picks together. State only what the picked items say,
  and don't call anything "this week" or "today" unless its `published` date says so.

## Weekly top 10

On Mondays (or if `docs/data/weekly.json` covers an older week), write the top 10 of the week
that just ended, Monday to Sunday:

```json
{"week_start": "YYYY-MM-DD", "week_end": "YYYY-MM-DD", "headline": "...", "text": "...", "picks": ["<id>", "..."]}
```

- `picks`: exactly 10 ids, best first, from items **published in that week** at importance 2 or 3,
  never from Annuities & Insurance. One pick per story. At most two from AI & Society, AI Industry
  or Philosophy & Ideas; lead with data infrastructure and the vendors in it when the week had any.
- `headline`: one line, under 90 characters, naming the week's main shift.
- `text`: 2-3 plain sentences on what the week added up to, stating only what the picks say.
