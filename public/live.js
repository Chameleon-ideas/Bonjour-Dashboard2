/* The dashboard's real figures.
   Inventory & ads and Advertiser reports: the Hub's own records, from /api/dashboard.
   Downloads on Overview: Google Play, from /api/downloads.
   Ad revenue and ad impressions on Overview: the Hub's own records, from /api/ads.
   Pages without real data are not shown (app.js SHOWN). */
window.BOLive = (() => {
  "use strict";
  const PAGES = ["inventory", "reports"];
  const HUB_ID = { metro: "metropolitain" }; // the demo's short id for Le Métropolitain
  const REPORT = {
    en: { locale: "en-CA", title: "Campaign report", imp: "Impressions", clicks: "Clicks", ctr: "Click-through", trend: "Clicks by month", note: "Aggregated totals only. No personal reader data is shared." },
    fr: { locale: "fr-CA", title: "Rapport de campagne", imp: "Impressions", clicks: "Clics", ctr: "Taux de clics", trend: "Clics par mois", note: "Données agrégées. Aucune donnée personnelle de lecteur n'est partagée." },
  };

  let ui, data = null, dataKey = "", failed = false, loadedAt = null, turn = 0;
  let campaignId = "", month = "", busy = false;
  const links = {}; // "campaign:month" -> secure link made on this visit

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const whole = n => Math.round(n * 100) / 100; // round once, so sold + unsold is always 100%
  const day = iso => new Date(iso + "T12:00:00Z").toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const monthName = (m, locale = "en-CA", year = true) => new Date(m + "-15T12:00:00Z").toLocaleDateString(locale, { month: "long", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
  const key = () => `paper=${HUB_ID[ui.state.paper] || ui.state.paper}&platform=${ui.state.platform}`;

  async function load() {
    const mine = ++turn, k = key();
    failed = false;
    try {
      const r = await fetch("/api/dashboard?" + k, { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const d = await r.json();
      if (mine !== turn) return; // a newer request took over
      data = d; dataKey = k; loadedAt = new Date();
    } catch {
      if (mine !== turn) return;
      failed = true;
    }
    if (PAGES.includes(ui.state.page)) ui.render();
  }

  // ---------- Downloads on Overview ----------
  let dl = null, dlRange = "", dlFailed = false, dlTurn = 0;
  async function loadDownloads() {
    const mine = ++dlTurn, range = ui.state.range;
    dlFailed = false;
    try {
      const r = await fetch("/api/downloads?range=" + range, { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const d = await r.json();
      if (mine !== dlTurn) return;
      dl = d; dlRange = range;
    } catch {
      if (mine !== dlTurn) return;
      dlFailed = true;
    }
    if (ui.state.page === "overview") ui.render();
  }
  const flat = t => `<p class="delta flat">${t}</p>`;
  /** The line under a total: the period before, or why there is none. `since` is the first day ever counted. */
  const versus = (previous, since, start) => previous !== null ? `${ui.fmt(previous)} in the previous period`
    : since > start ? `Counted since ${day(since)}` : "No full earlier period to compare";
  const dlReady = () => dl && dlRange === ui.state.range && !dlFailed;
  // The stores count the whole app. They know nothing of our papers, and channels need tracked links first.
  const dlSplit = () => ui.state.paper !== "all" || ui.state.channel !== "all";
  /** Why there is no Android figure to show, or "" when there is one. */
  function androidGap() {
    if (dlFailed) return "Google Play did not answer";
    if (!dlReady()) return "Loading…";
    if (!dl.android.connected) return "Not connected yet";
    if (dlSplit()) return "Counted for the whole app only";
    return dl.android.to ? "" : "No reports yet";
  }
  function downloadKpis() {
    const { kpi, fmt, na, state } = ui, A = dl && dl.android, gap = androidGap();
    const android = state.platform === "web" || state.platform === "ios" ? ["—", na()]
      : gap ? ["—", flat(gap)]
      : [fmt(A.total), flat(versus(A.previous, A.from, A.start))];
    const ios = state.platform === "web" || state.platform === "android" ? na() : flat("Not connected yet");
    return kpi("Downloads · iOS", "—", ios) + kpi("Downloads · Android", ...android);
  }
  function downloadChart() {
    const { lineChart, state } = ui, gap = androidGap();
    const card = (sub, inner) => `<div class="card span-8"><h2>New downloads per week</h2><p class="sub">${sub}</p>${inner}</div>`;
    const note = t => `<p class="muted">${t}</p>`;
    if (state.platform === "web") return card("Google Play Console", note("Downloads apply to the iOS and Android apps. Switch the platform filter to see them."));
    if (state.platform === "ios") return card("App Store Connect", note("The App Store is not connected yet."));
    if (gap) return card("Google Play Console", note(gap + ".") + (dlFailed ? `<button class="mini" data-live="retry-downloads">Try again</button>` : ""));
    const weeks = dl.android.weeks, most = Math.max(2, ...weeks.map(w => w.installs));
    return card(`Google Play Console, to ${day(dl.android.to)} · weeks starting on the date shown · iOS not connected yet`,
      lineChart([{ name: "Android", color: "#4f9e3f", values: weeks.map(w => w.installs), fill: true }],
        weeks.map(w => day(w.start).replace(/,.*/, "")), { top: most + (most % 2) })); // an even top keeps the axis in whole downloads
  }

  // ---------- Ad revenue and ad impressions on Overview ----------
  let ads = null, adsKey = "", adsFailed = false, adsTurn = 0;
  const adsWanted = () => `range=${ui.state.range}&paper=${HUB_ID[ui.state.paper] || ui.state.paper}`;
  const adsReady = () => ads && adsKey === adsWanted() && !adsFailed;
  async function loadAds() {
    const mine = ++adsTurn, k = adsWanted();
    adsFailed = false;
    try {
      const r = await fetch("/api/ads?" + k, { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const d = await r.json();
      if (mine !== adsTurn) return;
      ads = d; adsKey = k;
    } catch {
      if (mine !== adsTurn) return;
      adsFailed = true;
    }
    if (ui.state.page === "overview" || ui.state.page === "inventory") ui.render();
  }
  /** Ads tab: clicks, click-through rate and views per week (the network figures once on the Campaigns page). */
  function adResults() {
    if (!adsReady()) return `<div class="card span-12"><p class="muted">${adsFailed ? `Ad results could not be loaded. <button class="mini" data-live="retry-ads">Try again</button>` : "Loading ad results…"}</p></div>`;
    const { kpi, fmt, lineChart, state } = ui, V = ads.impressions, C = ads.clicks;
    const test = ads.sample ? ` <span class="tag soon">Test data</span>` : "";
    const ctr = ads.views ? C.total / ads.views : 0, most = Math.max(2, ...ads.weeks.map(w => w.web + w.app));
    return `
      ${kpi(`Ad clicks · last ${state.range} days` + test, fmt(C.total), flat(versus(C.previous, V.since || "9999", V.start)), "span-3")}
      ${kpi("Click-through rate" + test, `${(ctr * 100).toFixed(2)}%`, flat("Clicks ÷ ad views, websites and app"), "span-3")}
      <div class="card span-6"><h2>Ad views per week</h2><p class="sub">Websites and app · last 12 weeks · weeks starting on the date shown</p>
        ${lineChart([{ name: "Websites", color: "#00683d", values: ads.weeks.map(w => w.web), fill: true }, { name: "App", color: "#4f9e3f", values: ads.weeks.map(w => w.app) }],
          ads.weeks.map(w => day(w.week).replace(/,.*/, "")), { top: most + (most % 2), h: 180 })}</div>`;
  }
  function adKpis() {
    const { kpi, fmt, money, state } = ui, onApp = state.platform === "ios" || state.platform === "android";
    // Local databases hold invented advertisers: the sums are right, the money is not.
    const test = adsReady() && ads.sample ? ` <span class="tag soon">Test data</span>` : "";
    const gap = adsFailed ? `The Hub did not answer. <button class="mini" data-live="retry-ads">Try again</button>` : adsReady() ? "" : "Loading…";
    let views, rev;
    if (onApp) views = ["—", flat("App views are not counted yet")];
    else if (gap) views = ["—", flat(gap)];
    else if (state.channel !== "all") views = ["—", flat("Not split by channel")];
    else { const V = ads.impressions; views = [fmt(V.total), flat(V.since ? versus(V.previous, V.since, V.start) : "No views counted yet")]; }
    if (gap) rev = ["—", flat(gap)];
    else if (onApp || state.platform === "web" || state.paper !== "all" || state.channel !== "all") rev = ["—", flat("Only for all papers, platforms and channels together")]; // a price covers the whole campaign
    else { const R = ads.revenue; rev = [money(R.month), flat(`${money(R.lastMonth)} last month${R.unpriced ? ` · ${fmt(R.unpriced)} without a price` : ""}`)]; }
    return kpi("Ad impressions · websites" + test, ...views) + kpi("Ad revenue · this month" + test, ...rev);
  }

  async function send(method, url, body) {
    try {
      const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const out = await r.json().catch(() => ({}));
      return r.ok ? out : { error: out.error || "server" };
    } catch { return { error: "network" }; }
  }

  function waiting() {
    if (failed) return `<div class="card span-12"><h2>The figures could not be loaded</h2><p class="sub">The Hub's database did not answer.</p><button class="mini" data-live="retry">Try again</button></div>`;
    return data && dataKey === key() ? "" : `<div class="card span-12"><p class="muted">Loading figures…</p></div>`;
  }

  function inventory() {
    const wait = waiting(); if (wait) return wait;
    const { kpi, fmt, pct, hbars } = ui, I = data.inventory;
    if (!I.surfaces) return `<div class="card span-12"><h2>Nothing to show for these filters</h2><p class="sub">App ads are sold for the whole network, not paper by paper. Choose "All papers" to see them.</p></div>`;
    const sold = whole(I.sold), pts = Math.round((sold - whole(I.soldLastMonth)) * 100);
    const change = `<p class="delta ${pts > 0 ? "up" : pts < 0 ? "down" : "flat"}">${pts > 0 ? "▲" : pts < 0 ? "▼" : "■"} ${Math.abs(pts)} pts <span>vs last month</span></p>`;
    const tag = c => c.status === "booked" ? `<span class="tag">Starts ${day(c.start)}</span>`
      : c.status === "renewSoon" ? `<span class="tag soon">Ends soon${c.reminderSent ? " · renewal reminder sent" : ""}</span>` : `<span class="tag ok">Running</span>`;
    return `
      ${kpi("Slots sold this month", pct(sold, 0), change, "span-3")}
      ${kpi("Unsold this month", pct(1 - sold, 0), flat("Open to sell"), "span-3")}
      ${kpi("Active campaigns", fmt(I.running), flat(`${fmt(I.upcoming)} more booked`), "span-3")}
      ${kpi("Ending in 14 days", fmt(I.endingSoon), flat("Time to offer a renewal"), "span-3")}
      <div class="card span-7"><h2>Slots by type</h2><p class="sub">Sold share this month · ${esc(ui.paper().name)}</p>
        <table><thead><tr><th>Placement</th><th>Type</th><th class="num">Sold</th><th class="num">Unsold</th></tr></thead><tbody>
        ${I.slots.map(s => `<tr><td>${esc(s.name)} (${s.width}×${s.height})</td><td><span class="tag">Banner</span></td><td class="num"><span class="bar-cell"><i style="width:${whole(s.sold) * 70}px"></i>${pct(whole(s.sold), 0)}</span></td><td class="num">${pct(1 - whole(s.sold), 0)}</td></tr>`).join("")}
        </tbody></table></div>
      <div class="card span-5"><h2>Sold share by paper</h2><p class="sub">Banner slots, next 30 days</p>
        ${hbars(I.papers.map(p => ({ label: esc(p.name), value: whole(p.sold), color: p.color })), { valueFmt: v => pct(v, 0), max: 1 })}</div>
      <div class="card span-12"><div class="card-head"><div><h2>Booked campaigns</h2><p class="sub">From the Hub's bookings · the team is reminded ${data.remindDays} days before a campaign ends</p></div>
        <div class="btns"><a class="mini" href="/campaigns">All campaigns</a><a class="mini primary" href="/place">Place an ad</a></div></div>
        ${I.booked.length ? `<table><thead><tr><th>Advertiser</th><th>Paper</th><th>Product</th><th>Ends</th><th>Status</th></tr></thead><tbody>
        ${I.booked.map(c => `<tr><td><a href="/campaigns/${encodeURIComponent(c.id)}">${esc(c.advertiser)}</a></td><td>${esc(c.where)}</td><td>${esc(c.slots.join(" + "))}</td><td>${day(c.end)}</td><td>${tag(c)}</td></tr>`).join("")}
        </tbody></table>` : `<p class="muted">No campaign is running or booked for these filters.</p>`}</div>
      ${adResults()}`;
  }

  /** The campaign and month on screen. By default the last complete month; the current one is still running. */
  function picked() {
    const list = data.reports.campaigns;
    const c = list.find(x => x.id === campaignId) || list.find(x => x.months.length) || list[0];
    if (!c) return {};
    const done = c.months.filter(m => m.month < data.today.slice(0, 7));
    return { c, m: c.months.find(m => m.month === month) || done.at(-1) || c.months.at(-1) };
  }

  function reports() {
    const wait = waiting(); if (wait) return wait;
    const { fmt, lineChart } = ui, R = data.reports, { c, m } = picked();
    if (!c) return `<div class="card span-12"><h2>No campaigns yet</h2><p class="sub">Place an ad first. Its report appears here.</p><a class="mini primary" href="/place">Place an ad</a></div>`;
    const L = REPORT[c.lang], num = (n, o) => Number(n).toLocaleString(L.locale, o);
    const trend = m ? c.months.filter(x => x.month <= m.month).slice(-3) : [];
    const link = m && links[`${c.id}:${m.month}`], file = f => `/api/reports/${encodeURIComponent(c.id)}?month=${m.month}&format=${f}`;
    return `
      <div class="card span-3 adv-list"><h2>Advertisers</h2><p class="sub">Each gets only their own campaign</p>
        ${R.campaigns.map(x => `<button class="row" data-live="pick" data-id="${esc(x.id)}" aria-pressed="${x.id === c.id}"><span class="n">${esc(x.advertiser)}</span><span class="m">${esc(x.name)}</span></button>`).join("")}
      </div>
      <div class="span-6"><div class="report" lang="${c.lang}">
        <div class="report-head"><img src="/logos/bonjourontario.png" alt="Bonjour Ontario"><span class="tag">${L.title}</span></div>
        <h3>${esc(c.advertiser)} · ${esc(c.name)}</h3>
        <p class="period">${m ? esc(m.period) + " · " : ""}${esc(c.where)}</p>
        ${m ? `<div class="kpis"><div><p>${L.imp}</p><p>${num(m.impressions)}</p></div><div><p>${L.clicks}</p><p>${num(m.clicks)}</p></div><div><p>${L.ctr}</p><p>${num(m.impressions ? m.clicks / m.impressions : 0, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p></div></div>
        ${trend.length > 1 ? `<h2 style="font-size:13.5px;margin-bottom:6px">${L.trend}</h2>${lineChart([{ name: L.clicks, color: "#00683d", values: trend.map(x => x.clicks), fill: true }], trend.map(x => monthName(x.month, L.locale, false)), { h: 190, w: 480 })}` : ""}`
        : `<p class="muted" lang="en">No views counted yet. The report fills in once the ad is running.</p>`}
        <p class="note">${L.note}</p>
      </div></div>
      <div class="card span-3 send"><h2>How you send it</h2>
        ${m ? `<select class="mini" id="live-month" aria-label="Report month">${c.months.map(x => `<option value="${x.month}" ${x === m ? "selected" : ""}>${monthName(x.month)}${x.month === data.today.slice(0, 7) ? " (so far)" : ""}</option>`).join("")}</select>` : ""}
        <div class="seg" role="group" aria-label="Report language" style="align-self:flex-start">${[["en", "English"], ["fr", "Français"]].map(([l, n]) => `<button data-live="lang" data-value="${l}" aria-pressed="${c.lang === l}">${n}</button>`).join("")}</div>
        ${m ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn dark" href="${file("pdf")}" download>Download PDF</a><a class="btn ghost" href="${file("xlsx")}" download>Export to Excel</a></div>
        <div><p style="font-size:13px;font-weight:600;margin-bottom:6px">Secure link</p>
          ${link ? `<div class="link-box"><code title="${esc(link)}">${esc(link)}</code><button data-live="copy">Copy</button></div>` : `<button class="mini" data-live="link">Create link</button>`}
          <p class="muted" style="margin-top:6px">Shows only this advertiser's campaign. Expires in 30 days.</p></div>` : ""}
        <label class="toggle"><input type="checkbox" id="live-monthly" ${c.monthlyEmail ? "checked" : ""}> Email it every month</label>
        <p class="muted">${c.email ? `To ${esc(c.email)}${R.teamCopied ? ", with you copied" : ""}.` : `No email address yet. <a href="/advertisers">Add one</a>.`}${R.emailLive ? "" : ` Sending is switched off: emails wait in the <a href="/outbox">outbox</a>.`}</p>
      </div>`;
  }

  async function saveAdvertiser(patch, done) {
    if (busy) return;
    // Advertiser settings are ad sales' and the admin's; others see them read-only.
    if (document.body.classList.contains("no-ads")) { ui.toast("Only ad sales or an admin can change this."); await load(); return; }
    busy = true;
    const r = await send("PATCH", `/api/advertisers/${encodeURIComponent(picked().c.advertiserId)}`, patch);
    busy = false;
    ui.toast(r.error ? "Not saved. Please try again." : done);
    await load(); // always redraw from what was really stored
  }

  async function makeLink() {
    if (busy) return;
    busy = true;
    const { c, m } = picked();
    const r = await send("POST", "/api/report-links", { campaignId: c.id, month: m.month });
    busy = false;
    if (r.error) return ui.toast("The link could not be created. Please try again.");
    links[`${c.id}:${m.month}`] = `${location.origin}/r/${r.token}`;
    ui.render();
  }

  function onClick(e) {
    const b = e.target.closest("[data-live]"); if (!b) return false;
    const act = b.dataset.live;
    if (act === "retry") { data = null; load(); ui.render(); }
    if (act === "retry-downloads") { dl = null; loadDownloads(); ui.render(); }
    if (act === "retry-ads") { ads = null; loadAds(); ui.render(); }
    if (act === "retry-articles") { art = null; loadArticles(); ui.render(); }
    if (act === "pick") { campaignId = b.dataset.id; month = ""; ui.render(); }
    if (act === "lang" && b.getAttribute("aria-pressed") !== "true") saveAdvertiser({ reportLang: b.dataset.value }, "Report language saved for this advertiser.");
    if (act === "link") makeLink();
    if (act === "copy") {
      const { c, m } = picked();
      Promise.resolve(navigator.clipboard?.writeText(links[`${c.id}:${m.month}`]) ?? Promise.reject()).then(() => ui.toast("Link copied."), () => ui.toast("Copy was blocked. Select the link and copy it."));
    }
    return true;
  }
  function onChange(e) {
    if (e.target.id === "live-month") { month = e.target.value; ui.render(); }
    if (e.target.id === "live-monthly") saveAdvertiser({ monthlyEmail: e.target.checked }, e.target.checked ? "Monthly email is on." : "Monthly email is off.");
  }

  /** After every render: say honestly where this page's figures come from, and switch off filters that do nothing here. */
  function frame(page) {
    const live = PAGES.includes(page), foot = document.querySelector(".foot");
    foot.dataset.base ??= foot.textContent;
    if (page === "overview") document.querySelector(".refresh").textContent = dlReady() && dl.android.to ? `Google Play · to ${day(dl.android.to)}` : "Google Play";
    if (live) document.querySelector(".refresh").textContent = loadedAt ? `From the Hub · ${loadedAt.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" })}` : "From the Hub";
    if (page === "articles") document.querySelector(".refresh").textContent = "From the newsroom";
    foot.textContent = page === "articles" ? "Articles come from the Hub's newsroom. Drafts are never counted." : live ? "Inventory and reports come from the Hub's database."
      : page === "overview" ? "Android downloads are devices that installed the app, as reported by Google Play a few days behind. Ad revenue spreads each campaign's price over its dates, websites and app together." : foot.dataset.base;
    for (const id of ["f-range", "f-channel"]) { const s = document.getElementById(id); s.disabled = live; s.title = live ? "Does not apply to this page" : ""; }
    const pf = document.getElementById("f-platform"); pf.disabled = page === "articles"; pf.title = pf.disabled ? "Does not apply to this page" : "";
    document.querySelector(".compare").hidden = live;
  }

  // ---------- Articles (admin) ----------
  let art = null, artKey = "", artFailed = false, artDenied = false, artTurn = 0;
  const artWanted = () => `range=${ui.state.range}&paper=${HUB_ID[ui.state.paper] || ui.state.paper}`;
  async function loadArticles() {
    const mine = ++artTurn, k = artWanted();
    artFailed = false; artDenied = false;
    try {
      const r = await fetch("/api/dashboard/articles?" + k, { cache: "no-store" });
      if (r.status === 403) artDenied = true;
      else if (!r.ok) throw new Error(r.status);
      else { const d = await r.json(); if (mine !== artTurn) return; art = d; artKey = k; }
    } catch {
      if (mine !== artTurn) return;
      artFailed = true;
    }
    if (ui.state.page === "articles") ui.render();
  }
  const STAGE = { submitted: "Submitted, not picked yet", selected: "Selected", checked: "Checked, waiting for approval" };
  const RELEASE = {
    published: ["ok", "Published"], scheduled: ["", "Scheduled"], notConnected: ["", "Site not connected"],
    printOnly: ["", "Print only"], offline: ["soon", "Taken offline"], error: ["soon", "Failed"],
  };
  const ago = iso => { const d = Math.floor((Date.now() - Date.parse(iso)) / 86400000); return d <= 0 ? "today" : d === 1 ? "1 day" : `${d} days`; };
  const hours = h => h == null ? "—" : h < 48 ? `${Math.round(h)} h` : `${(h / 24).toFixed(1).replace(/\.0$/, "")} days`;

  function articles() {
    if (artDenied) return `<div class="card span-12"><h2>For admins</h2><p class="sub">This page shows the newsroom's work.</p></div>`;
    if (artFailed) return `<div class="card span-12"><h2>The articles could not be loaded</h2><p class="sub">The Hub's database did not answer.</p><button class="mini" data-live="retry-articles">Try again</button></div>`;
    if (!art || artKey !== artWanted()) return `<div class="card span-12"><p class="muted">Loading articles…</p></div>`;
    const { kpi, fmt, hbars } = ui, A = art;
    const diff = A.approved - A.approvedBefore;
    const change = A.approvedBefore || A.approved ? `<p class="delta ${diff > 0 ? "up" : diff < 0 ? "down" : "flat"}">${diff > 0 ? "▲" : diff < 0 ? "▼" : "■"} ${fmt(Math.abs(diff))} <span>vs previous ${A.days} days</span></p>` : flat("Nothing approved yet");
    const waitingTotal = A.waiting.reduce((n, w) => n + w.count, 0);
    const tag = st => { const [cls, label] = RELEASE[st] || ["", st]; return `<span class="tag ${cls}">${label}</span>`; };
    return `
      ${kpi("Approved", fmt(A.approved), change, "span-3")}
      ${kpi("On the websites", fmt(A.published), flat(`${fmt(A.scheduled)} scheduled · ${fmt(A.printOnly)} print only`), "span-3")}
      ${kpi("Submission to approval", hours(A.medianHours), flat("Typical time (median)"), "span-3")}
      ${kpi("Waiting at the desk", fmt(waitingTotal), flat("Submitted, being edited or checked"), "span-3")}
      <div class="card span-5"><h2>Approved by paper</h2><p class="sub">Last ${A.days} days · an article can go to several papers</p>
        ${A.byPaper.some(p => p.approved) ? hbars(A.byPaper.map(p => ({ label: esc(p.name), value: p.approved, color: p.color }))) : `<p class="muted">No article approved in this period.</p>`}</div>
      <div class="card span-7"><div class="card-head"><div><h2>Waiting at each step</h2><p class="sub">Now, all dates · oldest first in the newsroom</p></div>
        <div class="btns"><a class="mini" href="/newsroom">Open the newsroom</a></div></div>
        <table><thead><tr><th>Step</th><th class="num">Articles</th><th class="num">Oldest waiting</th></tr></thead><tbody>
        ${A.waiting.map(w => `<tr><td>${STAGE[w.stage]}</td><td class="num">${fmt(w.count)}</td><td class="num">${w.oldest ? ago(w.oldest) : "—"}</td></tr>`).join("")}
        </tbody></table></div>
      <div class="card span-12"><h2>Latest approved articles</h2><p class="sub">Newest first · ${esc(ui.paper().name)}</p>
        ${A.latest.length ? `<table><thead><tr><th>Article</th><th>Writer</th><th>Approved</th><th>Planned</th><th>Papers</th></tr></thead><tbody>
        ${A.latest.map(a => `<tr><td><a href="/newsroom/${encodeURIComponent(a.id)}">${esc(a.title)}</a></td><td>${esc(a.author)}</td>
          <td>${a.approvedAt ? day(a.approvedAt.slice(0, 10)) : "—"}${a.approvedBy ? `<br><span class="muted">by ${esc(a.approvedBy)}</span>` : ""}</td>
          <td>${a.planned ? day(a.planned) : "—"}</td>
          <td>${a.papers.length ? a.papers.map(p => `${esc(p.name)} ${p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">${tag(p.state)}</a>` : tag(p.state)}`).join("<br>") : `<span class="muted">No paper chosen</span>`}</td></tr>`).join("")}
        </tbody></table>` : `<p class="muted">No article has been approved yet. Approved articles appear here with where they were published.</p>`}</div>`;
  }

  function init(api) {
    ui = api;
    document.getElementById("page").addEventListener("change", onChange);
    // Coming back with the browser's Back button can restore an old copy of the page.
    addEventListener("pageshow", e => { if (e.persisted && PAGES.includes(ui.state.page)) load(); });
  }
  /** Called when a page is opened or a filter changes. */
  const open = page => { if (PAGES.includes(page)) load(); if (page === "articles") loadArticles(); if (page === "inventory") loadAds(); if (page === "overview") { loadAds(); if (!dlReady()) loadDownloads(); } };
  return { init, open, frame, onClick, inventory, reports, articles, downloadKpis, downloadChart, adKpis };
})();

/* Who is signed in. One sign-in for the whole Hub (/signin); the role decides what opens.
   It draws the Hub's menu (the same as on every other screen, from /api/staff/me) around this page's figures. */
(() => {
  "use strict";
  const ROLE = { writer: "Writer", sales: "Ad sales", editor: "Editor", owner: "Admin" };
  const ADS = ["sales", "owner"];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  fetch("/api/staff/me", { cache: "no-store" }).then(r => r.json()).then(({ me, nav }) => {
    if (!me) return;
    if (!ADS.includes(me.role)) document.body.classList.add("no-ads");
    if (me.role !== "owner") document.body.classList.add("no-articles");
    // The Hub's menu: what comes before "Figures" goes above this page's own list, the rest below it.
    if (nav) {
      let lang = "en";
      try { if (localStorage.getItem("hub.lang") === "fr") lang = "fr"; } catch { /* private mode */ }
      const sections = nav[lang] || nav.en;
      const link = i => `<a href="${esc(i.href)}"><span class="dot"></span>${esc(i.label)}</a>`;
      const draw = list => list.map(s => (s.title ? `<p class="nav-sep">${esc(s.title)}</p>` : "") + s.items.map(link).join("")).join("");
      const at = sections.findIndex(s => s.items.some(i => i.href === "/"));
      const before = sections.slice(0, at), after = sections.slice(at + 1);
      const rest = at >= 0 ? sections[at].items.filter(i => i.href !== "/") : []; // e.g. Team, in the same group as Figures
      document.getElementById("hubnav-top").innerHTML = draw(before);
      document.getElementById("hubnav-bottom").innerHTML = draw([{ items: rest }, ...after]);
      const sep = document.querySelector(".hubnav-wrap > .nav-sep");
      if (sep && sections[at]) sep.textContent = sections[at].items.find(i => i.href === "/").label;
    }
    const foot = document.querySelector(".side-foot .role");
    if (!foot) return;
    foot.innerHTML = `<b>${esc(me.name)}</b><br>${esc(ROLE[me.role] || me.role)}<br><span class="who-links"><a href="/account">My password</a> · <a href="#" data-signout>Sign out</a></span>`;
    foot.querySelector("[data-signout]").addEventListener("click", e => {
      e.preventDefault();
      fetch("/api/staff/logout", { method: "POST" }).finally(() => location.assign("/signin"));
    });
  }).catch(() => {});
})();
