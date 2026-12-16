/* Bonjour Ontario · Audience & Advertising Dashboard (demo)
   Every number in this file is invented sample data, scaled by the filters so the demo feels live.
   Inventory & ads and Advertiser reports show the Hub's real records instead: see live.js. */
(() => {
  "use strict";

  // ---------- Reference data ----------
  const PAPERS = [
    { id: "all", name: "All papers (network)", region: "Ontario", color: "#00683d", share: 1 },
    { id: "bonjour", name: "Bonjour Ontario", region: "Ontario-wide", color: "#4f9e3f", share: 0.18, logo: "/logos/bonjourontario.png" },
    { id: "laction", name: "L'Action", region: "Tilbury & Lakeshore", color: "#c1071e", share: 0.14, logo: "/logos/laction.png" },
    { id: "metro", name: "Le Métropolitain", region: "Greater Toronto", color: "#6b6862", share: 0.30, logo: "/logos/lemetropolitan.png" },
    { id: "regional", name: "Le Régional", region: "Hamilton & Niagara", color: "#0a3268", share: 0.20, logo: "/logos/leregional.png" },
    { id: "rempart", name: "Le Rempart", region: "Windsor", color: "#0090c8", share: 0.18, logo: "/logos/lerempart.png" },
  ];
  const CHANNELS = [
    { id: "qr", name: "Print QR code", share: 0.35, d7: 0.58 },
    { id: "banner", name: "Website banner", share: 0.30, d7: 0.49 },
    { id: "store", name: "Store search", share: 0.23, d7: 0.44 },
    { id: "partner", name: "Partner links", share: 0.12, d7: 0.62 },
  ];
  const PLATFORM = { all: 1, ios: 0.45, android: 0.55, web: 0 };
  const RANGE = { 30: 0.36, 90: 1, 365: 3.7 };
  const BASE = { ios: 1840, android: 2260, mau: 2950, listens: 21400, impressions: 148000, revenue: 18420 };

  const PAGES = [
    { id: "overview", label: "Overview", eyebrow: "Network at a glance" },
    { id: "acquisition", label: "Acquisition", eyebrow: "Where readers come from" },
    { id: "search", label: "Search", eyebrow: "Google Search Console · six sites" },
    { id: "engagement", label: "Engagement", eyebrow: "How readers use the app" },
    { id: "inventory", label: "Inventory & ads", eyebrow: "What you can sell" },
    { id: "insights", label: "Insights", eyebrow: "Talking points for advertiser meetings" },
    { sep: "Share with advertisers" },
    { id: "reports", label: "Advertiser reports", eyebrow: "What your advertiser receives" },
    { sep: "Print production" },
    { id: "production", label: "This week's edition", eyebrow: "Automatic layout · print papers" },
    { id: "builder", label: "Page editor", eyebrow: "Fine-tune the pages" },
    { id: "learned", label: "What we learned", eyebrow: "From the files Denis sent" },
  ];
  const TITLES = {
    overview: "Readers, listens and ad results",
    acquisition: "Installs by channel",
    search: "Search across the network",
    engagement: "Listening and retention",
    inventory: "Ad slots, sold and available",
    insights: "What the data says this month",
    reports: "Campaign reports, sent by you",
    production: "The paper, laid out for you",
    builder: "Check the page, then approve it",
    learned: "How the paper is made, and what we automate",
  };

  // ---------- State ----------
  const state = { page: "overview", range: "90", paper: "all", platform: "all", channel: "all" };
  const $ = (s, el = document) => el.querySelector(s);

  // ---------- Helpers ----------
  const fmt = (n, d = 0) => Number(n).toLocaleString("en-CA", { minimumFractionDigits: d, maximumFractionDigits: d });
  const money = (n, d = 0) => "$" + fmt(n, d);
  const pct = (n, d = 1) => fmt(n * 100, d) + "%";
  const paper = () => PAPERS.find(p => p.id === state.paper);
  const chan = () => (state.channel === "all" ? 1 : CHANNELS.find(c => c.id === state.channel).share);
  const appFactor = () => paper().share * RANGE[state.range] * PLATFORM[state.platform] * chan();
  const webFactor = () => paper().share * RANGE[state.range] * (state.platform === "all" || state.platform === "web" ? 1 : 0);
  function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  function series(n, start, growth, noise, seed) {
    const r = seeded(seed); const out = []; let v = start;
    for (let i = 0; i < n; i++) { v = v * (1 + growth) ; out.push(Math.max(0, v * (1 + (r() - 0.5) * noise))); }
    return out;
  }
  function delta(v, label = "vs previous period") {
    const cls = v > 0.005 ? "up" : v < -0.005 ? "down" : "flat";
    const arrow = v > 0.005 ? "▲" : v < -0.005 ? "▼" : "■";
    return `<p class="delta ${cls}">${arrow} ${pct(Math.abs(v))} <span>${label}</span></p>`;
  }
  function kpi(label, value, d, span = "span-2") {
    return `<div class="card kpi ${span}"><p class="label">${label}</p><p class="value">${value}</p>${d}</div>`;
  }
  const na = () => `<p class="delta flat">Not tracked for this platform</p>`;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2200); }

  function lineChart(seriesList, labels, { h = 220, w = 760, money: isMoney = false } = {}) {
    const pad = { l: 44, r: 12, t: 10, b: 26 };
    const max = Math.max(1, ...seriesList.flatMap(s => s.values)) * 1.12;
    const x = i => pad.l + (i * (w - pad.l - pad.r)) / (labels.length - 1);
    const y = v => pad.t + (h - pad.t - pad.b) * (1 - v / max);
    const ticks = [0, 0.5, 1].map(t => max * t);
    let g = ticks.map(t => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(t)}" y2="${y(t)}" stroke="#eeeae1"/><text class="axis" x="${pad.l - 8}" y="${y(t) + 4}" text-anchor="end">${isMoney ? "$" : ""}${fmt(t >= 1000 ? Math.round(t / 100) * 100 : t)}</text>`).join("");
    g += labels.map((l, i) => (labels.length <= 6 || i % 2 === 0 ? `<text class="axis" x="${x(i)}" y="${h - 6}" text-anchor="middle">${l}</text>` : "")).join("");
    g += seriesList.map(s => {
      const pts = s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
      const area = s.fill ? `<polygon points="${pad.l},${y(0)} ${pts} ${x(s.values.length - 1)},${y(0)}" fill="${s.color}" opacity=".08"/>` : "";
      return `${area}<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${x(s.values.length - 1)}" cy="${y(s.values.at(-1))}" r="4" fill="${s.color}"/>`;
    }).join("");
    const legend = `<div class="legend">${seriesList.map(s => `<span><b style="background:${s.color}"></b>${s.name}</span>`).join("")}</div>`;
    return `${legend}<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${seriesList.map(s => s.name).join(", ")} over time">${g}</svg>`;
  }
  function hbars(rows, { valueFmt = v => fmt(v), max } = {}) {
    const m = max || Math.max(1, ...rows.map(r => r.value));
    return rows.map(r => `<div class="hbar"><span>${r.label}</span><div class="track"><div class="fill" style="width:${(r.value / m) * 100}%;background:${r.color || "#4f9e3f"}"></div></div><span class="v">${valueFmt(r.value)}</span></div>`).join("");
  }
  function weekLabels(n) {
    const end = new Date(2026, 11, 7); const out = [];
    for (let i = n - 1; i >= 0; i--) { const d = new Date(end); d.setDate(d.getDate() - i * 7); out.push(d.toLocaleDateString("en-CA", { month: "short", day: "numeric" })); }
    return out;
  }
  const papersOnly = () => PAPERS.filter(p => p.id !== "all" && (state.paper === "all" || p.id === state.paper));

  // ---------- Pages ----------
  function overview() {
    const f = appFactor(), noApp = state.platform === "web";
    const iosF = state.platform === "android" ? 0 : 1, andF = state.platform === "ios" ? 0 : 1;
    const base = paper().share * RANGE[state.range] * chan();
    const weeks = weekLabels(13);
    const iosS = series(13, 70 * paper().share * chan(), 0.06, 0.25, 7).map(v => v * iosF);
    const andS = series(13, 85 * paper().share * chan(), 0.065, 0.25, 11).map(v => v * andF);
    const listenRows = papersOnly().map(p => ({ label: p.name, value: BASE.listens * p.share * RANGE[state.range] * PLATFORM[state.platform] * chan() * (p.id === "rempart" ? 1.25 : 1), color: p.color }));
    const top = [
      ["Le pont Gordie-Howe : ce qui change pour les navetteurs", "Le Rempart", 1840, 0.81],
      ["Mois de la Francophonie : la programmation dévoilée", "Bonjour Ontario", 1610, 0.77],
      ["Hamilton : la nouvelle école secondaire ouvre ses portes", "Le Régional", 1325, 0.74],
      ["Toronto : un café-librairie francophone à Leslieville", "Le Métropolitain", 1190, 0.69],
      ["Lakeshore : les producteurs de serre face à l'hiver", "L'Action", 960, 0.72],
    ].filter(r => state.paper === "all" || r[1] === paper().name);
    return `
      ${kpi("Downloads · iOS", noApp || !iosF ? "—" : fmt(BASE.ios * base), noApp || !iosF ? na() : delta(0.214))}
      ${kpi("Downloads · Android", noApp || !andF ? "—" : fmt(BASE.android * base), noApp || !andF ? na() : delta(0.247))}
      ${kpi("Monthly active readers", noApp ? "—" : fmt(BASE.mau * paper().share * PLATFORM[state.platform] * chan()), noApp ? na() : delta(0.163))}
      ${kpi("Articles listened to", noApp ? "—" : fmt(BASE.listens * f), noApp ? na() : delta(0.291))}
      ${kpi("Ad impressions · app", noApp ? "—" : fmt(BASE.impressions * f), noApp ? na() : delta(0.188))}
      ${kpi("Ad revenue · app, this month", noApp ? "—" : money(BASE.revenue * paper().share * RANGE[state.range] * PLATFORM[state.platform] / 3), noApp ? na() : delta(0.12, "vs previous month"))}
      <div class="card span-8"><h2>New downloads per week</h2><p class="sub">App Store Connect and Google Play Console</p>
        ${noApp ? `<p class="muted">Downloads apply to the iOS and Android apps. Switch the platform filter to see them.</p>` :
          lineChart([{ name: "iOS", color: "#14130f", values: iosS }, { name: "Android", color: "#4f9e3f", values: andS, fill: true }], weeks)}
      </div>
      <div class="card span-4"><h2>Listens by paper</h2><p class="sub">Narrated articles played in the app</p>${hbars(listenRows)}</div>
      <div class="card span-12"><h2>Most-listened articles</h2><p class="sub">Firebase · listens and average completion</p>
        <table><thead><tr><th>Article</th><th>Paper</th><th class="num">Listens</th><th class="num">Completion</th></tr></thead><tbody>
        ${top.map(r => `<tr><td>${r[0]}</td><td>${chip(r[1])}</td><td class="num">${fmt(r[2] * RANGE[state.range] * PLATFORM[state.platform])}</td><td class="num">${pct(r[3], 0)}</td></tr>`).join("")}
        </tbody></table></div>`;
  }
  function chip(name) { const p = PAPERS.find(x => x.name === name) || PAPERS[0]; return `<span class="chip"><b style="background:${p.color}"></b>${name}</span>`; }

  function acquisition() {
    const base = (BASE.ios + BASE.android) * paper().share * RANGE[state.range] * PLATFORM[state.platform];
    const rows = CHANNELS.filter(c => state.channel === "all" || c.id === state.channel).map(c => {
      return { ...c, installs: base * c.share };
    });
    const regions = PAPERS.filter(p => p.id !== "all" && (state.paper === "all" || p.id === state.paper)).map((p, i) => {
      return { p, installs: (BASE.ios + BASE.android) * p.share * RANGE[state.range] * PLATFORM[state.platform], qr: [0.31, 0.38, 0.29, 0.36, 0.40][i % 5], listen: [0.48, 0.52, 0.44, 0.50, 0.61][i % 5] };
    });
    const web = state.platform === "web";
    return `
      <div class="card span-7"><h2>Installs by channel</h2><p class="sub">Each channel has its own tracking link, so every install is counted once</p>
        ${web ? `<p class="muted">Installs apply to the iOS and Android apps.</p>` : hbars(rows.map(r => ({ label: r.name, value: r.installs, color: "#4f9e3f" })))}
      </div>
      <div class="card span-5"><h2>Readers who keep listening</h2><p class="sub">Share of installs still listening after 7 days</p>
        ${hbars(rows.map(r => ({ label: r.name, value: r.d7, color: "#99d4bf" })), { valueFmt: v => pct(v, 0), max: 1 })}
        <p class="muted" style="margin-top:10px">Downloads alone can mislead. This shows which channels bring readers who stay.</p>
      </div>
      <div class="card span-12"><h2>Channel summary</h2><p class="sub">Every channel uses your own space: print, websites, store listings and partners</p>
        <table><thead><tr><th>Channel</th><th class="num">Installs</th><th class="num">Share of installs</th><th class="num">Still listening · day 7</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td>${r.name}</td><td class="num">${web ? "—" : fmt(r.installs)}</td><td class="num">${pct(r.share, 0)}</td><td class="num">${pct(r.d7, 0)}</td></tr>`).join("")}
        </tbody></table></div>
      <div class="card span-12"><h2>Installs by paper and region</h2><p class="sub">From each paper's own QR code and website banner links</p>
        <table><thead><tr><th>Paper</th><th>Region</th><th class="num">Installs</th><th class="num">From the print QR code</th><th class="num">First listen rate</th></tr></thead><tbody>
        ${regions.map(r => `<tr><td>${chip(r.p.name)}</td><td>${r.p.region}</td><td class="num">${web ? "—" : fmt(r.installs)}</td><td class="num">${pct(r.qr, 0)}</td><td class="num">${pct(r.listen, 0)}</td></tr>`).join("")}
        </tbody></table></div>`;
  }

  function search() {
    const f = webFactor();
    const sites = [["altomedia.ca", "all", 0.05], ["bonjourontario.ca", "bonjour", 0.17], ["laction.ca", "laction", 0.13], ["lemetropolitain.com", "metro", 0.31], ["leregional.com", "regional", 0.19], ["lerempart.ca", "rempart", 0.15]]
      .filter(s => state.paper === "all" || s[1] === state.paper);
    const q = [
      ["nouvelles francophones toronto", "lemetropolitain.com", 3120, 182, 4.2, 14],
      ["école secondaire hamilton français", "leregional.com", 2480, 151, 5.8, 9],
      ["pont gordie howe nouvelles", "lerempart.ca", 4210, 139, 7.1, 11],
      ["mois de la francophonie ontario 2027", "bonjourontario.ca", 1960, 128, 3.4, 17],
      ["journal français windsor", "lerempart.ca", 980, 96, 2.1, 12],
      ["lakeshore serre agriculture", "laction.ca", 1340, 71, 6.6, 3],
      ["écouter les nouvelles en français", "bonjourontario.ca", 760, 64, 8.9, 22],
    ].filter(r => state.paper === "all" || sites.some(s => s[0] === r[1]));
    const zero = f === 0;
    return `
      ${kpi("Clicks from Google", zero ? "—" : fmt(48200 * f), zero ? na() : delta(0.34), "span-3")}
      ${kpi("Impressions", zero ? "—" : fmt(1260000 * f), zero ? na() : delta(0.41), "span-3")}
      ${kpi("Click-through rate", zero ? "—" : "3.8%", zero ? na() : delta(-0.02), "span-3")}
      ${kpi("Average position", zero ? "—" : "11.4", zero ? na() : `<p class="delta up">▲ 3.2 places <span>vs previous period</span></p>`, "span-3")}
      <div class="card span-5"><h2>Clicks by site</h2><p class="sub">Search Console · six verified properties</p>
        ${hbars(sites.map(s => ({ label: s[0], value: 48200 * RANGE[state.range] * s[2] * (zero ? 0 : 1), color: (PAPERS.find(p => p.id === s[1]) || PAPERS[0]).color })))}
      </div>
      <div class="card span-7"><h2>Clicks over time</h2><p class="sub">All six sites combined</p>
        ${lineChart([{ name: "Clicks", color: "#00683d", values: series(13, 2400 * paper().share, 0.045, 0.18, 5), fill: true }], weekLabels(13))}
      </div>
      <div class="card span-12"><h2>Top queries, and which lead to app installs</h2><p class="sub">Queries from Search Console joined with "Listen in the app" banner installs from Google Analytics</p>
        <table><thead><tr><th>Query</th><th>Site</th><th class="num">Impressions</th><th class="num">Clicks</th><th class="num">Position</th><th class="num">App installs</th></tr></thead><tbody>
        ${q.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td class="num">${fmt(r[2] * RANGE[state.range])}</td><td class="num">${fmt(r[3] * RANGE[state.range])}</td><td class="num">${r[4]}</td><td class="num">${fmt(r[5] * RANGE[state.range])}</td></tr>`).join("")}
        </tbody></table></div>`;
  }

  function engagement() {
    const noApp = state.platform === "web";
    const cohorts = [["Week of Oct 5", 0.52, 0.31, 0.19], ["Week of Oct 19", 0.55, 0.33, 0.21], ["Week of Nov 2", 0.57, 0.35, 0.22], ["Week of Nov 16", 0.6, 0.37, null], ["Week of Nov 30", 0.61, null, null]];
    const heat = v => (v == null ? `<td class="h" style="background:#f3f0e9;color:#9a968c">—</td>` : `<td class="h" style="background:rgba(79,158,63,${0.12 + v * 0.9})">${pct(v, 0)}</td>`);
    const sections = [["Actualités locales", 0.31], ["Éducation", 0.17], ["Culture", 0.16], ["Sports", 0.14], ["Affaires", 0.12], ["Opinion", 0.1]];
    const byPaper = papersOnly().map(p => ({ label: p.name, value: { bonjour: 6.1, laction: 7.4, metro: 5.2, regional: 6.6, rempart: 8.3 }[p.id], color: p.color }));
    return `
      ${kpi("Listens per reader", noApp ? "—" : "7.3", noApp ? na() : delta(0.11), "span-3")}
      ${kpi("Average completion", noApp ? "—" : "71%", noApp ? na() : delta(0.04), "span-3")}
      ${kpi("Back the next day", noApp ? "—" : "57%", noApp ? na() : delta(0.06), "span-3")}
      ${kpi("Still listening · day 30", noApp ? "—" : "21%", noApp ? na() : delta(0.09), "span-3")}
      <div class="card span-7"><h2>Retention by install week</h2><p class="sub">Share of new readers who came back on day 1, day 7 and day 30</p>
        <table class="heat"><thead><tr><th>Installed</th><th class="num" style="text-align:center">Day 1</th><th class="num" style="text-align:center">Day 7</th><th class="num" style="text-align:center">Day 30</th></tr></thead><tbody>
        ${cohorts.map(c => `<tr><td>${c[0]}</td>${heat(c[1])}${heat(c[2])}${heat(c[3])}</tr>`).join("")}
        </tbody></table></div>
      <div class="card span-5"><h2>Average listening time per week</h2><p class="sub">Minutes per active reader, by paper</p>
        ${hbars(byPaper, { valueFmt: v => fmt(v, 1) + " min" })}</div>
      <div class="card span-12"><h2>Top sections</h2><p class="sub">Share of all listens · ${paper().name}</p>
        ${hbars(sections.map(s => ({ label: s[0], value: s[1], color: "#1e3a2e" })), { valueFmt: v => pct(v, 0), max: 0.35 })}</div>`;
  }

  function insights() {
    const items = [
      ["Region", "Windsor readers listen the longest: 8.3 minutes a week, 37% above the network average.", "Le Rempart listening time vs network, last 90 days", "Lead with Windsor when selling sponsored audio. Its slots sell first."],
      ["Channel", "Print QR codes bring readers who stay: 58% are still listening after 7 days.", "Day-7 retention by install channel", "Print advertisers can be told the paper also drives app readers."],
      ["Search", "\"pont gordie howe nouvelles\" sends 139 clicks and 11 app installs a quarter.", "Search Console joined with banner installs", "A bridge-traffic sponsor fits this story stream."],
      ["Product", "Sponsored audio is heard to the end 71% of the time.", "Average completion of narrated articles with a sponsor line", "Audio sponsors get a measurable, finished listen, not just a view."],
      ["Growth", "Monthly active readers are up 16% this period, and Android is growing faster than iOS.", "Firebase active users, current vs previous period", "Show the trend in every renewal meeting."],
      ["Print", "40% of Le Rempart's app installs come from the QR code in the paper, the highest of the five.", "Installs by tracking link and paper", "Give the QR code a fixed, larger spot in every paper."],
    ];
    return items.map(i => `<div class="card insight span-6"><p class="kicker">${i[0]}</p><p class="big">${i[1]}</p><p class="how">Based on: ${i[2]}</p><p class="use"><b>Use it:</b> ${i[3]}</p></div>`).join("") +
      `<div class="card span-12"><p class="muted">Insights are short findings written from the dashboard data each month. They are suggestions for your sales team, and every number links back to the module it came from.</p></div>`;
  }

  const RENDER = { overview, acquisition, search, engagement, inventory: () => window.BOLive.inventory(), insights, reports: () => window.BOLive.reports(), production: () => window.BOProd.production(), builder: () => window.BOEditor.render(), learned: () => window.BOProd.learned() };

  // ---------- Wiring ----------
  function renderNav() {
    $("#nav").innerHTML = PAGES.map(p => (p.sep ? `<p class="nav-sep">${p.sep}</p>` : `<button data-page="${p.id}" ${p.id === state.page ? 'aria-current="page"' : ""}><span class="dot"></span>${p.label}</button>`)).join("");
  }
  function render() {
    const meta = PAGES.find(p => p.id === state.page);
    $("#page-eyebrow").textContent = meta.eyebrow;
    $("#page-title").textContent = TITLES[state.page];
    $(".filters").style.display = ["reports", "production", "builder", "learned"].includes(state.page) ? "none" : "";
    $(".refresh").textContent = ["production", "builder", "learned"].includes(state.page) ? "Updates as files arrive" : "Updated daily · 6:00 a.m.";
    document.body.classList.toggle("editor-mode", state.page === "builder");
    $("#page").innerHTML = RENDER[state.page]();
    if (state.page === "builder") window.BOEditor.mount();
    renderNav();
    window.BOLive.frame(state.page);
    window.BOTour && window.BOTour.afterRender(state.page);
    document.title = `${meta.label} · Bonjour Ontario dashboard (demo)`;
  }
  $("#f-paper").innerHTML = PAPERS.map(p => `<option value="${p.id}">${p.id === "all" ? p.name : `${p.name} · ${p.region}`}</option>`).join("");
  ["range", "paper", "platform", "channel"].forEach(k => $(`#f-${k}`).addEventListener("change", e => { state[k] = e.target.value; render(); window.BOLive.open(state.page); }));
  $("#nav").addEventListener("click", e => { const b = e.target.closest("button[data-page]"); if (!b) return; go(b.dataset.page); });
  window.BOToast = toast;
  window.BOGo = id => go(id);
  const go = id => { state.page = id; history.replaceState(null, "", "#" + id); render(); window.BOLive.open(id); window.scrollTo({ top: 0 }); };
  $("#page").addEventListener("click", e => {
    if (window.BOLive.onClick(e)) return;
    window.BOProd.onClick(e, render, go);
  });
  const fromHash = () => { const h = location.hash.slice(1); if (RENDER[h]) state.page = h; };
  window.addEventListener("hashchange", () => { fromHash(); render(); window.BOLive.open(state.page); });
  window.BOLive.init({ state, render, kpi, fmt, pct, hbars, lineChart, paper, toast });
  fromHash();
  render();
  window.BOLive.open(state.page);
})();
