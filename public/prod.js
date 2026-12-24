/* Bonjour Ontario · Print production (demo)
   Automatic layout of the weekly paper, built on measurements from Le Métropolitain's printer PDFs
   (3 and 10 Dec 2026): 11 x 15 in tabloid, 10.5 x 14 in live area, text on 5 columns of 2 in,
   ads on the rate card's 10 columns x 200 agate lines, body Calisto MT 10.5/12 at about 5.2 words a line.
   Every advertiser, story and author below is invented sample data. */
window.BOProd = (() => {
  "use strict";
  // ---------- Measured specs ----------
  const PAGE_W = 792, PAGE_H = 1080, LIVE_X = 18, LIVE_Y = 36, LIVE_W = 756, LIVE_H = 1008;
  const COLS = 10, LINES = 200;                 // ad grid: 10 columns x 200 agate lines (rate card)
  const AGATE = LIVE_H / LINES;                 // 5.04 pt
  const TCOLS = 5, TCOL_W = 143.6, TGUT = 9.5;  // text grid: 5 columns of 2 in; 1 text column = 2 ad columns
  const LEAD = 12, WPL = 5.2;                   // body 10.5 pt on 12 pt, about 5.2 words per line
  const HEAD_PT = 29.24, HEAD_LEAD = 29, FRONT_PT = 70, FRONT_LEAD = 64;
  const tx = t => LIVE_X + t * (TCOL_W + TGUT);          // left edge of text column t
  const tw = n => n * TCOL_W + (n - 1) * TGUT;           // width of n text columns
  const ay = r => LIVE_Y + r * AGATE;                     // agate row to pt
  const adX = c => LIVE_X + c * (LIVE_W + TGUT) / COLS;   // ad column to pt
  const adW = w => w * (LIVE_W + TGUT) / COLS - TGUT;

  // Rate card sizes: [ad columns, agate lines tall]. Several sizes come in more than one shape.
  const SIZES = {
    "Full page": [[10, 200]],
    "3/4 page": [[10, 150], [8, 187]],
    "2/3 page": [[8, 166]],
    "1/2 page": [[10, 100], [8, 125], [6, 167]],
    "1/3 page": [[6, 111], [4, 166]],
    "1/4 page": [[6, 83], [4, 125]],
    "1/5 page": [[4, 100]],
    "1/6 page": [[4, 83]],
    "1/8 page": [[4, 62]],
    "1/10 page": [[4, 50]],
    "Card": [[4, 28]],
  };
  const inch = l => (l / 14).toFixed(2).replace(/\.?0+$/, "");

  const PRINT_PAPERS = [
    { id: "metro", name: "Le Métropolitain", url: "www.lemetropolitain.com", logo: "/logos/lemetropolitan.png", color: "#6b6862", pages: 12, seed: 11 },
    { id: "regional", name: "Le Régional", url: "www.leregional.com", logo: "/logos/leregional.png", color: "#0a3268", pages: 12, seed: 23 },
    { id: "rempart", name: "Le Rempart", url: "www.lerempart.ca", logo: "/logos/lerempart.png", color: "#0090c8", pages: 12, seed: 37 },
    { id: "laction", name: "L'Action", url: "www.laction.ca", logo: "/logos/laction.png", color: "#c1071e", pages: 8, seed: 41 },
  ];

  const AD_POOL = [
    ["Caisse Horizon", "1/4 page", true, "ok"],
    ["Fondation Rivière-Rouge", "1/2 page", true, "rgb"],
    ["Collège des Rivières", "1/3 page", true, "ok"],
    ["Bonjour Ontario app (house ad)", "1/4 page", true, "ok"],
    ["Centre d'alphabétisation du Lac", "1/2 page", false, "ok"],
    ["Avis public municipal", "1/2 page", false, "ok"],
    ["Association des aînés de l'Est", "1/4 page", false, "colourfile"],
    ["Coop du Nord", "1/6 page", false, "ok"],
    ["Résidence Les Érables", "1/8 page", false, "missing"],
    ["Théâtre du Quai", "Card", false, "ok"],
    ["Clinique dentaire Soleil", "1/10 page", false, "ok"],
    ["Garage Lafrance & fils", "1/8 page", false, "size"],
  ];
  const AUTHORS = ["Mélanie Roy", "Karim Benali", "Sophie Tremblay", "Luc Gagnon", "Aïcha Diallo"];
  const STORY_POOL = [
    ["Le Centre communautaire de l'Est remercie ses partenaires", 520, 3],
    ["Le campus francophone obtient un sursis", 699, 1],
    ["Dégustation solidaire au centre d'accueil", 472, 3],
    ["Noël avant l'heure au club de l'âge d'or", 333, 2],
    ["Une voix franco à la radio communautaire", 700, 1],
    ["Salon du livre : un déjeuner-conférence très couru", 653, 2],
    ["Le Labo fête ses 20 ans avec un encan", 484, 1],
    ["Rencontre d'affaires : des ponts vers l'Afrique du Nord", 585, 2],
    ["Résolutions 2027 : la parole aux jeunes", 650, 1],
    ["Santé en français : une consultation régionale", 619, 2],
    ["Un observatoire pour documenter le racisme", 720, 1],
    ["Club de lecture : les coups de cœur de décembre", 450, 1],
    ["Hockey mineur : les Francos en finale", 380, 2],
    ["Chronique : l'hiver en français", 520, 1],
    ["Nouvelle traverse : le service prolongé", 100, 1, "brief"],
    ["Prix littéraire : deux lauréats franco", 100, 1, "brief"],
    ["Marché de Noël : record de visiteurs", 100, 1, "brief"],
    ["Bénévoles recherchés pour la guignolée", 100, 1, "brief"],
  ];

  // Fixed weekly furniture measured from the two editions: [page, adCol, row, adCols, rows, label, kind]
  const HEADER_ROWS = 5; // page header band (y 30-51 pt) before the first headline at about 62 pt
  // One design per paper: masthead, running heads and fixed features. Le Métropolitain's is measured from its InDesign
  // issues; the other papers use it, marked provisional, until their own files arrive (then: their own entry here).
  const DESIGNS = {
    metro: { source: "Measured from Le Métropolitain's InDesign issues (3 and 10 Dec 2026)", furniture: furnitureMetro },
  };
  const designOf = paperId => DESIGNS[paperId] ? { ...DESIGNS[paperId], provisional: false } : { ...DESIGNS.metro, provisional: true };
  // A real edition of a paper still on the borrowed design gets the masthead and running heads only: Le Métropolitain's
  // weekly features (Éphémérides, Sudoku, Horoscope…) would hold space this paper may not use.
  const furniture = (N, paperId) => {
    const d = designOf(paperId), all = d.furniture(N);
    return d.provisional && window.BOReal && window.BOReal.data ? all.filter(f => f[6] !== "fixed") : all;
  };
  function furnitureMetro(N) {
    const f = [[1, 0, 0, 10, 23, `Masthead · ${window.BOReal && window.BOReal.data ? window.BOReal.mastDate() : "Le jeudi 17 décembre 2026 · Vol. 34 no 40"}`, "mast"]];
    for (let n = 2; n <= N; n++) f.push([n, 0, 0, 10, HEADER_ROWS, "Page header", "header"]);
    f.push([2, 0, HEADER_ROWS, 4, LINES - HEADER_ROWS, "Éphémérides", "fixed"]);
    f.push([2, 4, 128, 6, 72, "Sudoku", "fixed"]);
    f.push([4, 0, 160, 4, 40, "Staff box", "fixed"]);
    if (N >= 12) {
      f.push([5, 4, 116, 6, 84, "House ads row", "fixed"]);
      f.push([N - 2, 0, HEADER_ROWS, 10, LINES - HEADER_ROWS, "Actualité scientifique (syndicated page, placed as supplied)", "fixed"]);
    }
    f.push([N - 1, 0, HEADER_ROWS, 10, LINES - HEADER_ROWS, "Horoscope · crossword · word search", "fixed"]);
    return f;
  }

  function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  function shuffle(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---------- Issue data ----------
  function issueFor(paperId) {
    if (window.BOReal && window.BOReal.data) return window.BOReal.data; // a real issue from the Hub (printlive.js)
    const p = PRINT_PAPERS.find(x => x.id === paperId);
    const r = rng(p.seed);
    const adCount = p.pages === 8 ? 7 : 10;
    const ads = (p.id === "metro" ? AD_POOL.slice(0, adCount) : shuffle(AD_POOL, r).slice(0, adCount)).map((a, i) => ({
      id: "A" + (i + 1), name: a[0], size: a[1], colour: a[2], file: a[3],
    }));
    const longN = p.pages === 8 ? 7 : 14, briefs = STORY_POOL.filter(s => s[3]);
    const longs = STORY_POOL.filter(s => !s[3]);
    const pool = (p.id === "metro" ? longs : [longs[0]].concat(shuffle(longs.slice(1), r))).slice(0, longN).concat(p.pages === 8 ? briefs.slice(0, 2) : briefs);
    const stories = pool.map((s, i) => ({
      id: "S" + (i + 1), title: s[0], words: s[1], photos: s[2], brief: !!s[3],
      author: AUTHORS[(i + p.seed) % AUTHORS.length], front: i === 0,
      status: i === longN - 2 ? "Editing" : "Ready",
    }));
    return { paper: p, ads, stories };
  }

  // ---------- Copy fit (measured) ----------
  const headLines = (title, cols, front) => {
    const charW = front ? 34 : 15.5;
    return Math.min(3, Math.max(1, Math.ceil(title.length * charW / tw(cols))));
  };
  function fitBlock(story, cols, heightPt, extraColPt, front) {
    // Space in column-points; the photo absorbs slack between a minimum and maximum height.
    const hl = headLines(story.title, cols, front);
    const headH = hl * (front ? FRONT_LEAD : HEAD_LEAD) + 12;
    const byline = 18;
    const pc = story.photos ? (front ? Math.min(cols, 5) : cols <= 2 ? cols : Math.min(cols, story.photos > 1 ? 3 : 2)) : 0;
    const pw = pc ? tw(pc) : 0;
    const minH = pc ? pw * (front ? 0.55 : 0.45) : 0, maxH = pc ? pw * (front ? 0.75 : 1.0) : 0;
    const caption = pc ? 26 : 0;
    const base = cols * heightPt + extraColPt - cols * headH - byline;
    const textNeed = story.words / WPL * LEAD;
    const slack = base - textNeed;
    const photoH = pc ? Math.max(minH, Math.min(maxH, slack / pc - caption)) : 0;
    const textArea = base - pc * (photoH + caption);
    const cap = Math.max(0, Math.round(textArea / LEAD * WPL));
    const diff = story.words - cap;
    const fit = Math.abs(diff) <= Math.max(30, cap * 0.06) ? "fits" : diff > 0 ? "over" : "short";
    return { hl, headH, pc, pw, photoH, caption, cap, diff, fit };
  }
  const needColPt = s => s.words / WPL * LEAD + 2.5 * (HEAD_LEAD * 2 + 12) + (s.photos ? 2 * (tw(2) * 0.6 + 26) : 0);

  /** Page templates for a real issue (printlive.js), or null: then the automatic layout invents the pages. */
  function templatesFor(issue) {
    const R = window.BOReal;
    if (!R || !R.data || issue.stories !== R.data.stories || !R.templates || !R.templates.length) return null;
    return R.templates.filter(t => Array.isArray(t.slots) && t.slots.length);
  }

  // ---------- Layout engine (demo version of the real one) ----------
  function layout(issue, opts) {
    const { paper, ads, stories } = issue;
    const N = paper.pages;
    const colourPages = opts.plate ? [1, N / 2, N / 2 + 1, N] : [];
    const pages = Array.from({ length: N }, (_, i) => ({ n: i + 1, colour: colourPages.includes(i + 1), grid: Array.from({ length: COLS }, () => new Uint8Array(LINES)), items: [] }));
    const occupy = (pg, x, y, w, h) => { for (let c = x; c < x + w; c++) pg.grid[c].fill(1, y, y + h); };
    const free = (pg, x, y, w, h) => { if (x < 0 || y < 0 || x + w > COLS || y + h > LINES) return false; for (let c = x; c < x + w; c++) for (let l = y; l < y + h; l++) if (pg.grid[c][l]) return false; return true; };
    const used = pg => pg.grid.reduce((s, col) => s + col.reduce((a, b) => a + b, 0), 0);
    const fullPages = new Set(furniture(N, paper.id).filter(f => f[3] === 10 && f[4] >= LINES - HEADER_ROWS).map(f => f[0]));

    furniture(N, paper.id).forEach(([n, x, y, w, h, label, kind]) => { const pg = pages[n - 1]; if (!pg) return; occupy(pg, x, y, w, h); pg.items.push({ type: kind, x, y, w, h, label }); });

    // Ads: biggest first; colour ads onto colour pages; stacked from the bottom, aligned to text columns.
    const r = rng(7 + opts.version * 101);
    const preferRight = opts.version % 2 === 0;
    const placed = [], unplaced = [];
    const T = templatesFor(issue);
    const fitsSlot = (s, w, h) => s.w === w && Math.abs(s.h - h) <= 20;
    const orderOf = list => list.map((t, i) => list[(i + opts.version * 3) % list.length]); // each version starts elsewhere
    let remainingAds = ads.filter(a => a.file !== "missing");
    // An ad sold on a page (front strip, page 3, back page) goes there and nowhere else. The others never take
    // page 1 or 2, nor a page another ad was sold on, so that place stays free for it.
    const soldOn = ad => ({ front: 1, p3: 3, back: N }[ad.position] || null);
    const sold = new Set(ads.map(soldOn).filter(Boolean));
    const adPages = (ad, wantColour) => soldOn(ad) ? pages.filter(pg => pg.n === soldOn(ad))
      : pages.filter(pg => pg.n !== 1 && pg.n !== 2 && !sold.has(pg.n) && !fullPages.has(pg.n) && (wantColour ? pg.colour : true));

    // Full-page ads first: each takes a whole page, running header included (the ad is made to the full 10 × 200).
    // Its sold page, else the latest free inside page (ads sit at the back of the paper), never the front page.
    const isFull = ad => SIZES[ad.size] && SIZES[ad.size][0][0] === COLS && SIZES[ad.size][0][1] >= LINES;
    const bare = pg => pg.items.every(it => it.type === "header") && pg.n !== 1;
    remainingAds = remainingAds.filter(ad => {
      if (!isFull(ad)) return true;
      const wantColour = ad.colour && opts.plate;
      const pg = adPages(ad, wantColour).filter(bare).sort((a, b) => b.n - a.n)[0]
        || (!soldOn(ad) && wantColour ? adPages(ad, false).filter(bare).sort((a, b) => b.n - a.n)[0] : null);
      if (!pg) { unplaced.push(ad); return false; }
      pg.items = pg.items.filter(it => it.type !== "header");
      pg.grid.forEach(col => col.fill(0));
      occupy(pg, 0, 0, COLS, LINES);
      pg.items.push({ type: "ad", x: 0, y: 0, w: COLS, h: LINES, ad, printsBW: ad.colour && !pg.colour });
      placed.push({ ad, page: pg.n, x: 0, y: 0, w: COLS, h: LINES });
      fullPages.add(pg.n); // no stories, no template, no other ad on it
      return false;
    });
    if (T) {
      // A page takes the first template (in this version's order) that has a free slot for the ad; the ad sits at the
      // slot's bottom, in the rate-card shape that matches it.
      const inner = orderOf(T.filter(t => !t.front));
      remainingAds = remainingAds.sort((a, b) => SIZES[b.size][0][0] * SIZES[b.size][0][1] - SIZES[a.size][0][0] * SIZES[a.size][0][1]).filter(ad => {
        const wantColour = ad.colour && opts.plate;
        if (soldOn(ad) === 1) return true; // the front page keeps its own template: placed by the search below
        const candidates = adPages(ad, wantColour).sort((a, b) => (wantColour ? 0 : (a.colour - b.colour)) || ((a.tpl ? 0 : 1) - (b.tpl ? 0 : 1)));
        for (const pg of candidates) {
          for (const t of pg.tpl ? [pg.tpl] : inner) {
            for (const [k, sl] of t.slots.entries()) {
              if (sl.kind !== "ad" || (pg.usedSlots && pg.usedSlots.has(k))) continue;
              const shape = SIZES[ad.size].find(([w, h]) => fitsSlot(sl, w, h));
              if (!shape) continue;
              const [w, h] = shape, y = Math.min(LINES - h, sl.y + sl.h - h);
              if (!free(pg, sl.x, y, w, h)) continue;
              pg.tpl = t; (pg.usedSlots = pg.usedSlots || new Set()).add(k);
              occupy(pg, sl.x, y, w, h);
              pg.items.push({ type: "ad", x: sl.x, y, w, h, ad, printsBW: ad.colour && !pg.colour });
              placed.push({ ad, page: pg.n, x: sl.x, y, w, h });
              return false;
            }
          }
        }
        return true; // no template slot: placed by the usual search below
      });
    }
    const sorted = remainingAds.sort((a, b) => SIZES[b.size][0][0] * SIZES[b.size][0][1] - SIZES[a.size][0][0] * SIZES[a.size][0][1]);
    sorted.forEach(ad => {
      const wantColour = ad.colour && opts.plate;
      const candidates = adPages(ad, wantColour).sort((a, b) => (wantColour ? 0 : (a.colour - b.colour)) || (used(a) - used(b)) || (r() - 0.5));
      for (const pg of candidates) {
        // A page keeps 40% for news, except the page an ad was sold on (a full-page back-page ad fills it)
        if (!soldOn(ad) && used(pg) + SIZES[ad.size][0][0] * SIZES[ad.size][0][1] > COLS * LINES * 0.6) continue;
        let best = null;
        for (const [w, h] of SIZES[ad.size]) {
          for (let y = LINES - h; y >= HEADER_ROWS; y--) {
            for (let k = 0; k <= COLS - w; k += 2) { const x = preferRight ? COLS - w - k : k; if (free(pg, x, y, w, h)) { if (!best || y > best.y) best = { x, y, w, h }; break; } }
            if (best) break;
          }
        }
        if (best) { occupy(pg, best.x, best.y, best.w, best.h); pg.items.push({ type: "ad", ...best, ad, printsBW: ad.colour && !pg.colour }); placed.push({ ad, page: pg.n, ...best }); return; }
      }
      unplaced.push(ad);
    });

    // Free space per text column (a text column is free where both of its ad columns are free).
    const regionsOf = pg => {
      const seg = [];
      for (let t = 0; t < TCOLS; t++) {
        const a = pg.grid[2 * t], b = pg.grid[2 * t + 1];
        let s = 0; while (s < LINES && (a[s] || b[s])) s++;
        let e = s; while (e < LINES && !a[e] && !b[e]) e++;
        seg.push([s, e]);
      }
      const regs = []; let t = 0;
      while (t < TCOLS) {
        const [s, e] = seg[t]; let w = 1;
        while (t + w < TCOLS && seg[t + w][0] === s && seg[t + w][1] === e) w++;
        if (e - s >= 24) regs.push({ t, w, y: s, h: e - s });
        t += w;
      }
      return regs;
    };
    const colPt = g => g.w * g.h * AGATE;
    const capacity = pg => regionsOf(pg).reduce((s, g) => s + colPt(g), 0);
    if (T) {
      storiesFromTemplates(T);
    } else {
    const pageStories = pages.map(() => []);
    const queue = stories.filter(s => s.status === "Ready");
    const front = queue.find(s => s.front);
    if (front) pageStories[0].push(front);
    const rest = queue.filter(s => !s.front).sort((a, b) => b.words - a.words);
    const remaining = pages.map((pg, i) => (i === 0 ? -1e9 : capacity(pg)));
    rest.forEach(s => {
      let bi = -1;
      remaining.forEach((cap, i) => { if (bi < 0 || cap > remaining[bi]) bi = i; });
      if (remaining[bi] < needColPt(s) * 0.5) return; // no room: stays in the queue for the editor
      pageStories[bi].push(s); remaining[bi] -= needColPt(s);
    });

    pages.forEach((pg, i) => {
      const list = pageStories[i]; const regs = regionsOf(pg).sort((a, b) => colPt(b) - colPt(a));
      if (!list.length) { regs.forEach(g => pg.items.push({ type: "gap", ...g })); return; }
      // A large second area gets its own story; the rest stack in the largest area.
      const own = [];
      if (list.length >= 2 && regs[1] && colPt(regs[1]) > needColPt(list[list.length - 1]) * 0.6) own.push([list.pop(), regs.splice(1, 1)[0]]);
      const main = regs[0]; const total = list.reduce((s, x) => s + needColPt(x), 0);
      let y = main.y;
      own.forEach(([s, g]) => pg.items.push({ type: "story", t: g.t, w: g.w, y: g.y, h: g.h, story: s, extra: [] }));
      list.forEach((s, k) => {
        const h = k === list.length - 1 ? main.y + main.h - y : Math.max(30, Math.round(main.h * needColPt(s) / total));
        pg.items.push({ type: "story", t: main.t, w: main.w, y, h, story: s, extra: [] });
        y += h;
      });
      const top = pg.items.filter(it => it.type === "story")[0]; // side columns continue the top story
      regs.slice(1).forEach(g => { if (colPt(g) > 250) top.extra.push(g); else pg.items.push({ type: "gap", ...g }); });
    });

    }

    // Pages from templates: each page without one yet takes the next template with no ad slot left empty (ads are
    // placed already). Story slots keep the cells still free; the longest stories take the biggest slots.
    function storiesFromTemplates(T) {
      const fronts = orderOf(T.filter(t => t.front)), inner = orderOf(T.filter(t => !t.front));
      let k = 0;
      pages.forEach(pg => {
        if (fullPages.has(pg.n) || pg.tpl) return;
        const list = pg.n === 1 ? fronts : inner;
        if (!list.length) return;
        const noAds = list.filter(t => !t.slots.some(sl => sl.kind === "ad"));
        pg.tpl = (noAds.length ? noAds : list)[k++ % (noAds.length || list.length)];
      });
      const slots = [];
      pages.forEach(pg => {
        if (!pg.tpl) return;
        pg.tpl.slots.forEach(sl => {
          if (sl.kind !== "story") return;
          const frames = sl.frames.map(f => clipFree(pg, f)).filter(Boolean);
          if (frames.length) slots.push({ pg, frames, area: frames.reduce((n, f) => n + f.w * f.h, 0) });
        });
      });
      slots.sort((a, b) => b.area - a.area);
      const queue = stories.filter(s => s.status === "Ready");
      const front = queue.find(s => s.front);
      const rest = queue.filter(s => s !== front).sort((a, b) => b.words - a.words);
      const put = (slot, story) => {
        if (slot.frames.some(f => !freeT(slot.pg, f))) return false;
        slot.frames.forEach(f => occupy(slot.pg, 2 * f.t, f.y, 2 * f.w, f.h));
        const [head, ...extra] = slot.frames;
        slot.pg.items.push({ type: "story", t: head.t, w: head.w, y: head.y, h: head.h, story, extra });
        return true;
      };
      const used = new Set();
      if (front) { const s = slots.find(x => x.pg.n === 1); if (s && put(s, front)) used.add(s); }
      // In page order: the first page with a slot big enough for the story (its biggest), else the biggest slot left.
      rest.forEach(story => {
        const open = slots.filter(x => !used.has(x) && x.pg.n !== 1), big = open.filter(x => x.area * AGATE >= needColPt(story));
        const s = big.length ? big.reduce((a, b) => (b.pg.n < a.pg.n ? b : a)) : open[0];
        if (s && put(s, story)) used.add(s);
      });
      pages.forEach(pg => regionsOf(pg).forEach(g => pg.items.push({ type: "gap", ...g })));
    }
    // The part of a template frame still free on this page: its longest free run of rows across all its columns.
    function clipFree(pg, f) {
      let best = null, s = null;
      for (let y = f.y; y <= f.y + f.h; y++) {
        const ok = y < f.y + f.h && freeT(pg, { t: f.t, w: f.w, y, h: 1 });
        if (ok && s === null) s = y;
        if (!ok && s !== null) { if (!best || y - s > best.h) best = { t: f.t, w: f.w, y: s, h: y - s }; s = null; }
      }
      return best && best.h >= 12 ? best : null;
    }
    function freeT(pg, f) { return free(pg, 2 * f.t, f.y, 2 * f.w, f.h); }

    pages.forEach(pg => pg.items.filter(it => it.type === "story").forEach(it => {
      Object.assign(it, fitBlock(it.story, it.w, it.h * AGATE, it.extra.reduce((s, g) => s + colPt(g), 0), pg.n === 1));
    }));

    unplaced.push(...ads.filter(a => a.file === "missing"));
    return { pages, placed, unplaced, colourPages };
  }

  // ---------- State ----------
  const S = { paper: "metro", plate: true, version: 0, page: 3 };
  const VERSIONS = ["a", "b", "c"];
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

  // ---------- Rendering (SVG in points, same coordinates as the printer PDF) ----------
  function pageSVG(pg, { big = false, paper } = {}) {
    let o = `<rect x="0" y="0" width="${PAGE_W}" height="${PAGE_H}" fill="#fff"/>`;
    for (let t = 0; t < TCOLS; t++) o += `<rect x="${tx(t)}" y="${LIVE_Y}" width="${TCOL_W}" height="${LIVE_H}" class="pg-col"/>`;
    const step = big ? LEAD : LEAD * 2;
    const lines = (x, w, y0, y1) => { let s = ""; for (let y = y0 + 9; y < y1 - 2; y += step) s += `<line x1="${x}" y1="${y}" x2="${x + w}" y2="${y}" class="st-line"/>`; return s; };
    pg.items.forEach(it => {
      if (it.type === "header") {
        const even = pg.n % 2 === 0, date = window.BOReal && window.BOReal.data ? window.BOReal.runDate() : "le 17 décembre 2026";
        const label = `${paper.name.toUpperCase()} • ${paper.url} | ${date}`;
        o += even
          ? `<text x="${LIVE_X}" y="51" class="h-num">${pg.n}</text><text x="${LIVE_X + 16}" y="47" class="h-run">${esc(label)}</text>`
          : `<text x="${LIVE_X + LIVE_W}" y="51" text-anchor="end" class="h-num">${pg.n}</text><text x="${LIVE_X + LIVE_W - 16}" y="47" text-anchor="end" class="h-run">${esc(`${date} | ${paper.url} • ${paper.name.toUpperCase()}`)}</text>`;
        return;
      }
      const X = adX(it.x ?? 0), Y = ay(it.y), W = adW(it.w), H = it.h * AGATE - 4;
      if (it.type === "mast") {
        o += `<image href="${paper.logo}" x="${LIVE_X}" y="${LIVE_Y - 6}" width="${LIVE_W * 0.62}" height="90" preserveAspectRatio="xMinYMid meet"/>`;
        o += `<line x1="${LIVE_X}" y1="${Y + H - 12}" x2="${LIVE_X + LIVE_W}" y2="${Y + H - 12}" class="mast-rule"/>`;
        if (big) o += `<text x="${LIVE_X}" y="${Y + H - 20}" class="m-date">${window.BOReal && window.BOReal.data ? window.BOReal.mastDate() : "Le jeudi 17 décembre 2026 • Vol. 34 no 40"}</text>`;
      } else if (it.type === "ad") {
        const colourAd = it.ad.colour && !it.printsBW;
        o += `<g class="pg-ad${colourAd ? " colour" : ""}${it.printsBW ? " warn" : ""}"><rect x="${X}" y="${Y}" width="${W}" height="${H}"/>`;
        o += big ? `<text x="${X + 10}" y="${Y + 22}" class="t-ad">${esc(it.ad.name)}</text><text x="${X + 10}" y="${Y + 38}" class="t-meta">${it.ad.size} · ${it.w} col × ${inch(it.h)} in · ${colourAd ? "colour" : "black & white"}</text>`
          : `<text x="${X + W / 2}" y="${Y + H / 2 + 8}" text-anchor="middle" class="t-ad-s">AD</text>`;
        o += `</g>`;
      } else if (it.type === "fixed") {
        o += `<g class="pg-fixed"><rect x="${X}" y="${Y}" width="${W}" height="${H}"/>${big ? `<text x="${X + 10}" y="${Y + 22}" class="t-fixed">${esc(it.label)}</text><text x="${X + 10}" y="${Y + 38}" class="t-meta">Same place every week · filled automatically</text>` : `<text x="${X + W / 2}" y="${Y + H / 2 + 6}" text-anchor="middle" class="t-fixed-s">${esc(it.label.split(/[ (·]/)[0])}</text>`}</g>`;
      } else if (it.type === "gap") {
        const gx = tx(it.t), gw = tw(it.w);
        o += `<g class="pg-gap"><rect x="${gx}" y="${Y}" width="${gw}" height="${H}"/>${big && H > 50 ? `<text x="${gx + gw / 2}" y="${Y + H / 2 + 4}" text-anchor="middle" class="t-meta">Open space · suggest a brief or house ad</text>` : ""}</g>`;
      } else if (it.type === "story") {
        const front = pg.n === 1;
        const x0 = tx(it.t), w0 = tw(it.w), y0 = Y + 2, y1 = Y + it.h * AGATE - 8;
        o += `<g class="pg-story ${it.fit}">`;
        o += `<rect x="${x0 - 3}" y="${y0 - 3}" width="${w0 + 6}" height="${y1 - y0 + 6}" class="st-bg"/>`;
        let y = y0;
        // Photo first on the front page (as printed), headline first inside.
        const drawPhoto = () => {
          if (!it.pc) return;
          const px = x0, pw = it.pw, ph = Math.min(it.photoH, y1 - y - 60);
          o += `<rect x="${px}" y="${y}" width="${pw}" height="${ph}" class="st-photo${pg.colour ? " colour" : ""}"/>`;
          if (big) o += `<text x="${px + 8}" y="${y + 16}" class="t-photo">Photo · ${it.pc} col · ${pg.colour ? "colour (CMYK)" : "grayscale"} · prepared automatically</text>`;
          o += big ? `<text x="${px}" y="${y + ph + 11}" class="t-cap">Légende de la photo. (Photo : ${esc(it.story.author)})</text>` : `<line x1="${px}" y1="${y + ph + 8}" x2="${px + pw * 0.7}" y2="${y + ph + 8}" class="st-cap"/>`;
          const bodyTop = y + ph + it.caption;
          // text beside the photo if it doesn't span the block
          if (it.pc < it.w) o += lines(x0 + tw(it.pc) + TGUT, tw(it.w - it.pc), y, bodyTop);
          y = bodyTop;
        };
        const drawHead = () => {
          const hh = it.headH - 12;
          if (big) o += `<foreignObject x="${x0}" y="${y}" width="${w0}" height="${hh + 6}"><div xmlns="http://www.w3.org/1999/xhtml" class="hl${front ? " front" : ""}">${esc(it.story.title)}</div></foreignObject>`;
          else for (let k = 0; k < it.hl; k++) o += `<rect x="${x0}" y="${y + k * (front ? FRONT_LEAD : HEAD_LEAD) + 4}" width="${w0 * (k === it.hl - 1 ? 0.6 : 0.95)}" height="${(front ? FRONT_PT : HEAD_PT) * 0.62}" class="st-head"/>`;
          y += it.headH;
        };
        if (front) { drawPhoto(); drawHead(); } else { drawHead(); drawPhoto(); }
        o += big ? `<text x="${x0}" y="${y + 9}" class="t-by">${esc(it.story.author)}</text>` : `<rect x="${x0}" y="${y + 2}" width="60" height="7" class="st-by"/>`;
        y += 18;
        for (let c = 0; c < it.w; c++) o += lines(tx(it.t + c), TCOL_W, y, y1);
        it.extra.forEach(g => { for (let c = 0; c < g.w; c++) o += lines(tx(g.t + c), TCOL_W, ay(g.y) + 2, ay(g.y + g.h) - 6); o += `<rect x="${tx(g.t) - 3}" y="${ay(g.y) - 1}" width="${tw(g.w) + 6}" height="${g.h * AGATE - 2}" class="st-bg"/>`; });
        o += `</g>`;
      }
    });
    return `<svg viewBox="0 0 ${PAGE_W} ${PAGE_H}" class="pg-svg" role="img" aria-label="Page ${pg.n} layout">${o}</svg>`;
  }

  function header(issue) {
    const R = window.BOReal;
    if (R) return `<div class="card span-12 pp-bar"><div class="pp-tabs"><button aria-pressed="true" title="${esc(issue.paper.name)}"><img src="${issue.paper.logo}" alt="${esc(issue.paper.name)}"></button></div>
      <div class="pp-issue"><b>Edition of ${R.dayLong(issue.paper.date)} · ${issue.paper.pages} pages${designOf(issue.paper.id).provisional ? ' <span class="tag" title="This paper\'s own InDesign files have not come yet: pages use Le Métropolitain\'s design.">Provisional design</span>' : ""}${templatesFor(issue) ? ` <span class="tag">${templatesFor(issue).length} page templates</span>` : ""}</b><span>Ad deadline ${R.dayShort(issue.paper.adDeadline)} · Printer ${R.dayShort(issue.paper.printerDeadline)} · <a href="/print/${encodeURIComponent(R.id)}">Back to the issue plan</a></span></div></div>`;
    const tabs = PRINT_PAPERS.map(p => `<button data-pp="${p.id}" ${p.id === S.paper ? 'aria-pressed="true"' : ""} aria-label="${p.name}" title="${p.name}"><img src="${p.logo}" alt="${p.name}"></button>`).join("");
    return `<div class="card span-12 pp-bar"><div class="pp-tabs">${tabs}</div>
      <div class="pp-issue"><b>Edition of Thursday, December 17</b><span>Ad deadline Fri Dec 11 · Printer Wed Dec 16, 3 p.m.</span></div></div>`;
  }

  function realWaiting() {
    const R = window.BOReal;
    if (!R || R.data) return "";
    if (!R.failed) { if (!R.loading) { R.loading = true; R.load(); } return `<div class="card span-12"><p class="muted">Loading the edition…</p></div>`; }
    const why = { forbidden: "Only editors and admins can open an edition's pages.", notFound: "This edition does not exist." }[R.failed] || "The Hub did not answer.";
    return `<div class="card span-12"><h2>The edition could not be opened</h2><p class="sub">${why}</p><a class="mini" href="/print">Print editions</a></div>`;
  }

  function production() {
    const wait = realWaiting(); if (wait) return wait;
    const real = !!window.BOReal;
    const issue = issueFor(S.paper); S._paperName = issue.paper.name;
    const L = layout(issue, S);
    // On a real issue the page editor's pages (saved or drafted) are the plan.
    const E = real ? window.BOEditor.summary() : null;
    const adsPlaced = E ? Object.keys(E.ads).length : L.placed.length, adsTotal = issue.ads.length;
    const colourAds = issue.ads.filter(a => a.colour);
    const premium = colourAds.length * 295, plateCost = 460;
    const fits = E ? Object.values(E.stories) : L.pages.flatMap(p => p.items.filter(i => i.type === "story"));
    const waiting = issue.stories.filter(s => !fits.some(f => f.story === s || f.story === s.id)).length;
    const needWork = fits.filter(f => f.fit !== "fits").length;
    const photos = issue.stories.reduce((s, x) => s + x.photos, 0);

    const R = window.BOReal;
    const steps = real ? [
      [R.dayShort(issue.paper.adDeadline), "Ad deadline", "Print ads booked with their files", "done"],
      ["Then", "Pages drafted", "Ads placed on the rate-card grid, colour plate decided", "done"],
      ["Until " + R.dayShort(issue.paper.printerDeadline), "Articles flow in", "From the newsroom as they are approved for print", "now"],
      [R.dayShort(issue.paper.printerDeadline), "Pages checked", "Fix flagged pages, approve each one", "next"],
      [R.dayShort(issue.paper.printerDeadline), "Printer PDF", "Owner sign-off and printer file: coming next", "next"],
    ] : [
      ["Fri", "Ad deadline", "Ads checked against the rate card as they arrive", "done"],
      ["Fri", "Flat plan drafted", "Ads placed, colour plate decided", "done"],
      ["Mon–Tue", "Stories flow in", "From the planner sheet as they turn Ready", "now"],
      ["Wed a.m.", "Editor review", "Fix flagged pages, approve the version", "next"],
      ["Wed 3 p.m.", "Printer PDF", "Checked and sent; web edition published", "next"],
    ];

    const flat = E ? E.flat : L.pages.map(pg => {
      const st = pg.items.filter(i => i.type === "story");
      const flag = st.some(s => s.fit !== "fits") || pg.items.some(i => i.printsBW || i.type === "gap") ? "flag" : "ok";
      return `<button class="fp-page ${pg.colour ? "is-colour" : ""}" data-pg="${pg.n}" aria-label="Open page ${pg.n}">
        ${pageSVG(pg, { paper: issue.paper })}
        <span class="fp-n">${pg.n}${pg.colour ? '<i class="cdot" title="Colour page"></i>' : ""}</span>
        <span class="fp-flag ${flag}">${flag === "ok" ? "Ready" : "Check"}</span></button>`;
    }).join("");

    const fileLabel = { awaiting: ["File missing · space held", "bad"], ok: [real ? "File received" : "Ready", "ok"], rgb: ["RGB file, converted to CMYK", "fixed"], colourfile: ["Colour file, booked B&W: converted", "fixed"], missing: ["File missing · reminder sent", "bad"], size: ["Wrong size (4.5 × 4 in) · flagged to sales", "bad"] };
    const adRows = issue.ads.map(a => {
      const p = E ? E.ads[a.id] : L.placed.find(x => x.ad.id === a.id); const [lab, cls] = fileLabel[a.file];
      const bw = p && a.colour && !(E ? p.colourPage : L.pages[p.page - 1].colour);
      return `<tr><td>${esc(a.name)}</td><td class="nowrap">${a.size}${p ? ` <span class="muted">${p.w} col</span>` : ""}</td><td>${a.colour ? '<span class="tag colour">Colour</span>' : '<span class="tag">B&amp;W</span>'}</td><td><span class="st ${cls}">${lab}</span>${bw ? ' <span class="st bad">Prints B&amp;W without plate</span>' : ""}</td><td class="num">${p ? "p. " + p.page : '<span class="muted">waiting</span>'}</td></tr>`;
    }).join("");

    const storyRows = issue.stories.map(s => {
      const pg = E ? (E.stories[s.id] && { n: E.stories[s.id].page }) : L.pages.find(p => p.items.some(i => i.story === s));
      const it = E ? E.stories[s.id] : pg && pg.items.find(i => i.story === s);
      const fit = !it ? '<span class="muted">not placed yet</span>' : it.fit === "fits" ? '<span class="st ok">Fits</span>' : it.fit === "over" ? `<span class="st warn">${it.diff} words over</span>` : `<span class="st warn">${-it.diff} words short</span>`;
      return `<tr><td>${esc(s.title)}${s.front ? ' <span class="tag front">Front</span>' : ""}${s.brief ? ' <span class="tag">Brief</span>' : ""}</td><td>${s.author}</td><td class="num">${s.words}</td><td class="num">${s.photos}</td><td>${s.status === "Ready" ? '<span class="st ok">Ready</span>' : '<span class="st fixed">Editing</span>'}</td><td class="num">${pg ? "p. " + pg.n : "–"}</td><td>${fit}</td></tr>`;
    }).join("");

    return `${header(issue)}
    <div class="card span-12"><h2>This week, step by step</h2><p class="sub">What runs on its own and where a person steps in.</p>
      <ol class="pipeline">${steps.map(s => `<li class="${s[3]}"><span class="when">${s[0]}</span><b>${s[1]}</b><span>${s[2]}</span></li>`).join("")}</ol></div>

    <div class="card kpi span-3"><span class="label">Ads placed automatically</span><span class="value">${adsPlaced} of ${adsTotal}</span><span class="delta ${adsPlaced === adsTotal ? "up" : "down"}">${adsTotal - adsPlaced ? adsTotal - adsPlaced + " waiting on files or sales" : "All in"}</span></div>
    <div class="card kpi span-3"><span class="label">Stories laid out</span><span class="value">${fits.length}</span><span class="delta ${needWork ? "down" : "up"}">${needWork ? needWork + " need a trim or more space" : "All fit"}</span></div>
    <div class="card kpi span-3"><span class="label">Photos prepared</span><span class="value">${photos}</span><span class="delta up">B&amp;W or CMYK by page, no manual copies</span></div>
    <div class="card kpi span-3 plate ${S.plate ? "on" : "off"}"><span class="label">Colour plate (pages 1, ${issue.paper.pages / 2}, ${issue.paper.pages / 2 + 1}, ${issue.paper.pages})</span>
      <span class="value">${premium > plateCost ? "Add it" : "Skip it"}</span>
      <span class="delta ${premium > plateCost ? "up" : "down"}">${colourAds.length} colour ads · $${premium.toLocaleString()} premium vs $${plateCost} plate</span>
      ${S.plate ? "" : `<span class="delta down">Plate is off: ${colourAds.length} colour ads would print in black &amp; white</span>`}
      <button class="mini" data-act="plate">${S.plate ? "Turn plate off" : "Turn plate on"}</button></div>

    <div class="card span-12" id="t-flat"><div class="card-head"><div><h2>Flat plan · version ${VERSIONS[S.version]}</h2><p class="sub">Drafted automatically. Colour pages have a green edge. Click a page to open it.</p></div>
      <div class="btns"><button class="mini" data-act="version">Try another version</button><button class="mini primary" data-goto="builder">Open page editor</button></div></div>
      <div class="flatplan">${flat}</div>
      <div class="legend"><span><i class="lg ad"></i>Ad</span><span><i class="lg adc"></i>Colour ad</span><span><i class="lg story"></i>Story</span><span><i class="lg fixed"></i>Weekly feature</span><span><i class="lg gap"></i>Open space</span><span><i class="lg warn"></i>Needs attention</span></div></div>

    <div class="card span-7" id="t-ads"><h2>Ad bookings for this edition</h2><p class="sub">Each file is checked against its rate-card size and colour as it arrives.</p>
      <table class="tbl"><thead><tr><th>Advertiser</th><th>Size</th><th>Ink</th><th>File check</th><th class="num">Page</th></tr></thead><tbody>${adRows}</tbody></table></div>
    <div class="card span-5" id="t-printer"><h2>Printer file</h2><p class="sub">Checked before it leaves. Settings confirmed with the printer during setup.</p>
      <ul class="checks">
        <li class="ok">Tabloid 11 × 15 in, ${issue.paper.pages} pages (multiple of 4)</li>
        <li class="ok">Colour only on plate pages</li>
        <li class="ok">All photos at print resolution</li>
        <li class="ok">Fonts embedded</li>
        ${real ? `<li class="${adsTotal - adsPlaced ? "warn" : "ok"}">${adsTotal - adsPlaced ? adsTotal - adsPlaced + " booked ad(s) not on a page yet" : "Every booked ad placed"}</li><li class="${issue.ads.some(a => a.file !== "ok") ? "warn" : "ok"}">${issue.ads.filter(a => a.file !== "ok").length ? issue.ads.filter(a => a.file !== "ok").length + " ad file(s) still missing" : "Every ad file received"}</li>` : `<li class="${L.unplaced.length ? "warn" : "ok"}">${L.unplaced.length ? L.unplaced.length + " booked ad not placed yet (file missing)" : "Every booked ad placed"}</li>`}
        <li class="${needWork ? "warn" : "ok"}">${needWork ? needWork + " story(ies) to trim or expand" : "Every story fits"}</li>
      </ul>
      <div class="btns"><button class="mini primary" data-act="printpdf">Export printer PDF</button><button class="mini" data-act="webpdf">Publish web edition</button></div></div>

    <div class="card span-12" id="t-stories"><h2>${real ? "Articles from the newsroom" : "Stories from the planner"}</h2><p class="sub">${real ? "Approved for print are laid out; those still at the desk wait in the page editor's inbox." : "Pulled from the shared planning sheet. Word and photo counts read from each story folder."}</p>
      <table class="tbl"><thead><tr><th>Story</th><th>Author</th><th class="num">Words</th><th class="num">Photos</th><th>Status</th><th class="num">Page</th><th>Fit</th></tr></thead><tbody>${storyRows}</tbody></table></div>`;
  }

  function builder() {
    const issue = issueFor(S.paper); S._paperName = issue.paper.name;
    const L = layout(issue, S);
    S.page = Math.min(S.page, issue.paper.pages);
    const pg = L.pages[S.page - 1];
    const strip = L.pages.map(p => `<button class="strip-pg ${p.n === S.page ? "on" : ""} ${p.colour ? "is-colour" : ""}" data-pg2="${p.n}">${p.n}</button>`).join("");
    const items = pg.items.map(it => {
      if (it.type === "story") {
        const f = it.fit === "fits" ? '<span class="st ok">Fits</span>' : it.fit === "over" ? `<span class="st warn">${it.diff} words over</span>` : `<span class="st warn">${-it.diff} words short</span>`;
        const fix = it.fit === "over" ? `<div class="fixes"><button class="mini" data-act="fix">Shrink photo</button><button class="mini" data-act="fix">Continue on another page</button><button class="mini" data-act="fix">Ask editor to trim</button></div>` : it.fit === "short" ? `<div class="fixes"><button class="mini" data-act="fix">Enlarge photo</button><button class="mini" data-act="fix">Add a brief below</button></div>` : "";
        return `<li><b>${esc(it.story.title)}</b><span class="muted">${it.story.author} · ${it.story.words} words · room for about ${it.cap}</span>${f}${fix}</li>`;
      }
      if (it.type === "ad") return `<li><b>${esc(it.ad.name)}</b><span class="muted">${it.ad.size} · ${it.w} col × ${inch(it.h)}″ · locked in place</span>${it.printsBW ? '<span class="st bad">Colour ad on a B&amp;W page</span>' : '<span class="st ok">Booked size</span>'}</li>`;
      if (it.type === "fixed" || it.type === "mast") return `<li><b>${esc(it.label)}</b><span class="muted">Same place every week</span></li>`;
      return "";
    }).join("");
    return `${header(issue)}
    <div class="card span-12 strip"><span class="muted">Page</span>${strip}<span class="strip-ver">Version <b>${VERSIONS[S.version]}</b> <button class="mini" data-act="version">Try another version</button></span></div>
    <div class="card span-7 canvas-card"><div class="canvas ${pg.colour ? "is-colour" : ""}">${pageSVG(pg, { big: true, paper: issue.paper })}</div>
      <p class="sub center">Page ${pg.n} · ${pg.colour ? "colour" : "black & white"} · 11 × 15 in · text on 5 columns of 2 in, ads on the 10-column rate-card grid. In the live tool you drag stories and photos; ads stay where they were sold.</p></div>
    <div class="card span-5" id="t-onpage"><h2>On this page</h2><p class="sub">The editor's checklist. Nothing here needs InDesign.</p>
      <ul class="onpage">${items}</ul>
      <div class="btns"><button class="mini primary" data-act="approve">Approve page ${pg.n}</button><button class="mini" data-act="pagepdf">Preview PDF</button></div></div>`;
  }


  // ---------- What we learned from the files (real figures from the two editions he sent) ----------
  function learned() {
    const level = l => ({ auto: '<span class="lvl auto">Automatic</span>', draft: '<span class="lvl draft">Draft, then a person checks</span>', people: '<span class="lvl people">Stays with people</span>' }[l]);
    const tasks = [
      ["Start the week's file", "Copy last week's InDesign file, clear it, fix the date, volume and page headers", "auto", "New edition created from a clean template with date, volume and headers filled in"],
      ["Weekly features", "Paste Éphémérides, sudoku, horoscope, crossword and the science page", "auto", "Placed from each week's files in their fixed spots"],
      ["Ad intake", "Open each ad file, check size and colour, chase missing files", "auto", "Each file checked against the rate card when it arrives; missing files trigger a reminder"],
      ["Colour plate", "Decide whether colour bookings justify the 4-page plate", "auto", "Recommendation with the numbers; Denis decides"],
      ["Place ads", "Put ads on pages before any text", "draft", "Placed by rule (bottom-up, colour ads on colour pages); a person can move them"],
      ["Photo prep", "Make a black and white (“- nb”) or CMYK (“- cmyk”) copy of each photo", "auto", "Converted for its page automatically, no copies by hand"],
      ["Place stories", "Flow each .docx around the ads, size headlines and photos", "draft", "Drafted from the planning sheet with measured copy fit; flagged when a story is over or short"],
      ["Working versions a, b, c", "Save several working files to compare layouts", "auto", "Alternative versions with one click"],
      ["Front page and story order", "Choose the lead story and what goes where", "people", "Editor picks; the tool lays it out"],
      ["Trim, crop, captions, proofreading", "Cut text, crop photos, write captions, read the proofs", "people", "Editor does it in the browser, with fit warnings"],
      ["Printer PDF", "Export from InDesign and send to the printer", "auto", "Checked (size, colour, fonts, resolution), then exported and sent"],
    ];
    const autoN = tasks.filter(t => t[2] === "auto").length, draftN = tasks.filter(t => t[2] === "draft").length, peopleN = tasks.filter(t => t[2] === "people").length;
    const rows = tasks.map(t => `<tr><td><b>${t[0]}</b><span class="muted block">${t[1]}</span></td><td>${level(t[2])}</td><td>${t[3]}</td></tr>`).join("");
    return `
    <div class="card span-12 intro"><h2>What we looked at</h2><p class="sub">Everything below comes from what Denis sent: two editions of Le Métropolitain (3 and 10 December 2026) and the 2026 rate card. No guesses about his process except where marked.</p>
      <div class="facts">
        <div><b>2</b><span>editions, 12 pages each</span></div>
        <div><b>24</b><span>story folders (.docx + photos + notes)</span></div>
        <div><b>134</b><span>photos supplied</span></div>
        <div><b>37</b><span>photo copies made by hand (“- nb” / “- cmyk”)</span></div>
        <div><b>14</b><span>ad files</span></div>
        <div><b>4</b><span>papers planned in one Google Sheet</span></div>
      </div></div>

    <div class="card span-6"><h2>The page, measured</h2><p class="sub">From the printer PDFs, to the point.</p>
      <ul class="specs">
        <li><span>Format</span><b>11 × 15 in tabloid, 10.5 × 14 in live area, no bleed</b></li>
        <li><span>Text grid</span><b>5 columns of 2 in</b></li>
        <li><span>Ad grid</span><b>10 columns of 0.92 in × 200 agate lines (1 text column = 2 ad columns)</b></li>
        <li><span>Body text</span><b>Calisto MT 10.5 / 12 pt · about 5.2 words a line · about 440 words a column</b></li>
        <li><span>Headlines</span><b>Bookman Bold 29 pt inside, 64–78 pt on the front</b></li>
        <li><span>Bylines · captions</span><b>Minion Black 10 pt · HP Simplified Bold 8.5 pt</b></li>
        <li><span>Photos</span><b>Always 1, 2, 3 or 5 columns wide</b></li>
        <li><span>Colour plate</span><b>Pages 1, 6, 7 and 12</b></li>
      </ul></div>
    <div class="card span-6"><h2>What the files told us</h2><p class="sub">Things that shape the build.</p>
      <ul class="insights">
        <li><b>Each issue starts from an old file.</b> The 10 Dec file still carries photo links from 2025 editions of L'Action. A clean template per paper fixes this.</li>
        <li><b>Photos are converted by hand.</b> 37 grayscale or CMYK copies over two editions, made one by one.</li>
        <li><b>Colour slips through.</b> An RGB photo on page 7 (3 Dec), RGB house ads on page 5 and colour images on page 11, which is not a colour page. An automatic check catches these before the printer does.</li>
        <li><b>Four pages barely change.</b> Éphémérides and sudoku (p. 2), the staff box (p. 4), the science page (p. 10) and puzzles (p. 11) sit in the same place every week. House ads on pp. 5, 7, 8 and 9 repeat too.</li>
        <li><b>The planner already exists.</b> One Google Sheet tracks every story for all four papers with author, status, words and photos. The tool reads it rather than replacing it.</li>
        <li><b>Fonts need a decision.</b> Calisto, Bookman, Calibri and HP Simplified came with Windows. A web tool needs licensed fonts or close matches.</li>
      </ul></div>

    <div class="card span-12" id="t-auto"><div class="card-head"><div><h2>How much can be automated</h2><p class="sub">Each step the designer does today, and who does it with the new tool.</p></div>
      <div class="auto-sum"><span class="lvl auto">${autoN} automatic</span><span class="lvl draft">${draftN} drafted</span><span class="lvl people">${peopleN} with people</span></div></div>
      <table class="tbl tasks"><thead><tr><th>Step</th><th>With the new tool</th><th>How</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="estimate"><b>Our estimate: about 60–70% of the weekly layout hours go away.</b> The rest becomes review: choosing the lead story, trimming and proofreading. That's an estimate from two editions, to be confirmed once the tool runs on real weeks.</p></div>

    <div class="card span-12"><h2>Still to confirm</h2><p class="sub">Not visible in the PDFs. Needed before the build is final.</p>
      <ul class="todo">
        <li>How the InDesign files are set up: master pages, style names, text threading (needs IDML files or a session with the designer)</li>
        <li>How the designer decides what goes where (a short call while they are still there)</li>
        <li>Page counts and templates for Le Régional, Le Rempart and L'Action</li>
        <li>The printer's PDF settings and deadline</li>
        <li>Fonts: license the current ones or pick close matches</li>
      </ul></div>`;
  }

  function onClick(e, rerender, go) {
    const pp = e.target.closest("[data-pp]"); if (pp && !window.BOReal) { S.paper = pp.dataset.pp; S.page = Math.min(S.page, issueFor(S.paper).paper.pages); rerender(); return true; }
    const pgb = e.target.closest("[data-pg]"); if (pgb) { S.page = +pgb.dataset.pg; window.BOEditor.openPage(S.page); go("builder"); return true; }
    const pg2 = e.target.closest("[data-pg2]"); if (pg2) { S.page = +pg2.dataset.pg2; rerender(); return true; }
    const gt = e.target.closest("[data-goto]"); if (gt) { go(gt.dataset.goto); return true; }
    const act = e.target.closest("[data-act]"); if (!act) return false;
    const a = act.dataset.act;
    if (a === "plate") { S.plate = !S.plate; rerender(); return true; }
    if (a === "version") { S.version = (S.version + 1) % 3; rerender(); return true; }
    if (window.BOReal && ["printpdf", "webpdf"].includes(a)) { window.BOToast("The printer PDF comes in a later step: owner sign-off, then the printer file."); return true; }
    const msg = { printpdf: "In the live tool this checks every page and sends the printer PDF.", webpdf: "In the live tool this publishes the web edition to the site and app.", fix: "In the live tool this reflows the page and re-checks the fit.", approve: "Page approved (demo).", pagepdf: "In the live tool this opens a print-quality preview." }[a];
    if (msg) { window.BOToast(msg); return true; }
    return false;
  }

  return { production, builder, learned, onClick,
    _x: { designOf, realWaiting, issueFor, layout, pageSVG, S, PRINT_PAPERS, SIZES, inch, esc,
      K: { PAGE_W, PAGE_H, LIVE_X, LIVE_Y, LIVE_W, LIVE_H, COLS, LINES, AGATE, TCOLS, TCOL_W, TGUT, LEAD, WPL, HEAD_PT, HEAD_LEAD, FRONT_PT, FRONT_LEAD, HEADER_ROWS }, tx, tw, ay, adX, adW } };
})();
