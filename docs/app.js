(() => {
  "use strict";

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  };

  const DEFAULT_FILTERS = { tab: "main", view: "all", importance: "2", when: "30", show: "all", len: "any", sort: "new", cats: [], q: "" };
  // The sidebar filters by these groups; cards still show the finer category.
  const GROUPS = {
    "Data & Analytics": ["Real-time Analytics", "Streaming", "Lakehouse", "Data Engineering", "Databases & Systems"],
    "AI Engineering & Research": ["AI Models & Research", "AI Engineering"],
    "AI Industry & Society": ["AI Industry", "AI & Society"],
    "Product & Strategy": ["Product Management", "Growth & GTM", "Strategy & Markets", "Engineering Culture"],
    "Science & Ideas": ["Science & Progress", "Philosophy & Ideas"],
  };
  const groupOf = (c) => Object.keys(GROUPS).find((g) => GROUPS[g].includes(c)) || c;
  // Work view: data infrastructure topics, plus anything from the data vendors' own blogs.
  const isWork = (it) => groupOf(it.category) === "Data & Analytics" || it.group === "data";
  // Annuities & Insurance items show only when that filter is on (off by default), and then alone.
  const ANNUITY = "Annuities & Insurance";
  const onTab = (it) => (it.category === ANNUITY) === (filters.tab === "annuity");
  // Filters live in the URL so any view can be shared, e.g. ?view=work&cat=data-analytics&imp=must-read
  // (?cat=annuities-insurance opens that list). Only non-default values are written.
  const slug = (c) => c.toLowerCase().replace(/&/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const IMP = { 3: "must-read", 2: "worth-it", 1: "all" };
  const SORT = { new: "newest", imp: "important" };
  const keyOf = (map, v) => Object.keys(map).find((k) => map[k] === v);
  // A link with any filter parameter sets all of these filters (missing ones fall back to defaults);
  // a bare link keeps the visitor's saved filters.
  function readUrl() {
    const p = new URLSearchParams(location.search);
    if (!["cat", "len", "imp", "sort", "view"].some((k) => p.has(k))) return;
    const list = (k) => (p.get(k) || "").split(",").filter(Boolean);
    // Old links name a single category (?cat=lakehouse): open its group.
    const names = new Map([[slug(ANNUITY), ANNUITY],
      ...Object.keys(GROUPS).map((g) => [slug(g), g]),
      ...Object.values(GROUPS).flat().map((c) => [slug(c), groupOf(c)])]);
    const cats = [...new Set(list("cat").map((s) => names.get(s)).filter(Boolean))];
    filters = { ...filters,
      tab: cats.includes(ANNUITY) ? "annuity" : "main",
      view: ["work", "week"].includes(p.get("view")) && !cats.includes(ANNUITY) ? p.get("view") : "all",
      cats: cats.filter((c) => c !== ANNUITY),
      len: ["quick", "long"].includes(p.get("len")) ? p.get("len") : DEFAULT_FILTERS.len,
      importance: keyOf(IMP, p.get("imp")) || DEFAULT_FILTERS.importance,
      sort: keyOf(SORT, p.get("sort")) || DEFAULT_FILTERS.sort };
  }
  function syncUrl() {
    const cats = filters.tab === "annuity" ? [ANNUITY] : filters.cats;
    const parts = [];
    if (filters.view !== "all") parts.push(`view=${filters.view}`);
    if (cats.length) parts.push(`cat=${cats.map(slug).join(",")}`);
    if (filters.len !== DEFAULT_FILTERS.len) parts.push(`len=${filters.len}`);
    if (filters.importance !== DEFAULT_FILTERS.importance) parts.push(`imp=${IMP[filters.importance]}`);
    if (filters.sort !== DEFAULT_FILTERS.sort) parts.push(`sort=${SORT[filters.sort]}`);
    const search = parts.length ? `?${parts.join("&")}` : "";
    if (search !== location.search) history.replaceState(null, "", `${location.pathname}${search}${location.hash}`);
  }
  const DEFAULT_PREFS = { v: 2, theme: "sepia", size: "m", font: "sans", density: "comfortable" };

  let items = [];
  let byId = new Map();
  const byStory = new Map(); // story key -> every item covering it
  let logos = {};
  let brief = null;
  let weekly = null;
  let kbId = null; // card selected with j/k
  const genericImages = new Set(); // share images reused by 3+ posts are site banners, not article art
  let filters = { ...DEFAULT_FILTERS, ...store.get("rl.filters", {}), q: "" };
  if (filters.show === "new") filters.show = "all";
  delete filters.kinds; // the Type filter is gone
  filters.cats = (filters.cats || []).filter((g) => g in GROUPS); // saved filters may hold old categories
  const saved = store.get("rl.prefs", {});
  if (saved.v !== 2) { delete saved.theme; saved.v = 2; } // Sepia became the default in v2
  let prefs = { ...DEFAULT_PREFS, ...saved };
  const read = new Set(store.get("rl.read", []));
  const starred = new Set(store.get("rl.starred", []));

  // ---------- visits: what is new since last time ----------
  const visit = store.get("rl.visit", {});
  const now = Date.now();
  if (visit.last && now - visit.last > 30 * 60e3) visit.prev = visit.last; // a gap of 30+ min is a new visit
  visit.last = now;
  store.set("rl.visit", visit);
  let since = visit.prev || 0;
  const stamp = (it) => new Date(it.added || it.published).getTime();
  const isNew = (it) => since > 0 && stamp(it) > since && !read.has(it.id);

  // ---------- rendering helpers ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const day = (iso) => new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  // Calendar days between a date and today, in the reader's time zone.
  const daysAgo = (iso) => Math.round((new Date(new Date().toDateString()) - new Date(new Date(iso).toDateString())) / 864e5);
  function rel(iso) {
    const d = daysAgo(iso);
    if (d <= 0) return "today";
    if (d === 1) return "yesterday";
    if (d < 7) return `${d}d ago`;
    const opts = { month: "short", day: "numeric" };
    if (new Date(iso).getFullYear() !== new Date().getFullYear()) opts.year = "numeric";
    return new Date(iso).toLocaleDateString(undefined, opts);
  }
  function dayLabel(iso) {
    const d = daysAgo(iso);
    if (d <= 0) return "Today";
    if (d === 1) return "Yesterday";
    return new Date(iso).getFullYear() !== new Date().getFullYear()
      ? new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : day(iso);
  }
  const ICON = {
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.5 9.7l5.9-.9z"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18.5V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8z"/></svg>',
    link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  };

  // ---------- filtering ----------
  function matches(it, ignore) {
    if (ignore !== "tab" && !onTab(it)) return false;
    if (filters.view === "work" && !isWork(it)) return false;
    if (ignore !== "importance" && it.importance < +filters.importance) return false;
    if (filters.when !== "all" && Date.now() - new Date(it.published) > filters.when * 864e5) return false;
    if (ignore !== "show") {
      if (filters.show === "unread" && read.has(it.id)) return false;
      if (filters.show === "new" && !isNew(it)) return false;
      if (filters.show === "starred" && !starred.has(it.id)) return false;
    }
    if (filters.len === "quick" && !(it.minutes > 0 && it.minutes < 5)) return false;
    if (filters.len === "long" && !(it.minutes >= 10)) return false;
    if (ignore !== "cats" && it.category !== ANNUITY && filters.cats.length && !filters.cats.includes(groupOf(it.category))) return false;
    if (filters.q) {
      const hay = `${it.title} ${it.summary} ${it.source} ${it.category} ${(it.tags || []).join(" ")}`.toLowerCase();
      if (!filters.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  }

  function render() {
    document.body.dataset.view = filters.view;
    if (filters.view === "week") return renderWeek();
    let list = items.filter((it) => matches(it));
    if (filters.sort === "imp") list.sort((a, b) => b.importance - a.importance || b.published.localeCompare(a.published));
    // One card per story: the most important post leads, the rest are listed on it.
    const lead = new Map();
    for (const it of list) if (it.story && (!lead.has(it.story) || it.importance > lead.get(it.story).importance)) lead.set(it.story, it);
    list = list.filter((it) => !it.story || lead.get(it.story) === it);

    $("#top").innerHTML = scopeBar() + newBar() + briefHtml() + trendHtml();
    $("#count").textContent = `${list.length} ${list.length === 1 ? "article" : "articles"}`;
    const out = [];
    let lastDay = "";
    for (const it of list) {
      if (filters.sort === "new") {
        const d = dayLabel(it.published);
        if (d !== lastDay) { out.push(`<h2 class="day">${esc(d)}</h2>`); lastDay = d; }
      }
      out.push(card(it));
    }
    $("#items").innerHTML = out.length ? out.join("") :
      `<div class="empty"><p><strong>Nothing matches these filters.</strong></p><p>Try “All” importance or a longer time range.</p><button class="link-btn" data-reset>Reset filters</button></div>`;
    if (kbId) $(`.card[data-id="${kbId}"]`)?.classList.add("kb");

    renderChips();
    syncSegs();
    const active = (filters.importance !== DEFAULT_FILTERS.importance) + (filters.when !== DEFAULT_FILTERS.when) +
      (filters.show !== "all") + (filters.len !== "any") + filters.cats.length + (filters.tab !== "main");
    const b = $("#filterBadge");
    b.hidden = !active; b.textContent = active;
    save();
  }
  function save() {
    store.set("rl.filters", { ...filters, q: "" });
    syncUrl();
  }

  // ---------- weekly top 10: a fixed, ranked list; the sidebar filters do not apply ----------
  function renderWeek() {
    const picks = weekly ? weekly.picks.map((id) => byId.get(id)).filter(Boolean) : [];
    const range = weekly ? `${day(`${weekly.week_start}T12:00:00`)} – ${day(`${weekly.week_end}T12:00:00`)}` : "";
    $("#top").innerHTML = weekly ? `<section class="brief" aria-labelledby="weekTitle">
      <div class="brief-head"><span class="kicker">Top 10 of the week · ${esc(range)}</span></div>
      <h2 id="weekTitle">${esc(weekly.headline)}</h2>
      <p>${esc(weekly.text)}</p></section>` : "";
    $("#count").textContent = "";
    $("#items").innerHTML = picks.length ? picks.map((it, i) => card(it, i + 1)).join("") :
      `<div class="empty"><p><strong>No weekly top 10 yet.</strong></p><p>It is written every Monday for the week before.</p></div>`;
    if (kbId) $(`.card[data-id="${kbId}"]`)?.classList.add("kb");
    renderChips();
    syncSegs();
    save();
  }

  // ---------- top of the list: filter scope, new since last visit, daily brief, trending ----------
  function scopeBar() {
    if (filters.tab !== "annuity") return "";
    return `<div class="newbar" role="status"><span>Showing <strong>${esc(ANNUITY)}</strong> only</span>
      <span class="newbar-acts"><button class="link-btn" data-tab-toggle>Back to the reading list</button></span></div>`;
  }

  function newBar() {
    const fresh = items.filter((i) => isNew(i) && matches(i, "show")).length;
    document.title = fresh ? `(${fresh}) Reading List` : "Reading List";
    if (!fresh && filters.show !== "new") return "";
    return `<div class="newbar" role="status"><span class="dot" aria-hidden="true"></span>
      <span><strong>${fresh} new</strong> since your last visit</span>
      <span class="newbar-acts"><button class="link-btn" data-shownew>${filters.show === "new" ? "Show everything" : "Show only new"}</button>
      <button class="link-btn" data-seen>Mark all seen</button></span></div>`;
  }

  function briefHtml() {
    if (!brief || filters.q || filters.show !== "all" || filters.tab !== "main" || filters.view !== "all") return "";
    const date = new Date(`${brief.date}T12:00:00`);
    if (now - date > 7 * 864e5) return "";
    if (store.get("rl.briefHidden") === brief.date) return `<button class="link-btn brief-show" data-brief="show">Show the daily brief</button>`;
    const picks = (brief.picks || []).map((id) => byId.get(id)).filter(Boolean);
    return `<section class="brief" aria-labelledby="briefTitle">
      <div class="brief-head"><span class="kicker">Daily brief · ${esc(day(date))}</span><button class="link-btn" data-brief="hide">Hide</button></div>
      <h2 id="briefTitle">${esc(brief.headline)}</h2>
      <p>${esc(brief.text)}</p>
      ${picks.length ? `<ol class="picks">${picks.map((p) => `<li><a href="${esc(p.url)}" target="_blank" rel="noopener" data-open-id="${esc(p.id)}">${sourceMark(p)}<span class="pt">${esc(p.title)}</span><span class="pm">${esc(p.source)}${p.minutes ? ` · ${p.minutes} min` : ""}</span></a></li>`).join("")}</ol>` : ""}
    </section>`;
  }

  const GENERIC_TAGS = new Set(["ai", "llm", "llms", "ml", "newsletter", "news", "data", "software", "tech"]);
  function trendHtml() {
    if (filters.show === "starred") return "";
    const n = new Map();
    for (const it of items) {
      if (!onTab(it) || (filters.view === "work" && !isWork(it)) || it.importance < 2 || now - new Date(it.published) > 7 * 864e5) continue;
      for (const t of it.tags || []) if (!GENERIC_TAGS.has(t)) n.set(t, (n.get(t) || 0) + 1);
    }
    const top = [...n].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10);
    if (!top.length) return "";
    return `<div class="trend" role="group" aria-label="Trending topics this week"><span class="trend-label">Trending this week</span>${top
      .map(([t, c]) => `<button class="chip" data-tag="${esc(t)}" aria-pressed="${filters.q === t}">${esc(t)}<span class="n">${c}</span></button>`).join("")}</div>`;
  }

  // ---------- cards ----------
  const logoKey = (it) => it.source_id || it.source.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const mono = (name) => `<span class="logo mono" aria-hidden="true">${esc((String(name).match(/[A-Za-z0-9]/) || ["?"])[0].toUpperCase())}</span>`;
  function sourceMark(it) {
    const key = logoKey(it), src = logos[key];
    return src
      ? `<img class="logo" src="${esc(src)}" alt="" width="20" height="20" loading="lazy" data-key="${esc(key)}" data-name="${esc(it.source)}">`
      : mono(it.source);
  }
  const pic = (it) => (it.image && !genericImages.has(it.image) ? it.image : "");

  function card(it, rank) {
    const isRead = read.has(it.id), isStar = starred.has(it.id);
    const tags = (it.tags || []).map((t) => `<button class="tag" data-tag="${esc(t)}">${esc(t)}</button>`).join("");
    const disc = it.discussion_url
      ? `<a class="act" href="${esc(it.discussion_url)}" target="_blank" rel="noopener">${ICON.chat}${it.points ? esc(it.points) + " pts" : "Discussion"}</a>` : "";
    const img = pic(it);
    const imgTag = img ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : "";
    const also = it.story ? (byStory.get(it.story) || []).filter((x) => x !== it) : [];
    const alsoHtml = also.length ? `<div class="also"><span>Also covered by</span>${also
      .map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener" data-open-id="${esc(x.id)}" title="${esc(x.title)}">${sourceMark(x)}${esc(x.source)}</a>`).join("")}</div>` : "";
    return `<article class="card${isRead ? " read" : ""}${img ? " has-thumb" : ""}" tabindex="-1" data-id="${esc(it.id)}" data-imp="${it.importance}"${it.story ? ` data-story="${esc(it.story)}"` : ""}>
      <div class="bar" aria-hidden="true"></div>
      <div class="body">
        <div class="meta">${rank ? `<span class="rank">${rank}</span>` : ""}${sourceMark(it)}<span class="src">${esc(it.source)}</span><span>·</span><span class="cat">${esc(it.category)}</span><span>·</span><time datetime="${esc(it.published)}">${rel(it.published)}</time>${it.minutes ? `<span>·</span><span>${it.minutes} min</span>` : ""}${isNew(it) ? '<span class="new">New</span>' : ""}${it.importance === 3 ? '<span class="imp">Must read</span>' : ""}</div>
        <a class="title" href="${esc(it.url)}" target="_blank" rel="noopener" data-open>${esc(it.title)}</a>
        <p class="summary">${esc(it.summary)}</p>
        ${alsoHtml}
      </div>
      ${img ? `<a class="thumb" href="${esc(it.url)}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true" data-open>${imgTag}</a>` : ""}
      <div class="foot-row">${tags}<span class="acts">${disc}
        <button class="act star" data-star aria-pressed="${isStar}" aria-label="${isStar ? "Unstar" : "Star"}">${ICON.star}<span>${isStar ? "Starred" : "Star"}</span></button>
        <button class="act" data-read aria-pressed="${isRead}" aria-label="${isRead ? "Mark unread" : "Mark read"}">${ICON.check}<span>${isRead ? "Read" : "Mark read"}</span></button>
        <button class="act" data-share aria-label="Copy link to this pick" title="Copy link">${ICON.link}</button></span>
      </div>
    </article>`;
  }

  function renderChips() {
    const count = (key, field) => {
      const m = new Map();
      for (const it of items) if (matches(it, key)) m.set(it[field], (m.get(it[field]) || 0) + 1);
      return m;
    };
    const cc = new Map();
    for (const [c, n] of count("cats", "category")) cc.set(groupOf(c), (cc.get(groupOf(c)) || 0) + n);
    const cats = filters.tab === "main" ? Object.keys(GROUPS) : [];
    const ac = items.filter((i) => i.category === ANNUITY && matches(i, "tab")).length;
    $("#catChips").innerHTML = cats
      .map((c) => `<button class="chip" data-cat="${esc(c)}" aria-pressed="${filters.cats.includes(c)}">${esc(c)}<span class="n">${cc.get(c) || 0}</span></button>`).join("") +
      `<button class="chip" data-tab-toggle aria-pressed="${filters.tab === "annuity"}">${esc(ANNUITY)}<span class="n">${ac}</span></button>`;
  }

  function syncSegs() {
    $$("[data-filter]").forEach((g) => $$("button", g).forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === String(filters[g.dataset.filter]))));
    $$("[data-pref]").forEach((g) => $$("button", g).forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === prefs[g.dataset.pref])));
  }

  // ---------- reader settings ----------
  function applyPrefs() {
    const d = document.documentElement;
    if (prefs.theme === "system") delete d.dataset.theme; else d.dataset.theme = prefs.theme;
    d.dataset.size = prefs.size; d.dataset.font = prefs.font; d.dataset.density = prefs.density;
    store.set("rl.prefs", prefs);
    syncSegs();
  }

  // ---------- sheets (mobile filters, settings, shortcuts) ----------
  const isMobile = () => matchMedia("(max-width: 860px)").matches;
  let openSheet = null, lastFocus = null;
  function open(el) {
    close();
    lastFocus = document.activeElement;
    openSheet = el;
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add("open"));
    if (isMobile() || el.classList.contains("settings")) $("#scrim").hidden = false;
    const f = $("button, input", el); f && f.focus();
  }
  function close() {
    if (!openSheet) return;
    const el = openSheet; openSheet = null;
    el.classList.remove("open");
    if (el.classList.contains("settings")) el.hidden = true;
    $("#scrim").hidden = true;
    lastFocus && lastFocus.focus();
  }

  // ---------- actions ----------
  const toggle = (arr, v) => { const i = arr.indexOf(v); i < 0 ? arr.push(v) : arr.splice(i, 1); };
  const flip = (set, v) => (set.has(v) ? set.delete(v) : set.add(v));
  function resetFilters() { filters = { ...DEFAULT_FILTERS }; $("#q").value = ""; render(); }
  function markRead(id) { if (!read.has(id)) { read.add(id); store.set("rl.read", [...read]); setTimeout(render, 300); } }
  function setQuery(q) { filters.q = q; $("#q").value = q; render(); }

  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 1800);
  }
  async function share(id) {
    const it = byId.get(id);
    const url = `${location.origin}${location.pathname}#a-${id}`;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title: it ? it.title : "Reading List", url }); } catch { /* dismissed */ }
      return;
    }
    try { await navigator.clipboard.writeText(url); toast("Link copied"); } catch { toast("Could not copy the link"); }
  }

  function focusCard(el) {
    if (!el) return;
    $$(".card.kb").forEach((c) => c.classList.remove("kb"));
    kbId = el.dataset.id;
    el.classList.add("kb");
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "nearest" });
  }

  // Open a shared link (#a-<id>): widen the filters if needed, then scroll to the card.
  function jumpToHash() {
    const m = location.hash.match(/^#a-([\w-]+)$/);
    const it = m && byId.get(m[1]);
    if (!it) return;
    if (!matches(it)) {
      const savedFilters = store.get("rl.filters", null); // widen for this view only
      filters = { ...DEFAULT_FILTERS, tab: it.category === ANNUITY ? "annuity" : "main", importance: "1", when: "all" }; $("#q").value = ""; render();
      if (savedFilters) store.set("rl.filters", savedFilters);
    }
    const el = $(`.card[data-id="${it.id}"]`) || (it.story && $(`.card[data-story="${CSS.escape(it.story)}"]`));
    if (!el) return;
    focusCard(el);
    el.scrollIntoView({ block: "center" });
    el.classList.add("flash");
  }

  // ---------- events ----------
  document.addEventListener("click", (e) => {
    const t = e.target.closest("button, a");
    if (!t) return;
    const seg = t.closest("[data-filter]");
    if (seg && t.dataset.v) {
      filters[seg.dataset.filter] = t.dataset.v;
      if (seg.dataset.filter === "view") { filters.tab = "main"; scrollTo(0, 0); }
      return render();
    }
    const pseg = t.closest("[data-pref]");
    if (pseg && t.dataset.v) { prefs[pseg.dataset.pref] = t.dataset.v; return applyPrefs(); }
    if (t.dataset.cat) { toggle(filters.cats, t.dataset.cat); return render(); }
    if (t.dataset.tag) return setQuery(filters.q === t.dataset.tag ? "" : t.dataset.tag);
    if (t.hasAttribute("data-reset")) return resetFilters();
    if (t.hasAttribute("data-tab-toggle")) { filters.tab = filters.tab === "annuity" ? "main" : "annuity"; filters.view = "all"; return render(); }
    if (t.hasAttribute("data-close")) return close();
    if (t.hasAttribute("data-help")) return open($("#help"));
    if (t.hasAttribute("data-shownew")) { filters.show = filters.show === "new" ? "all" : "new"; return render(); }
    if (t.hasAttribute("data-seen")) {
      since = visit.prev = Date.now(); store.set("rl.visit", visit);
      if (filters.show === "new") filters.show = "all";
      return render();
    }
    if (t.dataset.brief) { store.set("rl.briefHidden", t.dataset.brief === "hide" ? brief.date : ""); return render(); }
    if (t.dataset.openId) return markRead(t.dataset.openId);
    const cardEl = t.closest(".card");
    if (cardEl) {
      const id = cardEl.dataset.id;
      kbId = id;
      if (t.hasAttribute("data-star")) { flip(starred, id); store.set("rl.starred", [...starred]); return render(); }
      if (t.hasAttribute("data-read")) { flip(read, id); store.set("rl.read", [...read]); return render(); }
      if (t.hasAttribute("data-share")) return share(id);
      if (t.hasAttribute("data-open")) markRead(id);
    }
  });

  $("#resetFilters").addEventListener("click", resetFilters);
  $("#resetFilters2").addEventListener("click", resetFilters);
  $("#openFilters").addEventListener("click", () => open($("#filters")));
  $("#closeFilters").addEventListener("click", close);
  $("#openSettings").addEventListener("click", () => (openSheet && openSheet.id === "settings" ? close() : open($("#settings"))));
  $("#scrim").addEventListener("click", close);

  // Keyboard: j/k move, o or Enter opens, s stars, m marks read, c copies a link, / searches, ? lists keys.
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return close();
    if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
    if (e.key === "/") { e.preventDefault(); return $("#q").focus(); }
    if (e.key === "?") { e.preventDefault(); return openSheet && openSheet.id === "help" ? close() : open($("#help")); }
    if (openSheet) return;
    const cards = $$(".card");
    if (!cards.length) return;
    let i = cards.findIndex((c) => c.dataset.id === kbId);
    if (e.key === "j" || e.key === "k") {
      e.preventDefault();
      i = e.key === "j" ? Math.min(cards.length - 1, i + 1) : Math.max(0, i - 1);
      return focusCard(cards[i]);
    }
    const cur = cards[i], it = cur && byId.get(cur.dataset.id);
    if (!it) return;
    if (e.key === "o" || (e.key === "Enter" && document.activeElement === cur)) { window.open(it.url, "_blank", "noopener"); return markRead(it.id); }
    if (e.key === "s") { flip(starred, it.id); store.set("rl.starred", [...starred]); return render(); }
    if (e.key === "m") { flip(read, it.id); store.set("rl.read", [...read]); return render(); }
    if (e.key === "c") return share(it.id);
  });
  let qTimer;
  $("#q").addEventListener("input", (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { filters.q = e.target.value.trim(); render(); }, 120); });
  // Broken pictures: drop the article image, fall back to the source's initial for logos.
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement)) return;
    if (img.classList.contains("logo")) {
      delete logos[img.dataset.key];
      img.outerHTML = mono(img.dataset.name || "?");
      return;
    }
    const card = img.closest(".card");
    if (card) { img.closest(".thumb")?.remove(); card.classList.remove("has-thumb"); }
  }, true);
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyPrefs);
  window.addEventListener("hashchange", jumpToHash);

  // ---------- boot ----------
  applyPrefs();
  const json = (url, fallback) => fetch(url, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : fallback)).catch(() => fallback);
  Promise.all([fetch("data/items.json", { cache: "no-cache" }).then((r) => r.json()), json("logos/index.json", {}), json("data/brief.json", null), json("data/weekly.json", null)])
    .then(([data, logoIndex, briefData, weeklyData]) => {
      weekly = weeklyData && Array.isArray(weeklyData.picks) && weeklyData.headline ? weeklyData : null;
      logos = Object.fromEntries(Object.entries(logoIndex).filter(([, v]) => v));
      brief = briefData && briefData.date && briefData.headline ? briefData : null;
      const uses = new Map();
      for (const it of data) if (it.image) uses.set(it.image, (uses.get(it.image) || 0) + 1);
      for (const [src, n] of uses) if (n >= 3) genericImages.add(src);
      items = data.sort((a, b) => b.published.localeCompare(a.published));
      byId = new Map(items.map((i) => [i.id, i]));
      for (const it of items) if (it.story) (byStory.get(it.story) || byStory.set(it.story, []).get(it.story)).push(it);
      const latest = items[0];
      $("#updated").textContent = latest ? `${items.length} articles · newest from ${day(latest.published)}` : "";
      readUrl();
      render();
      jumpToHash();
    })
    .catch(() => { $("#items").innerHTML = '<div class="empty"><p>Could not load articles. Refresh to try again.</p></div>'; });
})();
