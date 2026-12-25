/* Bonjour Ontario · Page editor (demo)
   Fine-tuning after the automatic layout: select, move and resize stories on the real grid
   (5 text columns of 2 in, ads on the 10-column rate-card grid, 200 agate lines), live copy fit,
   threaded text frames, an inbox of unplaced stories and ads, undo/redo and page issues.
   Sample data only. */
window.BOEditor = (() => {
  "use strict";
  const P = () => window.BOProd._x;
  let K, tx, tw, ay;
  const FILLER = "Le projet, présenté devant une salle comble, a suscité de nombreuses questions de la part des résidents du quartier. Plusieurs organismes communautaires ont salué l’initiative, rappelant que les services en français demeurent essentiels pour les familles de la région. « C’est une étape importante pour notre communauté », a déclaré la présidente du conseil d’administration, qui souhaite que les partenaires poursuivent leur engagement au cours des prochaines années. Les détails du financement seront annoncés au début de l’année, selon les responsables, qui disent avoir reçu un appui favorable des différents paliers de gouvernement. Les bénévoles, nombreux à s’être mobilisés, ont été remerciés pour leur travail tout au long de l’automne. ";
  const TEXT = FILLER.repeat(12);

  // ---------- Document ----------
  const docs = {};
  let D = null, sel = null, pageN = 3, zoom = 0, guides = true, baseline = false, preview = false, leftTab = "pages";
  let picking = null, openedEmpty = false;
  let part = null, partFor = null; // the part of a story clicked (head, deck, by, photo, cap, text), and that story's frame
  const partOn = () => (part && partFor && partFor === sel ? part : null);
  let stylesOpen = false, stylesBefore = null; // the paper styles panel, and the styles as they were when it opened
  const PAPER_NAMES = { metropolitain: "Le Métropolitain", regional: "Le Régional", rempart: "Le Rempart", laction: "L'Action", bonjour: "Bonjour Ontario" };
  const paperName = id => PAPER_NAMES[id] || id; // "Add an article": null (closed), "loading", or the list
  let undo = [], redo = [];
  let uid = 1;

  const R = () => window.BOReal; // a real issue from the Hub (printlive.js), or null in the prototype
  // View only: an issue already sent to the printer.
  const RO = () => !!(R() && R().readOnly);
  const VIEW_ACTS = new Set(["back", "z+", "z-", "zfit", "guides", "baseline", "preview", "pdf", "pdfall", "pdffilled", "pdfclose", "goad", "nextissue", "inbox"]);
  const roSay = () => window.BOToast(R().released ? "This edition was sent to the printer: its pages are locked. An editor can reopen it on the Publishing page." : "View only: you can look at the pages and export the PDF.");
  function keyOf() { const S = P().S; return `${R() ? "real" : S.paper}|${S.version}|${S.plate}`; }

  /** The saved pages of a real issue, matched to its current articles and ads: anything gone is removed,
      anything new waits in the inbox. Returns null when the page count changed (a fresh draft then). */
  function fromSaved(saved, issue) {
    if (!saved || !Array.isArray(saved.pages) || saved.pages.length !== issue.paper.pages) return null;
    const sids = new Set(issue.stories.map(s => s.id)), aids = new Set(issue.ads.map(a => a.id));
    const pages = saved.pages.map(pg => ({ ...pg, items: pg.items.filter(i => (i.kind !== "frame" || sids.has(i.sid)) && (i.kind !== "ad" || aids.has(i.aid))) }));
    const all = pages.flatMap(p => p.items);
    all.forEach(i => { const n = +String(i.id).slice(1); if (n >= uid) uid = n + 1; });
    const onPage = new Set(all.map(i => i.sid || i.aid));
    const inbox = {
      stories: issue.stories.filter(s => !onPage.has(s.id)).map(s => s.id),
      ads: issue.ads.filter(a => !onPage.has(a.id)).map(a => a.id),
    };
    const params = Object.fromEntries(Object.entries(saved.params || {}).filter(([k]) => sids.has(k)));
    return { key: keyOf(), issue, pages, params, inbox, seq: Math.max(1, ...all.map(i => i.seq || 0)) + 1 };
  }
  function makeDoc(issue = P().issueFor(P().S.paper)) {
    const X = P(), S = X.S, L = X.layout(issue, S);
    const doc = { key: keyOf(), issue, pages: [], params: {}, inbox: { stories: [], ads: [] }, seq: 1 };
    L.pages.forEach(pg => {
      const items = [];
      pg.items.forEach(it => {
        if (it.type === "story") {
          items.push({ id: "f" + uid++, kind: "frame", sid: it.story.id, seq: doc.seq++, t: it.t, w: it.w, y: it.y, h: it.h, fresh: 1 });
          it.extra.forEach(g => items.push({ id: "f" + uid++, kind: "frame", sid: it.story.id, seq: doc.seq++, t: g.t, w: g.w, y: g.y, h: g.h }));
        } else if (it.type === "ad") items.push({ id: "a" + uid++, kind: "ad", aid: it.ad.id, x: it.x, w: it.w, y: it.y, h: it.h });
        else if (it.type !== "gap") items.push({ id: "x" + uid++, kind: it.type, x: it.x, w: it.w, y: it.y, h: it.h, label: it.label });
      });
      // One article alone on an inside page takes the whole page, instead of one part of a template made for several
      const on = items.filter(i => i.kind !== "header"), first = on[0];
      if (R() && pg.n !== 1 && first && on.every(i => i.kind === "frame" && i.sid === first.sid)) {
        items.splice(0, items.length, ...items.filter(i => i.kind === "header"), { ...first, t: 0, w: X.K.TCOLS, y: X.K.HEADER_ROWS, h: X.K.LINES - X.K.HEADER_ROWS, solo: 1 });
      }
      doc.pages.push({ n: pg.n, colour: pg.colour, approved: false, items });
    });
    const placedS = new Set(doc.pages.flatMap(p => p.items.filter(i => i.kind === "frame").map(i => i.sid)));
    doc.inbox.stories = issue.stories.filter(s => !placedS.has(s.id)).map(s => s.id);
    const placedA = new Set(doc.pages.flatMap(p => p.items.filter(i => i.kind === "ad").map(i => i.aid)));
    doc.inbox.ads = issue.ads.filter(a => !placedA.has(a.id)).map(a => a.id);
    return doc;
  }
  function ensureDoc() {
    const r = R();
    if (r && r.saved && !r.savedApplied) {
      r.savedApplied = true;
      const S = P().S; S.version = r.saved.version ?? 0; S.plate = r.saved.plate ?? true;
      const doc = fromSaved(r.saved, P().issueFor(S.paper));
      if (doc) docs[keyOf()] = doc; else setTimeout(() => window.BOToast("The page count changed since the last save: this is a fresh draft."), 300);
    }
    const k = keyOf();
    if (!docs[k]) docs[k] = makeDoc();
    if (D !== docs[k]) { D = docs[k]; undo = []; redo = []; sel = null; }
    pageN = Math.min(pageN, D.pages.length);
    // A real issue opens on the Inbox when it has no stories yet, where the "+ Add an article" button is.
    // Right after "Add an article": show where the article went.
    if (R() && !openedEmpty) {
      openedEmpty = true;
      pageN = 1; // a real edition opens on its front page
      let added = null; try { added = sessionStorage.getItem("ed.added"); sessionStorage.removeItem("ed.added"); } catch { /* private mode */ }
      const st = added && D.issue.stories.find(x => x.id === added);
      const fr = st && framesOf(added)[0];
      if (fr) { pageN = fr.p.n; sel = fr.i.id; setTimeout(() => window.BOToast(`Added “${st.title}”: placed on page ${fr.p.n}. Drag it to move it.`), 300); }
      else if (st) { leftTab = "inbox"; setTimeout(() => window.BOToast(`Added “${st.title}”: it is in the Inbox. Drag it onto a page.`), 300); }
      else if (!D.issue.stories.length) leftTab = "inbox";
      // Pages saved earlier: articles approved since then are not on a page yet. Say so, and show them.
      else if (r.saved && !RO() && D.inbox.stories.length) {
        leftTab = "inbox"; const n = D.inbox.stories.length;
        setTimeout(() => window.BOToast(`${n} article${n > 1 ? "s are" : " is"} not on a page yet: click one in the Inbox to place it.`), 300);
      }
    }
  }
  const story = id => D.issue.stories.find(s => s.id === id);
  const adOf = id => D.issue.ads.find(a => a.id === id);
  /** A full-page ad (10 columns × 200 lines) takes the whole page, running header included, on a page with nothing else. */
  const isFullAd = a => { const s = (P().SIZES[a.size] || [])[0]; return !!s && s[0] >= K.COLS && s[1] >= K.LINES; };
  const emptyForFull = pg => pg.n !== 1 && pg.items.every(i => i.kind === "header");
  let clearing = null; // the "Clear this page and place the ad" window: { aid, n, from }
  /** Puts a full-page ad on a page. Only weekly-feature spaces in the way: offers to clear them. Stories, ads and
      boxes are never removed for it. `from`: the page it is on now, when it moves. */
  function putFull(aid, to, from = null, cleared = false) {
    if (to.n === 1) return window.BOToast("A full-page ad can't go on the front page. Choose another page.");
    if (!emptyForFull(to) && !cleared) {
      if (!to.items.every(i => i.kind === "header" || i.kind === "fixed")) return window.BOToast(`Page ${to.n} has an article, an ad or a box on it. A full-page ad needs a page to itself: choose another page, or take those off first.`);
      clearing = { aid, n: to.n, from: from && from.n };
      return rerender();
    }
    commit();
    let it = { id: "a" + uid++, kind: "ad", aid };
    if (from) { it = from.items.find(i => i.kind === "ad" && i.aid === aid) || it; from.items = from.items.filter(i => i !== it); headerBack(from); }
    Object.assign(it, { x: 0, y: 0, w: K.COLS, h: K.LINES }); to.items = [it];
    D.inbox.ads = D.inbox.ads.filter(x => x !== aid); sel = it.id; target = null; pageN = to.n;
    window.BOToast(cleared ? `Page ${to.n} cleared and ${adOf(aid).name} placed. Undo with ⌘Z.` : `${adOf(aid).name} placed on the whole page.`);
    rerender();
  }
  function clearWindow() {
    const names = D.pages[clearing.n - 1].items.filter(i => i.kind === "fixed").map(i => i.label || "Weekly feature");
    return `<div class="ex-back"><div class="ex" role="dialog" aria-modal="true" aria-label="Place a full-page ad"><h3>Place ${esc(adOf(clearing.aid).name)} on page ${clearing.n}?</h3>
      <p>It is a full-page ad, so it needs the whole page. ${names.length === 1 ? "This space" : "These spaces"} for weekly features will be removed from page ${clearing.n}: <b>${esc(names.join(", "))}</b>.</p>
      <div class="ex-act"><button class="mini" data-a="clearno">Cancel</button><button class="mini primary" data-a="clearok">Clear this page and place the ad</button></div></div></div>`;
  }
  /** A page left empty by a full-page ad gets its running header back. */
  const headerBack = pg => { if (pg.n !== 1 && !pg.items.some(x => x.kind === "header") && !pg.items.some(x => x.kind === "ad" && x.h >= K.LINES)) pg.items.unshift({ id: "x" + uid++, kind: "header", x: 0, y: 0, w: K.COLS, h: K.HEADER_ROWS, label: "Page header" }); };
  /** Page 1 is the front page and the last page the back page: named so in the page list and the checks. */
  const pageName = n => n === 1 ? "the front page" : n === D.pages.length ? "the back page" : `page ${n}`;
  const soldPage = a => ({ front: 1, p3: 3, back: D.pages.length }[a.position] || null);
  const page = () => D.pages[pageN - 1];
  const itemById = id => { for (const p of D.pages) { const i = p.items.find(x => x.id === id); if (i) return [p, i]; } return [null, null]; };
  const framesOf = sid => D.pages.flatMap(p => p.items.filter(i => i.kind === "frame" && i.sid === sid).map(i => ({ p, i }))).sort((a, b) => a.i.seq - b.i.seq);
  const snapshot = () => JSON.stringify({ pages: D.pages, params: D.params, inbox: D.inbox });
  function commit() { if (R()) R().dirty = true; undo.push(snapshot()); if (undo.length > 80) undo.shift(); redo = []; }
  /** An undo step for a change already made (a drag, words typed on the page), from the snapshot taken before it. */
  function pushUndo(before) { if (R()) R().dirty = true; undo.push(before); if (undo.length > 80) undo.shift(); redo = []; }
  function restore(json) { const o = JSON.parse(json); D.pages = o.pages; D.params = o.params; D.inbox = o.inbox; }

  // Geometry in ad columns (x, w) and agate rows (y, h). Frames use text columns: x = 2t, w = 2w.
  const onText = i => i.kind === "frame" || i.kind === "box"; // on the 5 text columns (t, w); the rest on the 10 ad columns (x, w)
  /** Columns inside a frame or box (like InDesign's text frame columns): their number and width. */
  const innerOf = fi => { const n = Math.max(1, Math.min(8, fi.cols || fi.w)); return { n, cw: (tw(fi.w) - (n - 1) * K.TGUT) / n }; };
  // ---------- Page grid (like InDesign's margins and columns): each page may have its own ----------
  // Text columns, gutter and side margins per page (pg.grid); ads keep the paper's rate-card grid, so their size never changes.
  const GRID0 = { cols: 5, gut: 9.5, ml: 18, mr: 18 };
  const gridOf = pg => ({ ...GRID0, ...((pg && pg.grid) || {}) });
  let gridPg = null;
  /** Makes K, tx and tw describe this page's grid. */
  function useGrid(pg) {
    const B = P().K, g = gridOf(pg), LX = g.ml, LW = B.PAGE_W - g.ml - g.mr, CW = (LW - (g.cols - 1) * g.gut) / g.cols;
    K = { ...B, LIVE_X: LX, LIVE_W: LW, TCOLS: g.cols, TCOL_W: CW, TGUT: g.gut };
    tx = t => LX + t * (CW + g.gut); tw = n => n * CW + (n - 1) * g.gut;
    gridPg = pg;
  }
  const inGrid = (pg, fn) => { const prev = gridPg; useGrid(pg); try { return fn(); } finally { useGrid(prev); } };
  /** Where a box sits on the rate card's 10 ad columns (for overlaps with ads), from its place on the page's own grid. */
  const box = i => {
    if (!onText(i)) return { x: i.x, w: i.w, y: i.y, h: i.h };
    const B = P().K, pitch = (B.LIVE_W + B.TGUT) / B.COLS, x0 = tx(i.t), x1 = x0 + tw(i.w);
    const a = Math.max(0, Math.floor((x0 - B.LIVE_X) / pitch + 0.02)), b = Math.min(B.COLS, Math.ceil((x1 + B.TGUT - B.LIVE_X) / pitch - 0.02));
    return { x: a, w: Math.max(1, b - a), y: i.y, h: i.h };
  };
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  function fits(pg, cand, exceptId) {
    return inGrid(pg, () => {
      if (onText(cand) && (cand.t < 0 || cand.w < 1 || cand.t + cand.w > K.TCOLS)) return false;
      const b = box(cand);
      if (b.x < 0 || b.y < 0 || b.x + b.w > K.COLS || b.y + b.h > K.LINES || b.w <= 0 || b.h < 12) return false;
      return !pg.items.some(o => o.id !== exceptId && overlaps(b, box(o)));
    });
  }

  // ---------- Paper styles (like InDesign paragraph styles; saved per paper, see printlive.js) ----------
  // Single quotes only: these go inside style="…" attributes.
  const FONT_CSS = {
    serif: "'Source Serif 4', Georgia, serif", caslon: "'Libre Caslon Display', Georgia, serif",
    bookman: "'Bookman Old Style', 'URW Bookman', 'Source Serif 4', Georgia, serif", georgia: "Georgia, serif", sans: "Archivo, Arial, sans-serif",
  };
  const DEF_STYLES = {
    body: { font: "serif", size: 10.5, lead: 12, bold: false, italic: false },
    head: { font: "bookman", size: 29.24, lead: 29, bold: true, italic: false, front: 70 },
    deck: { font: "serif", size: 13, lead: 15, bold: false, italic: true },
    byline: { font: "serif", size: 10, lead: 12, bold: true, italic: false },
    caption: { font: "sans", size: 8.5, lead: 10, bold: true, italic: false },
  };
  const styles = () => (R() && R().styles) || DEF_STYLES;
  const cssOf = (st, size = st.size, lead = st.lead) => `font-family:${FONT_CSS[st.font] || FONT_CSS.serif};font-size:${size}px;line-height:${lead}px;font-weight:${st.bold ? 700 : 400};font-style:${st.italic ? "italic" : "normal"};`;
  const isReal = st => !!(R() && st && st.text != null && window.BOType);

  /** A real story set with the paper's styles: measured headline, standfirst, byline, photo and caption, and body text
      flowed through its frames by BOType (whole lines only; what does not fit is overset). */
  function fitReal(sid, st, fr, pr) {
    const SS0 = styles(), o = pr.sty || {};
    const SS = Object.fromEntries(Object.keys(SS0).map(k => [k, { ...SS0[k], ...(o[k] || {}) }]));
    return inGrid(fr[0].p, () => fitRealIn(sid, st, fr, pr, SS));
  }
  /** Parts of a story's first frame (headline, standfirst, byline, photo, caption) each have a box; one moved by hand
      keeps its place (pr.pos). The body text runs in whole lines through what is left of each column, top to bottom,
      then through the other frames: text wraps around the parts, as in InDesign. */
  function fitRealIn(sid, st, fr, pr, SS) {
    const head = fr[0].i, front = fr[0].p.n === 1, cols = head.w, W = tw(cols), pos = pr.pos || {};
    const T = window.BOType;
    // Page 1's big headline size is for its main story (4 columns or more); narrower stories get smaller headlines
    const big = front && cols >= 4;
    const size = pr.head || (big ? SS.head.front : Math.round(SS.head.size * (cols >= 3 ? 1 : cols === 2 ? 0.82 : 0.62) * 10) / 10), lead = Math.round(size * (big ? 0.92 : 0.99) * 100) / 100;
    const title = T.fr((pr.headText || "").trim() || st.title);
    const headCss = cssOf(SS.head, size, lead) + "letter-spacing:-.01em;";
    const wOf = (k, d) => (pos[k] && pos[k].w ? Math.min(W, pos[k].w) : d);
    const headW = wOf("head", W), hl = T.linesOf(title, headW, headCss, lead), headH = hl * lead + 6;
    const deck = pr.deck === false ? "" : T.fr((pr.deckText || "").trim() || (st.deck || "").trim());
    const deckCss = cssOf(SS.deck), deckW = wOf("deck", W);
    const deckH = deck ? T.linesOf(deck, deckW, deckCss, SS.deck.lead) * SS.deck.lead + 6 : 0;
    const byOn = pr.byline !== false, byText = (pr.byText || "").trim() || st.author, byW = wOf("by", Math.min(W, T.textWidth(byText, cssOf(SS.byline)) + 4)), byH = byOn ? SS.byline.lead + 6 : 0;
    const blockH = headH + deckH + byH + 4;
    const media = st.media && st.media.length ? st.media[Math.min(pr.photo || 0, st.media.length - 1)] : null;
    const defPc = st.photos ? (front ? cols : cols <= 2 ? cols : Math.min(cols, st.photos > 1 ? 3 : 2)) : 0;
    const pc = pr.noPhoto ? 0 : Math.min(cols, pr.pc || defPc);
    const pw = pc ? wOf("photo", tw(pc)) : 0;
    const capOn = pr.cap !== false;
    const capText = T.fr((pr.capText || "").trim()) || (media ? `${media.caption || st.title}${media.credit ? ` (Photo : ${media.credit})` : ""}` : `Légende de la photo. (Photo : ${st.author})`);
    const capCss = cssOf(SS.caption), capW = pc ? wOf("cap", pw) : 0;
    const caption = pc ? (capOn ? T.linesOf(capText, capW, capCss, SS.caption.lead) * SS.caption.lead + 8 : 6) : 0;
    const Hpt = head.h * K.AGATE - 6;
    const minH = pc ? Math.round(pw * 0.3) : 0, maxH = pc ? Math.max(minH, Math.round(Math.min(pw * 1.3, Hpt - blockH - caption - 24))) : 0;
    const wpl = K.WPL * (12 / SS.body.lead) * (10.5 / SS.body.size);
    const text = pr.bodyText != null ? pr.bodyText : st.text;
    const words = T.words(text).reduce((n, p) => n + p.length, 0);
    let photoH = 0;
    // The picture's own shape at this width (never taller, so its sides are not cut off), and at most 60% of the frame
    const auto = pr.ph == null && !(pos.photo && pos.photo.h), shapeH = pc ? Math.min(Math.round(pw * ((media && media.r) || 0.667)), Math.round(Hpt * 0.6)) : 0;
    if (pc && auto) photoH = Math.max(Math.min(minH, shapeH), Math.min(maxH, shapeH));
    else if (pc) photoH = pos.photo && pos.photo.h ? Math.max(30, Math.min(Hpt, pos.photo.h)) : Math.max(minH, Math.min(maxH, pr.ph));
    const phAbove = pr.phPos ? pr.phPos === "above" : front;
    // Everything that depends on the photo's height: the parts' places, then the text around them
    const setWith = photoH => {
    // Automatic places, then any part moved by hand
    let headY = 0, photoY = 0;
    if (pc && phAbove) { photoY = 0; headY = photoH + caption; } else { headY = 0; photoY = blockH; }
    const at = (k, d) => (pos[k] ? { ...d, x: Math.max(0, Math.min(W - d.w, pos[k].x || 0)), y: Math.max(0, Math.min(Hpt - 10, pos[k].y || 0)) } : d);
    const rects = {};
    rects.head = at("head", { x: 0, y: headY, w: headW, h: headH });
    if (deck) rects.deck = at("deck", { x: 0, y: headY + headH, w: deckW, h: deckH });
    if (byOn) rects.by = at("by", { x: 0, y: headY + headH + deckH, w: byW, h: byH });
    if (pc) {
      rects.photo = at("photo", { x: 0, y: photoY, w: pw, h: photoH });
      if (capOn) rects.cap = at("cap", { x: rects.photo.x, y: rects.photo.y + photoH + 4, w: capW, h: caption - 4 });
      else rects.photo.h2 = 6;
    }
    // Body text: each column of the first frame, minus the parts over it (with a little air), top to bottom
    const in0 = innerOf(head), segs = [[]], list = [];
    const L = SS.body.lead;
    for (let c = 0; c < in0.n; c++) {
      const cx0 = c * (in0.cw + K.TGUT), cx1 = cx0 + in0.cw;
      let free = [[0, Hpt]];
      Object.values(rects).forEach(r => {
        if (r.x >= cx1 - 1 || r.x + r.w <= cx0 + 1) return;
        const y0 = r.y > 0 ? r.y - 4 : 0, y1 = r.y + r.h + (r.h2 || 0) + 4;
        free = free.flatMap(([a, b]) => (y1 <= a || y0 >= b ? [[a, b]] : [[a, Math.max(a, y0)], [Math.min(b, y1), b]].filter(([p, q]) => q - p >= L)));
      });
      free.forEach(([a, b]) => { segs[0].push({ x: cx0, top: a, w: in0.cw, h: b - a, n: list.length }); list.push({ w: in0.cw, h: b - a }); });
    }
    fr.slice(1).forEach(({ i: fi, p }) => inGrid(p, () => {
      const q = innerOf(fi), H = fi.h * K.AGATE - 6, out = [];
      for (let c = 0; c < q.n; c++) { out.push({ x: c * (q.cw + K.TGUT), top: 0, w: q.cw, h: H, n: list.length }); list.push({ w: q.cw, h: H }); }
      segs.push(out);
    }));
    return { rects, segs, in0, flow: T.flow(sid, text, list, { css: cssOf(SS.body), lead: L }) };
    };
    let set = setWith(photoH);
    // Automatic size: a smaller photo rather than words that don't fit (the largest one that leaves them room)
    const low = Math.min(minH, shapeH);
    if (pc && auto && set.flow.left > 0 && photoH > low) {
      const small = setWith(low);
      if (small.flow.left > 0) { photoH = low; set = small; }
      else {
        let lo = low, hi = photoH; set = small;
        while (hi - lo > 3) { const mid = (lo + hi) >> 1, s2 = setWith(mid); if (s2.flow.left > 0) hi = mid; else { lo = mid; set = s2; } }
        photoH = lo;
      }
    }
    const { rects, segs, in0, flow } = set;
    const fit = flow.left > 0 ? "over" : flow.empty > 3 ? "short" : "fits";
    const diff = flow.left > 0 ? flow.left : fit === "short" ? -Math.round(flow.empty * wpl) : 0;
    // Column edges, for snapping parts as they are dragged
    const snapX = [0, W]; for (let c = 0; c < in0.n; c++) { const x = c * (in0.cw + K.TGUT); snapX.push(x, x + in0.cw); }
    return { real: true, st, fr, front, size, lead, hl, headH: blockH, pc, pw, photoH, caption, cap: flow.placed, words, diff, fit, minH, maxH, auto,
      title, headCss, deck, deckCss, byOn, byText, capOn, capText, capCss, media, phAbove, rects, segs, snapX, W, Hpt, moved: Object.keys(pos).length > 0, flow, align: pr.align || "left", SS };
  }

  // ---------- Copy fit with editor overrides ----------
  function fitStory(sid) {
    const st0 = story(sid), fr0 = framesOf(sid);
    if (fr0.length && isReal(st0)) return fitReal(sid, st0, fr0, D.params[sid] || {});
    return fitSample(sid);
  }
  function fitSample(sid) {
    const st = story(sid), fr = framesOf(sid);
    if (!fr.length) return null;
    const pr = D.params[sid] || {};
    const head = fr[0].i, front = fr[0].p.n === 1;
    const size = pr.head || (front ? K.FRONT_PT : K.HEAD_PT), lead = size * (front ? 0.92 : 0.99);
    const cols = head.w, wpt = tw(cols);
    const hl = Math.min(4, Math.max(1, Math.ceil(st.title.length * size * 0.53 / wpt)));
    const headH = hl * lead + 12, byline = 18;
    const defPc = st.photos ? (front ? cols : cols <= 2 ? cols : Math.min(cols, st.photos > 1 ? 3 : 2)) : 0;
    const pc = pr.noPhoto ? 0 : Math.min(cols, pr.pc || defPc);
    const pw = pc ? tw(pc) : 0, caption = pc ? 26 : 0;
    const Hpt = head.h * K.AGATE;
    const minH = pc ? pw * 0.4 : 0, maxH = pc ? Math.max(minH, Math.min(pw * 1.2, Hpt - headH - byline - 60)) : 0;
    const extra = fr.slice(1).reduce((s, f) => s + f.i.w * f.i.h * K.AGATE, 0);
    const base = cols * Hpt + extra - cols * headH - byline;
    const textNeed = st.words / K.WPL * K.LEAD;
    let photoH = 0;
    if (pc) photoH = pr.ph != null ? Math.max(minH, Math.min(maxH, pr.ph)) : Math.max(minH, Math.min(maxH, (base - textNeed) / pc - caption));
    const cap = Math.max(0, Math.round((base - pc * (photoH + caption)) / K.LEAD * K.WPL));
    const diff = st.words - cap;
    const fit = Math.abs(diff) <= Math.max(30, cap * 0.06) ? "fits" : diff > 0 ? "over" : "short";
    return { st, fr, front, size, lead, hl, headH, pc, pw, photoH, caption, cap, diff, fit, minH, maxH, auto: pr.ph == null };
  }

  // ---------- Issues ----------
  function freeAreas(pg) {
    return inGrid(pg, () => {
      const g = Array.from({ length: K.COLS }, () => new Uint8Array(K.LINES));
      pg.items.forEach(i => { const b = box(i); for (let c = b.x; c < b.x + b.w; c++) g[c].fill(1, Math.max(0, b.y), b.y + b.h); });
      const out = [];
      for (let t = 0; t < K.TCOLS; t++) {
        const b = box({ kind: "box", t, w: 1 }), busy = r => { for (let c = b.x; c < b.x + b.w; c++) if (g[c][r]) return true; return false; };
        let r = 0;
        while (r < K.LINES) {
          while (r < K.LINES && busy(r)) r++;
          let e = r; while (e < K.LINES && !busy(e)) e++;
          if (e - r >= 20) out.push({ t, y: r, h: e - r });
          r = e;
        }
      }
      return out;
    });
  }
  // ---------- Empty spaces: click one, then choose what goes in it ----------
  let target = null, spaces = []; // the space clicked, and the ones drawn on the page
  /** The template's boxes still empty on this page: each a list of frames (one story may run through several). */
  const openSlots = pg => (pg.slots || []).map(fr => fr.filter(f => fits(pg, { kind: "frame", ...f }))).filter(fr => fr.length);
  /** What can be filled on this page: the template's empty boxes, then the other empty areas (columns side by side joined). */
  function spacesOf(pg) {
    const slots = openSlots(pg), out = slots.map(frames => ({ n: pg.n, slot: true, frames }));
    const rest = freeAreas({ ...pg, items: [...pg.items, ...slots.flat().map(f => ({ kind: "box", ...f }))] }).sort((a, b) => a.y - b.y || a.h - b.h || a.t - b.t);
    let last = null;
    rest.forEach(a => {
      if (last && last.y === a.y && last.h === a.h && last.t + last.w === a.t) last.w++;
      else { last = { t: a.t, w: 1, y: a.y, h: a.h }; out.push({ n: pg.n, slot: false, frames: [last] }); }
    });
    return out;
  }
  const sameSpace = (a, b) => !!a && !!b && a.n === b.n && JSON.stringify(a.frames) === JSON.stringify(b.frames);
  /** The space to fill now, if it is on this page and still empty. */
  const spaceNow = () => (!sel && target && target.n === pageN && target.frames.every(f => fits(page(), { kind: "frame", ...f })) ? target : null);
  /** The largest empty area of a page, as wide as it goes: where things land when no space was clicked. */
  function anySpace(pg, minRows) {
    const area = firstFree(pg, minRows); if (!area) return null;
    let w = 1; while (area.t + w < K.TCOLS && fits(pg, { kind: "frame", t: area.t, w: w + 1, y: area.y, h: area.h })) w++;
    return { n: pg.n, slot: false, frames: [{ t: area.t, w, y: area.y, h: area.h }] };
  }
  /** Puts a waiting article in a space (default: the one clicked, else the largest empty one). */
  function placeArticle(id, sp) {
    const pg = page(); sp = sp || spaceNow() || anySpace(pg, 20);
    if (!sp) return window.BOToast("No empty space on this page: click a story and make it narrower or shorter first.");
    commit();
    const its = sp.frames.map(f => ({ id: "f" + uid++, kind: "frame", sid: id, seq: D.seq++, t: f.t, w: f.w, y: f.y, h: f.h, fresh: 1 }));
    pg.items.push(...its); D.inbox.stories = D.inbox.stories.filter(x => x !== id); sel = its[0].id; part = null; target = null;
    window.BOToast(`“${story(id).title}” placed. Drag it or pull its edges to adjust.`);
  }
  /** Puts a waiting ad on the page at its booked size: in the space clicked if it fits there, else where there is room. */
  function placeAd(id) {
    const pg = page(), ad = adOf(id), shapes = P().SIZES[ad.size] || [], sp = spaceNow();
    if (isFullAd(ad)) return putFull(id, pg);
    const put = cand => { commit(); const it = { id: "a" + uid++, aid: id, ...cand }; pg.items.push(it); D.inbox.ads = D.inbox.ads.filter(x => x !== id); sel = it.id; target = null; };
    if (sp) for (const f of sp.frames) {
      const b = inGrid(pg, () => box({ kind: "box", ...f }));
      for (const [w, h] of shapes) for (let y = b.y; y + h <= b.y + b.h; y++) for (let x = b.x + (b.x % 2); x + w <= b.x + b.w; x += 2) {
        const cand = { kind: "ad", x, w, y, h };
        if (fits(pg, cand)) { put(cand); return window.BOToast(`${ad.name} placed. Drag it to move it.`); }
      }
    }
    // Ads sit low on the page: try from the bottom up, left to right
    for (const [w, h] of shapes) for (let y = K.LINES - h; y >= (pg.n === 1 ? 0 : K.HEADER_ROWS); y--) for (let x = 0; x + w <= K.COLS; x += 2) {
      const cand = { kind: "ad", x, w, y, h };
      if (fits(pg, cand)) { put(cand); return window.BOToast(sp ? `${ad.name} (${ad.size}) is bigger than that space: placed where it fits.` : `${ad.name} placed. Drag it to move it.`); }
    }
    window.BOToast(`Not enough room for ${ad.name} (${ad.size}) on this page: make a story shorter first.`);
  }
  /** The panel for the space clicked: everything that can go in it, one click each. */
  function spacePanel(sp) {
    const pick = (a, id, name, sub) => `<button class="ib pick" data-a="${a}" data-id="${esc(id)}"><b>${esc(name)}</b><span>${esc(sub)}</span></button>`;
    return `<div class="in-h"><p class="in-k">Page ${pageN} · empty space</p><h3>Fill this space</h3><p class="in-s">Choose what goes here. One click places it.</p></div>
      <div class="in-sec"><p class="in-t">New</p><div class="addrow"><button class="mini" data-a="addbox=text">Write text here</button><button class="mini" data-a="addbox=photo">Add a photo</button></div></div>
      <div class="in-sec sp-list"><p class="in-t">Articles waiting</p>${D.inbox.stories.map(id => { const s = story(id); return pick("placestory", id, s.title, `${s.author} · ${s.words} words${s.status !== "Ready" ? " · still being edited" : ""}`); }).join("") || '<p class="in-s">None waiting.</p>'}${R() ? '<button class="mini" data-a="addart">+ Another approved article</button>' : ""}</div>
      <div class="in-sec sp-list"><p class="in-t">Ads waiting</p>${D.inbox.ads.filter(id => adOf(id).file !== "missing").map(id => pick("placewaitingad", id, adOf(id).name, `${adOf(id).size} · ${adOf(id).colour ? "colour" : "B&W"}`)).join("") || '<p class="in-s">None waiting.</p>'}</div>
      ${sp.slot ? '<div class="in-act"><button class="mini" data-a="clearslots" title="The space stays, without the template\'s boxes">Remove the template\'s empty boxes</button></div>' : ""}`;
  }
  function pageIssues(pg) {
    const iss = [];
    const sids = [...new Set(pg.items.filter(i => i.kind === "frame").map(i => i.sid))];
    sids.forEach(sid => {
      const f = fitStory(sid); if (!f || f.fr[f.fr.length - 1].p !== pg) return;
      if (f.fit === "over") iss.push({ sev: "bad", id: f.fr[f.fr.length - 1].i.id, text: `“${f.st.title}” is ${f.diff} words over`, over: sid, room: nextPages(f).some(p => firstFree(p)) });
      if (f.fit === "short") iss.push({ sev: "warn", id: f.fr[0].i.id, text: `“${f.st.title}” is ${-f.diff} words short` });
    });
    pg.items.filter(i => i.kind === "ad").forEach(i => { const a = adOf(i.aid); if (a.colour && !pg.colour) iss.push({ sev: "bad", id: i.id, text: `${a.name}: colour ad on a black & white page` }); });
    // An ad sold on a premium page: flagged where it sits if that is the wrong page, and on its page while it is elsewhere
    D.issue.ads.forEach(a => {
      const want = soldPage(a); if (!want) return;
      const at = D.pages.find(p => p.items.some(i => i.kind === "ad" && i.aid === a.id));
      const it = at && at.items.find(i => i.kind === "ad" && i.aid === a.id);
      if (at === pg && pg.n !== want) iss.push({ sev: "bad", id: it.id, text: `${a.name}: sold for ${pageName(want)}, placed here` });
      if (pg.n === want && at !== pg) iss.push({ sev: "bad", id: null, text: `${a.name} was sold for this page: ${at ? `it is on page ${at.n}` : "place it here"}` });
    });
    const fa = freeAreas(pg), pct = emptyPct(pg, fa);
    if (pct >= EMPTY_MAX) iss.push({ sev: "bad", id: null, text: `The page is ${pct}% empty: fill it before approving` });
    else if (fa.length) iss.push({ sev: "warn", id: null, text: `${fa.length} empty area${fa.length > 1 ? "s" : ""} on the page` });
    sids.forEach(sid => { const st = story(sid); if (st && st.text && repeatedText(st.text)) iss.push({ sev: "warn", id: pg.items.find(i => i.kind === "frame" && i.sid === sid).id, text: `“${st.title}” has text that appears more than once` }); });
    return iss;
  }
  /** Share of the page's text area left empty, in %. A page more empty than this cannot be approved. */
  const EMPTY_MAX = 25;
  const emptyPct = (pg, fa) => inGrid(pg, () => Math.round(100 * (fa || freeAreas(pg)).reduce((n, a) => n + a.h, 0) / (K.TCOLS * K.LINES)));
  /** A paragraph (40+ characters) twice, or a sentence (30+) three times: pasted twice by mistake (as in the newsroom). */
  function repeatedText(t) {
    const norm = x => x.toLowerCase().replace(/\s+/g, " ").trim(), seen = new Map();
    for (const p of String(t).split(/\n+/).map(norm).filter(x => x.length >= 40)) { const k = (seen.get("p" + p) || 0) + 1; seen.set("p" + p, k); if (k === 2) return true; }
    for (const x of String(t).split(/(?<=[.!?…])\s+/).map(norm).filter(x => x.length >= 30)) { const k = (seen.get("s" + x) || 0) + 1; seen.set("s" + x, k); if (k === 3) return true; }
    return false;
  }
  /** What stops a page from being approved: its errors (words cut off, colour ad on black & white, mostly empty). */
  const blockers = pg => pageIssues(pg).filter(x => x.sev === "bad");
  let lastIssue = "";
  const allIssues = () => D.pages.reduce((s, p) => s + pageIssues(p).length, 0) + D.inbox.stories.length;

  // ---------- Rendering ----------
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  // A picture inside its frame: where it sits (top, centre, bottom, or "x% y%" when moved by hand) and how far it is
  // zoomed in (pz, 1 to 4)
  let pan = null; // the item whose picture is being moved inside its frame (double-click the photo)
  const cropOf = c => ({ top: "50% 0%", center: "50% 50%", bottom: "50% 100%" })[c || "center"] || c;
  const imgPos = (crop, z) => `object-position:${cropOf(crop)};${z > 1 ? `transform:scale(${z});transform-origin:${cropOf(crop)};` : ""}`;
  /** Characters of a real story already set before column c of frame idx. */
  function textOff(f, idx, c, colTop) {
    let n = 0;
    f.fr.slice(0, idx).forEach(({ i }) => { n += i.w * Math.floor((i.h * K.AGATE) / K.LEAD) * 31; });
    for (let k = 0; k < c; k++) n += Math.floor(Math.max(0, f.fr[idx].i.h * K.AGATE - 6 - colTop[k]) / K.LEAD) * 31;
    return n;
  }
  /** A real story's frame: headline, standfirst, byline, photo with caption, and its share of the flowed text. */
  function frameReal(pg, i, f) {
    const left = tx(i.t), top = K.LIVE_Y + i.y * K.AGATE, W = tw(i.w), H = i.h * K.AGATE - 6;
    const idx = f.fr.findIndex(x => x.i === i), isHead = idx === 0, isLast = idx === f.fr.length - 1;
    const pr = D.params[i.sid] || {};
    let inner = "";
    const on = k => sel === i.id && partOn() === k;
    const ps = k => (on(k) ? " psel" : ""); // the selected part is outlined
    // Handles on the selected part: the photo's sides and corners size it; a text part's sides change its width and its
    // corners scale its type (as Shift-dragging a corner in InDesign)
    const ph = k => (on(k) && !preview ? (k === "photo" ? ["e", "w", "s", "se", "sw"] : ["e", "w", "se", "sw", "ne", "nw"]).map(h => `<i class="pd ${h}${k !== "photo" && h.length === 2 ? " ty" : ""}" data-ph="${h}" title="${k === "photo" ? "Drag to size the photo" : h.length === 2 ? "Drag to make the type bigger or smaller" : "Drag to change the width"}"></i>`).join("") : "");
    const R_ = f.rects, box_ = r => `left:${r.x}px;top:${r.y}px;width:${r.w}px;`;
    if (isHead) {
      if (R_.photo) {
        const m = f.media, fitMode = pr.fitMode === "fit" ? "contain" : "cover", crop = pr.crop || "center";
        const img = m ? `<img src="/api/newsroom/media/${encodeURIComponent(m.file)}" alt="" style="object-fit:${fitMode};${fitMode === "cover" ? imgPos(crop, pr.pz) : "object-position:center;"}filter:${pg.colour ? "none" : "grayscale(1)"}">` : "";
        inner += `<div class="ph${pg.colour ? " c" : ""}${m ? " real" : ""}${fitMode === "contain" ? " whole" : ""}${pan === i.id ? " pan" : ""}${ps("photo")}" data-part="photo" style="${box_(R_.photo)}height:${R_.photo.h}px">${img}<span>${pg.colour ? "CMYK" : "grayscale"}</span>${ph("photo")}</div>`;
        if (R_.cap) inner += `<div class="cap${ps("cap")}" data-part="cap" style="${box_(R_.cap)}${f.capCss}">${esc(f.capText)}${ph("cap")}</div>`;
      }
      inner += `<div class="hl${ps("head")}" data-part="head" style="${box_(R_.head)}${f.headCss}text-align:${f.align}">${esc(f.title)}${ph("head")}</div>`;
      if (R_.deck) inner += `<div class="deck${ps("deck")}" data-part="deck" style="${box_(R_.deck)}${f.deckCss}text-align:${f.align}">${esc(f.deck)}${ph("deck")}</div>`;
      if (R_.by) inner += `<div class="by${ps("by")}" data-part="by" style="${box_(R_.by)}${cssOf(f.SS.byline)}text-align:${f.align}">${esc(f.byText)}${ph("by")}</div>`;
    }
    (f.segs[idx] || []).forEach(sg => {
      const col = f.flow.cols[sg.n] || { html: "" };
      inner += `<div class="col set${ps("text")}" data-part="text" lang="fr" style="left:${sg.x}px;top:${sg.top}px;width:${sg.w}px;height:${Math.max(0, sg.h)}px;${cssOf(f.SS.body)}--lead:${f.SS.body.lead}px;">${col.html}</div>`;
    });
    const tag = f.fr.length > 1 ? `<span class="thread">${idx + 1}/${f.fr.length}</span>` : "";
    const port = isLast && f.fit === "over" ? `<span class="overset" title="${f.diff} words don't fit: enlarge the frame, shrink the photo or continue on another page">+${f.diff}</span>` : isLast && f.fit === "short" ? `<span class="underset" title="About ${-f.diff} words of space left">−${-f.diff}</span>` : "";
    return `<div class="it frame ${f.fit}${sel === i.id ? " sel" : ""}${sel && itemById(sel)[1]?.sid === i.sid && sel !== i.id ? " sib" : ""}" data-id="${i.id}" style="left:${left}px;top:${top}px;width:${W}px;height:${H}px"><div class="clip">${inner}</div>${tag}${port}${handles(i)}</div>`;
  }
  function frameHTML(pg, i, f) {
    if (f.real) return frameReal(pg, i, f);
    const left = tx(i.t), top = K.LIVE_Y + i.y * K.AGATE, W = tw(i.w), H = i.h * K.AGATE - 6;
    const idx = f.fr.findIndex(x => x.i === i), isHead = idx === 0, isLast = idx === f.fr.length - 1;
    let inner = "", colTop = Array(i.w).fill(0);
    if (isHead) {
      let y = 0;
      const photo = () => {
        if (!f.pc) return;
        // A real issue: the article's first photo, in grey on a black-and-white page, with its caption and credit.
        const m = R() && f.st.media && f.st.media[0];
        const img = m ? `<img src="/api/newsroom/media/${encodeURIComponent(m.file)}" alt="" loading="lazy" style="filter:${pg.colour ? "none" : "grayscale(1)"}">` : "";
        const cap = m ? `${esc(m.caption || f.st.title)}${m.credit ? ` (Photo : ${esc(m.credit)})` : ""}` : `Légende de la photo. (Photo : ${esc(f.st.author)})`;
        inner += `<div class="ph${pg.colour ? " c" : ""}${m ? " real" : ""}" style="left:0;top:${y}px;width:${f.pw}px;height:${f.photoH}px">${img}<span>${f.pc} col · ${pg.colour ? "CMYK" : "grayscale"}</span></div>
          <div class="cap" style="left:0;top:${y + f.photoH + 4}px;width:${f.pw}px">${cap}</div>`;
        for (let c = 0; c < f.pc; c++) colTop[c] = y + f.photoH + f.caption;
      };
      const headline = () => {
        inner += `<div class="hl${f.front ? " front" : ""}" style="top:${y}px;width:${W}px;font-size:${f.size}px;line-height:${f.lead}px">${esc(f.st.title)}</div>`;
        y += f.headH; for (let c = 0; c < i.w; c++) colTop[c] = Math.max(colTop[c], y);
        inner += `<div class="by" style="top:${y - 6}px">${esc(f.st.author)}</div>`; colTop[0] = Math.max(colTop[0], y + 12); y += 12;
      };
      if (f.front) { photo(); y += f.pc ? f.photoH + f.caption : 0; headline(); }
      else { headline(); const y0 = y; photo(); for (let c = f.pc; c < i.w; c++) colTop[c] = Math.max(colTop[c], y0); }
    }
    for (let c = 0; c < i.w; c++) {
      const real = f.st.text != null && R();
      // Real text runs on from column to column and frame to frame (about 31 characters a line); sample text is scattered.
      const off = real ? textOff(f, idx, c, colTop) : ((idx * 5 + c) * 211) % 900;
      const body = real ? esc(f.st.text.slice(off, off + Math.ceil(Math.max(0, H - colTop[c]) / K.LEAD) * 31)) : TEXT.slice(off, off + 2400);
      inner += `<div class="col" style="left:${c * (K.TCOL_W + K.TGUT)}px;top:${colTop[c]}px;width:${K.TCOL_W}px;height:${Math.max(0, H - colTop[c])}px">${!isHead || c ? "" : "<span class=\"lead\"></span>"}${body}</div>`;
    }
    const tag = f.fr.length > 1 ? `<span class="thread">${idx + 1}/${f.fr.length}</span>` : "";
    const port = isLast && f.fit === "over" ? `<span class="overset" title="${f.diff} words don't fit">+${f.diff}</span>` : isLast && f.fit === "short" ? `<span class="underset" title="${-f.diff} words of space left">−${-f.diff}</span>` : "";
    return `<div class="it frame ${f.fit}${sel === i.id ? " sel" : ""}${sel && itemById(sel)[1]?.sid === i.sid && sel !== i.id ? " sib" : ""}" data-id="${i.id}" style="left:${left}px;top:${top}px;width:${W}px;height:${H}px"><div class="clip">${inner}</div>${tag}${port}${handles(i)}</div>`;
  }
  const handles = i => (sel === i.id && !preview && (onText(i) || i.kind === "fixed" || i.kind === "mast") ? ["n", "s", "e", "w", "ne", "nw", "se", "sw"].map(h => `<i class="hd ${h}" data-h="${h}"></i>`).join("") : "");
  // ---------- Boxes added by hand: text, photo or empty (like InDesign frames) ----------
  const boxSty = i => { const b = styles().body; return { ...b, ...(i.sty || {}) }; };
  const imgSrc = i => (i.img ? `/api/print/images/${encodeURIComponent(i.img)}` : i.src && /^\/api\/newsroom\/media\/[\w.%-]+$/.test(i.src) ? i.src : "");
  /** A text box's layout: title on top, then its text through its columns (whole lines; overset counted). */
  function boxFit(i) {
    const W = tw(i.w), H = i.h * K.AGATE - 6, q = innerOf(i), SS = styles();
    const tSize = i.ts || 18, tLead = Math.round(tSize * 1.08 * 100) / 100, tCss = cssOf({ ...SS.head, bold: true }, tSize, tLead);
    const tH = (i.title || "").trim() && window.BOType ? window.BOType.linesOf(i.title.trim(), W - (i.border ? 12 : 0), tCss, tLead) * tLead + 6 : 0;
    const pad = i.border || i.shade ? 6 : 0, st = boxSty(i);
    const cw = (W - 2 * pad - (q.n - 1) * K.TGUT) / q.n;
    const cols = Array.from({ length: q.n }, () => ({ w: cw, h: Math.max(0, H - 2 * pad - tH) }));
    const flow = window.BOType && (i.text || "").trim() ? window.BOType.flow("box:" + i.id, i.text, cols, { css: cssOf(st), lead: st.lead }) : { cols: [], left: 0, placed: 0, empty: 0 };
    return { W, H, q, cw, pad, tH, tCss, flow, st };
  }
  function boxHTML(pg, i) {
    const left = tx(i.t), top = K.LIVE_Y + i.y * K.AGATE, W = tw(i.w), H = i.h * K.AGATE - 6;
    let inner = "", port = "";
    if (i.type === "text") {
      const b = boxFit(i);
      if (b.tH) inner += `<div class="bx-t" style="left:${b.pad}px;top:${b.pad}px;width:${W - 2 * b.pad}px;${b.tCss}text-align:${i.align || "left"}">${esc(i.title.trim())}</div>`;
      for (let c = 0; c < b.q.n; c++) inner += `<div class="col set" lang="fr" style="left:${b.pad + c * (b.cw + K.TGUT)}px;top:${b.pad + b.tH}px;width:${b.cw}px;height:${Math.max(0, H - 2 * b.pad - b.tH)}px;${cssOf(b.st)}--lead:${b.st.lead}px;">${(b.flow.cols[c] || {}).html || ""}</div>`;
      if (!(i.text || "").trim() && !preview) inner += `<p class="bx-hint">Click to type</p>`;
      if (b.flow.left > 0) port = `<span class="overset" title="${b.flow.left} words don't fit">+${b.flow.left}</span>`;
    } else if (i.type === "photo") {
      const src = imgSrc(i), capH = (i.cap || "").trim() ? 26 : 0;
      inner += src ? `<div class="ph real${pan === i.id ? " pan" : ""}" style="left:0;top:0;width:${W}px;height:${H - capH}px"><img src="${src}" alt="" style="object-fit:${i.fit === "fit" ? "contain" : "cover"};${i.fit === "fit" ? "object-position:center;" : imgPos(i.crop, i.pz)}filter:${pg.colour ? "none" : "grayscale(1)"}"></div>`
        : `<div class="ph" style="left:0;top:0;width:${W}px;height:${H - capH}px">${preview || RO() ? "<span>Photo box</span>" : `<button class="ph-pick" data-a="pickphoto" data-id="${i.id}">Choose a photo</button>`}</div>`;
      if (capH) inner += `<div class="cap" style="left:0;top:${H - capH + 4}px;width:${W}px;${cssOf(styles().caption)}">${esc(i.cap.trim())}</div>`;
    } else {
      inner += `<p class="bx-label">${esc(i.label || "Box")}</p>`;
    }
    const cls = `it frame box bx-${i.type}${i.border ? " bord" : ""}${i.shade ? " shade" : ""}${sel === i.id ? " sel" : ""}`;
    return `<div class="${cls}" data-id="${i.id}" style="left:${left}px;top:${top}px;width:${W}px;height:${H}px"><div class="clip">${inner}</div>${port}${handles(i)}</div>`;
  }

  function pageHTML(pg) {
    const out = inGrid(pg, () => pageHTMLIn(pg));
    useGrid(page()); // the panels speak about the page on screen
    return out;
  }
  function pageHTMLIn(pg) {
    const X = P(), paper = D.issue.paper;
    let h = "";
    if (guides && !preview) {
      h += `<div class="g-margin" style="left:${K.LIVE_X}px;top:${K.LIVE_Y}px;width:${K.LIVE_W}px;height:${K.LIVE_H}px"></div>`;
      for (let t = 0; t < K.TCOLS; t++) h += `<div class="g-col" style="left:${tx(t)}px;top:${K.LIVE_Y}px;width:${K.TCOL_W}px;height:${K.LIVE_H}px"></div>`;
    }
    if (baseline && !preview) h += `<div class="g-base" style="left:${K.LIVE_X}px;top:${K.LIVE_Y}px;width:${K.LIVE_W}px;height:${K.LIVE_H}px"></div>`;
    pg.items.forEach(i => {
      if (i.kind === "header") {
        const even = pg.n % 2 === 0, date = window.BOReal && window.BOReal.data ? window.BOReal.runDate() : "le 17 décembre 2026";
        const num = i.noNum ? "" : `<b>${pg.n}</b>`, cls = `it run${even ? "" : " r"}${sel === i.id ? " sel" : ""}${i.hide ? " off" : ""}`;
        const body = i.hide ? (preview ? "" : "Header hidden on this page") : i.text ? esc(i.text) : even ? `${esc(paper.name.toUpperCase())} • <i>${paper.url}</i> | ${date}` : `${date} | <i>${paper.url}</i> • ${esc(paper.name.toUpperCase())}`;
        h += even ? `<div class="${cls}" data-id="${i.id}" style="left:${K.LIVE_X}px">${i.hide ? "" : num} ${body}</div>`
          : `<div class="${cls}" data-id="${i.id}" style="right:${K.PAGE_W - K.LIVE_X - K.LIVE_W}px">${body} ${i.hide ? "" : num}</div>`;
      } else if (i.kind === "mast") {
        const md = R() && R().data ? R().mastDate() : "Le jeudi 17 décembre 2026 • Vol. 34 no 40";
        h += `<div class="it mast${sel === i.id ? " sel" : ""}" data-id="${i.id}" style="left:${X.adX(i.x)}px;top:${K.LIVE_Y - 8 + i.y * K.AGATE}px;width:${X.adW(i.w)}px;height:${i.h * K.AGATE}px"><img src="${paper.logo}" alt="" style="height:${i.logoH || 78}px;align-self:${i.logoAlign === "center" ? "center" : i.logoAlign === "right" ? "flex-end" : "flex-start"}"><span style="text-align:${i.logoAlign === "center" ? "center" : i.logoAlign === "right" ? "right" : "left"}">${esc(i.text || md)}</span>${handles(i)}</div>`;
      } else if (i.kind === "fixed") {
        h += `<div class="it fixed${sel === i.id ? " sel" : ""}" data-id="${i.id}" style="left:${X.adX(i.x)}px;top:${K.LIVE_Y + i.y * K.AGATE}px;width:${X.adW(i.w)}px;height:${i.h * K.AGATE - 6}px"><b>${esc(i.label)}</b><span>Weekly feature · filled from this week's file</span>${handles(i)}</div>`;
      } else if (i.kind === "box") {
        h += boxHTML(pg, i);
      } else if (i.kind === "ad") {
        const a = adOf(i.aid), bad = a.colour && !pg.colour;
        // A real ad sent as a picture is shown (and printed) as it is; a PDF or TIFF ad shows its box.
        const pic = R() && /^(jpg|png)$/.test(a.ftype || "") ? `<img class="adimg" src="/api/print/ads/${encodeURIComponent(a.id)}/file" alt="" style="filter:${pg.colour ? "none" : "grayscale(1)"}">` : "";
        h += `<div class="it ad${a.colour && pg.colour ? " c" : ""}${bad ? " bad" : ""}${pic ? " haspic" : ""}${sel === i.id ? " sel" : ""}" data-id="${i.id}" style="left:${X.adX(i.x)}px;top:${K.LIVE_Y + i.y * K.AGATE}px;width:${X.adW(i.w)}px;height:${i.h * K.AGATE - 6}px">${pic}<b>${esc(a.name)}</b><span>${a.size} · ${i.w} col × ${X.inch(i.h)} in${R() && a.ftype && !pic ? ` · ${a.ftype.toUpperCase()} file` : ""}</span><em>PUBLICITÉ</em></div>`;
      }
    });
    const sids = [...new Set(pg.items.filter(i => i.kind === "frame").map(i => i.sid))];
    sids.forEach(sid => { const f = fitStory(sid); pg.items.filter(i => i.kind === "frame" && i.sid === sid).forEach(i => (h += frameHTML(pg, i, f))); });
    if (!preview) {
      const now = spaceNow(); spaces = spacesOf(pg);
      spaces.forEach((s2, n) => s2.frames.forEach((a, k) => (h += `<div class="free${s2.slot ? " slot" : ""}${sameSpace(s2, now) ? " on" : ""}${RO() ? " ro" : ""}" data-space="${n}" data-k="${k}" style="left:${tx(a.t)}px;top:${K.LIVE_Y + a.y * K.AGATE}px;width:${tw(a.w)}px;height:${a.h * K.AGATE - 6}px">${k || RO() ? "" : "<span>+ Click to fill</span>"}</div>`)));
    }
    return `<div class="sheet${pg.colour ? " colour" : ""}${preview ? " preview" : ""}" style="width:${K.PAGE_W}px;height:${K.PAGE_H}px;transform:scale(${zoom})">${h}</div>`;
  }

  // ---------- The small pages on the left: the real pages, as printed, only smaller ----------
  // Each is drawn once and kept: a change redraws only the pages it touches, a moment after the last one, so that
  // working on the page on screen stays quick.
  const thumbs = new Map(); // page number → { html, el }
  let thumbTimer = 0;
  /** The page as it prints, with nothing to click in it. */
  function thumbHTML(pg) {
    const keep = { zoom, preview, sel, pan };
    zoom = 1; preview = true; sel = null; pan = null;
    try { return pageHTML(pg).replace(/ data-[a-z]+="[^"]*"/g, "").replace(/<img /g, '<img loading="lazy" decoding="async" '); }
    finally { ({ zoom, preview, sel, pan } = keep); }
  }
  function putThumb(box, el) {
    if (box.firstChild !== el) box.replaceChildren(el);
    el.style.transform = `scale(${box.clientWidth / K.PAGE_W})`;
  }
  /** Puts back what is already drawn at once, then draws what changed, page by page. */
  function drawThumbs() {
    clearTimeout(thumbTimer);
    const boxes = () => (D && root ? [...root.querySelectorAll(".th-img[data-thumb]")] : []);
    boxes().forEach(b => { const t = thumbs.get(+b.dataset.thumb); if (t) putThumb(b, t.el); });
    const next = k => {
      const b = boxes()[k], pg = b && D.pages[+b.dataset.thumb - 1];
      if (!pg) return;
      if (drag || typing) { thumbTimer = setTimeout(() => next(k), 400); return; }
      const html = thumbHTML(pg), old = thumbs.get(pg.n);
      if (!old || old.html !== html) {
        const t = document.createElement("template"); t.innerHTML = html;
        thumbs.set(pg.n, { html, el: t.content.firstElementChild });
      }
      putThumb(b, thumbs.get(pg.n).el);
      thumbTimer = setTimeout(() => next(k + 1), 0);
    };
    thumbTimer = setTimeout(() => next(0), thumbs.size ? 250 : 0);
  }

  // A page as a simple drawing, for the overview of the edition
  function thumbPage(pg) {
    const items = [];
    pg.items.forEach(i => {
      if (i.kind === "frame") return;
      if (i.kind === "box") return items.push({ type: "fixed", x: i.t * 2, w: i.w * 2, y: i.y, h: i.h, label: i.title || i.label || (i.type === "photo" ? "Photo" : "Box") });
      if (i.kind === "ad") items.push({ type: "ad", x: i.x, w: i.w, y: i.y, h: i.h, ad: adOf(i.aid), printsBW: adOf(i.aid).colour && !pg.colour });
      else items.push({ type: i.kind, x: i.x, w: i.w, y: i.y, h: i.h, label: i.label });
    });
    const sids = [...new Set(pg.items.filter(i => i.kind === "frame").map(i => i.sid))];
    sids.forEach(sid => {
      const f = fitStory(sid), here = f.fr.filter(x => x.p === pg);
      const first = here[0].i, isHead = f.fr[0].p === pg;
      // The small picture uses the paper's standard grid: a page with its own grid is shown in standard columns
      const std = g => (pg.grid ? inGrid(pg, () => ({ ...g, t: (tx(g.t) - 18) / 153.1, w: (tw(g.w) + 9.5) / 153.1 })) : g);
      const s0 = std(first);
      items.push({ type: "story", t: s0.t, w: s0.w, y: first.y, h: first.h, story: f.st, extra: here.slice(1).map(x => std(x.i)), fit: f.fit, hl: isHead ? f.hl : 0, headH: isHead ? f.headH : 0, pc: isHead ? f.pc : 0, pw: f.pw, photoH: f.photoH, caption: f.caption });
    });
    return P().pageSVG({ n: pg.n, colour: pg.colour, items }, { paper: D.issue.paper });
  }

  // ---------- The number of pages the content needs ----------
  const COUNTS = [4, 8, 12, 16, 20, 24]; // as PAGE_COUNTS in src/lib/print.ts: a folded sheet makes 4 pages
  let need = { key: "", n: null }, resizing = 0; // resizing: the "Use N pages" window is open for N
  /** The smallest edition that holds every ready article and every ad, tried with the automatic layout; null if none does. */
  function pagesNeeded() {
    if (!R() || RO() || !D.issue.stories.some(s => s.status === "Ready")) return null;
    const key = [keyOf(), D.issue.stories.length, document.fonts ? document.fonts.status : ""].join("|");
    if (need.key === key) return need.n;
    const keep = D, grid = gridPg, ids = uid;
    let n = null;
    try {
      n = COUNTS.find(c => {
        D = makeDoc({ ...keep.issue, paper: { ...keep.issue.paper, pages: c } });
        if (D.inbox.ads.length || D.inbox.stories.some(id => story(id).status === "Ready")) return false;
        // Words that don't fit may run on into the empty space of the other pages ("Continue on next pages")
        const over = D.issue.stories.filter(s => framesOf(s.id).length).map(s => fitStory(s.id)).filter(f => f.fit === "over");
        return over.every(f => nextPages(f).some(p => firstFree(p)));
      }) || null;
    } finally { D = keep; uid = ids; useGrid(grid); }
    need = { key, n };
    return n;
  }
  /** Too many pages for the content, or too few: says so above the page list, with one button to set it right. */
  function pagesNote() {
    const n = pagesNeeded(), now = D.pages.length;
    if (!n) return "";
    if (n === now) {
      const bare = D.pages.filter(p => !hasContent(p) && !p.items.some(i => i.kind === "fixed")).map(p => p.n);
      if (!bare.length) return "";
      const list = bare.length > 1 ? `Pages ${bare.slice(0, -1).join(", ")} and ${bare[bare.length - 1]} have` : `Page ${bare[0]} has`;
      return `<div class="ed-need"><p><b>${list} no content yet.</b> Every article and ad is already on the other pages: add ${bare.length > 1 ? "more articles or ads" : "an article or an ad"}.</p><button class="mini primary" data-a="addart">+ Add an article</button></div>`;
    }
    const empty = D.pages.filter(p => emptyPct(p) >= EMPTY_MAX).length;
    if (n < now ? !empty : !D.inbox.stories.length && !D.inbox.ads.length) return "";
    return `<div class="ed-need"><p>${n < now ? `<b>${empty} of ${now} pages ${empty === 1 ? "is" : "are"} mostly empty.</b> Your articles and ads fit in ${n} pages.` : `<b>Not everything fits in ${now} pages.</b> Your articles and ads need ${n}.`}</p>
      <button class="mini primary" data-a="setpages" data-id="${n}">Use ${n} pages</button></div>`;
  }
  function resizeWindow() {
    return `<div class="ex-back"><div class="ex" role="dialog" aria-modal="true" aria-label="Use ${resizing} pages"><h3>Use ${resizing} pages?</h3>
      <p>The articles and ads are laid out again on ${resizing} pages. What you moved, added or approved on the present pages is not carried over.</p>
      <div class="ex-act"><button class="mini" data-a="setpagesno">Cancel</button><button class="mini primary" data-a="setpagesok">Use ${resizing} pages</button></div></div></div>`;
  }

  function leftPanel() {
    const tabs = `<div class="ed-tabs"><button data-tab="pages" ${leftTab === "pages" ? 'aria-selected="true"' : ""}>Pages</button><button data-tab="inbox" ${leftTab === "inbox" ? 'aria-selected="true"' : ""}>Inbox <b>${D.inbox.stories.length + D.inbox.ads.length}</b></button></div>`;
    if (leftTab === "pages") {
      const list = D.pages.map(pg => {
        const n = pageIssues(pg).length;
        return `<button class="th${pg.n === pageN ? " on" : ""}" data-page="${pg.n}"><span class="th-img${pg.colour ? " c" : ""}" data-thumb="${pg.n}" aria-hidden="true"></span><span class="th-n">${pg.n === 1 ? "Front · 1" : pg.n === D.pages.length ? `Back · ${pg.n}` : pg.n}${pg.colour ? ' <i class="cdot"></i>' : ""}${pg.approved ? ' <i class="ok">✓</i>' : ""}${n ? ` <i class="n">${n}</i>` : ""}</span></button>`;
      });
      const spreads = [`<div class="spread single">${list[0]}</div>`];
      for (let k = 1; k < list.length - 1; k += 2) spreads.push(`<div class="spread">${list[k]}${list[k + 1] || ""}</div>`);
      if (D.pages.length % 2 === 0) spreads.push(`<div class="spread single">${list[list.length - 1]}</div>`);
      return `${tabs}<div class="ed-pages">${pagesNote()}${spreads.join("")}</div>`;
    }
    const st = D.inbox.stories.map(id => { const s = story(id); return `<div class="ib" role="button" tabindex="0" draggable="true" data-drag="s:${id}" data-a="placestory" data-id="${esc(id)}" title="Click to place it on this page, or drag it"><b>${esc(s.title)}</b><span>${s.author} · ${s.words} words · ${s.photos} photo${s.photos > 1 ? "s" : ""}</span>${s.status !== "Ready" ? '<em class="st fixed">Editing</em>' : ""}</div>`; }).join("") || (D.issue.stories.length ? `<p class="empty">Every story is on a page.</p>` : `<p class="empty">No stories in this edition yet.</p>`);
    const ads = D.inbox.ads.map(id => { const a = adOf(id); const miss = a.file === "missing"; return `<div class="ib ad${miss ? " dis" : ""}" ${miss ? "" : `role="button" tabindex="0" draggable="true" data-a="placewaitingad" data-id="${esc(id)}" title="Click to place it on this page, or drag it"`} data-drag="a:${id}"><b>${esc(a.name)}</b><span>${a.size} · ${a.colour ? "colour" : "B&W"}${soldPage(a) ? ` · <b>${pageName(soldPage(a)).replace(/^the /, "")}</b>` : ""}</span>${miss ? '<em class="st bad">File missing</em>' : ""}</div>`; }).join("") || (D.issue.ads.length ? `<p class="empty">All booked ads are on a page.</p>`
      // Nothing booked for this edition: ads are booked in Print ads (ad sales, admin), then show up here by themselves
      : `<p class="empty">No print ad is booked for this edition.${R() ? ` <a href="/place?book=${encodeURIComponent(R().paperId)}~${encodeURIComponent(R().data.paper.date)}" target="_blank" rel="noopener">Book a print ad →</a>` : ""}</p>`);
    // Ads already on a page (the first draft places them by itself): which page, and one click to go there
    const on = D.pages.flatMap(p => p.items.filter(x => x.kind === "ad").map(x => ({ n: p.n, id: x.id, name: adOf(x.aid).name, size: adOf(x.aid).size })));
    const placed = on.length ? `<p class="ib-h">Ads on a page</p>${on.map(x => `<div class="ib on" role="button" tabindex="0" data-a="goad" data-id="${esc(x.id)}" title="Show it on its page"><b>${esc(x.name)}</b><span>${x.size} · <b>page ${x.n} →</b></span></div>`).join("")}` : "";
    // A real issue: pull in any approved article of this paper, whatever its publication date.
    const add = !R() ? "" : `<div class="ib-add">${picking === null ? `<button class="mini" data-a="addart">+ Add an article</button>`
      : picking === "loading" ? `<p class="empty">Loading the approved articles…</p>`
      : `<p class="ib-h">Approved articles · ${picking.length}</p>${picking.map(c => `<button class="ib pick" data-a="addpick" data-id="${esc(c.id)}"><b>${esc(c.title || "Untitled")}</b><span>${esc(c.author)} · ${c.words} words · ${c.photos} photo${c.photos === 1 ? "" : "s"}${c.planned ? " · " + esc(c.planned) : ""}</span>${c.thisPaper ? "" : `<em class="st">For ${esc((c.papers || []).map(paperName).join(", ") || "another paper")}</em>`}</button>`).join("") || `<p class="empty">Every approved article is already in this issue. New ones appear here once approved in the newsroom.</p>`}<button class="mini" data-a="addclose">Close</button>`}</div>`;
    return `${tabs}<div class="ed-inbox">${add}<p class="ib-h">Stories</p>${st}<p class="ib-h">Ads</p>${ads}${placed}<p class="ib-tip">Click one to place it on this page, or click an empty space on the page first to choose where. Dragging works too.</p></div>`;
  }

  /** Paper styles, like InDesign's paragraph styles: changes show on the page at once; Save keeps them for the paper. */
  function stylesPanel() {
    const SS = styles(), fonts = Object.keys(FONT_CSS);
    const rows = [["body", "Body text"], ["head", "Headline"], ["deck", "Standfirst"], ["byline", "Byline"], ["caption", "Caption"]];
    const num = (k, f, v, step) => `<input class="in-num" type="number" step="${step}" data-a="sty" data-k="${k}.${f}" value="${v}" aria-label="${k} ${f}">`;
    return `<div class="in-h"><p class="in-k">${esc(D.issue.paper.name)}</p><h3>Paper styles</h3><p class="in-s">Every page of this paper uses them.${R().stylesBy ? ` Last saved by ${esc(R().stylesBy)}.` : " Not changed yet: the paper's defaults."}</p></div>
      ${rows.map(([k, label]) => `<div class="in-sec"><p class="in-t">${label}</p>
        <div class="row2"><span>Font</span><select class="in-sel" data-a="sty" data-k="${k}.font">${fonts.map(f => `<option value="${f}" ${SS[k].font === f ? "selected" : ""}>${FONT_LABEL(f)}</option>`).join("")}</select></div>
        <div class="row2"><span>${k === "head" ? "Size inside" : "Size"} / leading</span><span class="pair">${num(k, "size", SS[k].size, 0.5)}${k === "head" ? "" : num(k, "lead", SS[k].lead, 0.5)}</span></div>
        ${k === "head" ? `<div class="row2"><span>Size on page 1</span>${num(k, "front", SS[k].front, 1)}</div>` : ""}
        <div class="row2"><span>Style</span><span class="pair"><label class="sw"><input type="checkbox" data-a="sty" data-k="${k}.bold" ${SS[k].bold ? "checked" : ""}> Bold</label><label class="sw"><input type="checkbox" data-a="sty" data-k="${k}.italic" ${SS[k].italic ? "checked" : ""}> Italic</label></span></div>
        <p class="sty-sample" style="${cssOf(SS[k], k === "head" ? Math.min(SS[k].size, 26) : SS[k].size, k === "head" ? Math.min(SS[k].size, 26) * 1.05 : SS[k].lead)}">${{ body: "Le marché de Noël a ouvert samedi sur la place de la Gare.", head: "Le marché attire les familles", deck: "Plus de 3 000 visiteurs samedi.", byline: "Claire Martel", caption: "Les kiosques du marché, samedi soir." }[k]}</p></div>`).join("")}
      <div class="in-sec"><p class="in-t">Page setup</p><div class="row2"><span>Page</span><b>11 × 15 in</b></div><div class="row2"><span>Margins</span><b>0.25 in sides · 0.5 in top</b></div><div class="row2"><span>Grid</span><b>5 text columns · 0.13 in gutter</b></div><p class="in-s">The grid is the paper's printed format; changing it comes later.</p></div>
      <div class="in-act"><button class="mini primary" data-a="stysave">Save styles</button><button class="mini" data-a="stycancel">Cancel</button><button class="mini" data-a="stydefault">Defaults</button></div>`;
  }

  function inspector() {
    useGrid(page());
    if (stylesOpen && R()) return stylesPanel();
    const [pg, i] = sel ? itemById(sel) : [null, null];
    if (!i && !RO() && spaceNow()) return spacePanel(spaceNow());
    if (!i) {
      const p = page(), iss = pageIssues(p);
      const stories = new Set(p.items.filter(x => x.kind === "frame").map(x => x.sid)).size, ads = p.items.filter(x => x.kind === "ad").length;
      return `<div class="in-h"><p class="in-k">Page</p><h3>Page ${p.n}</h3><p class="in-s">${p.colour ? "Colour (plate page)" : "Black & white"} · ${stories} stor${stories === 1 ? "y" : "ies"} · ${ads} ad${ads === 1 ? "" : "s"}</p></div>
        <div class="in-sec"><p class="in-t">Problems on this page</p>${iss.length ? `<ul class="iss">${iss.map(x => `<li class="${x.sev}"${x.id ? ` data-sel="${x.id}"` : ""}>${esc(x.text)}${x.over && !RO() ? `<div class="fixes">${x.room ? `<button class="mini primary" data-a="pdfcont" data-id="${esc(x.over)}" title="The words that don't fit go into the empty space of the other pages">Continue on next pages</button>` : ""}<button class="mini" data-a="trimof" data-id="${esc(x.over)}" title="Print only what fits, and send readers to the website for the rest. The article itself is not changed.">Trim to fit</button></div>` : ""}</li>`).join("")}</ul>` : '<p class="in-ok">No problems. Ready to approve.</p>'}</div>
        ${gridSec(p)}
        <div class="in-act"><button class="mini primary" data-a="approve">${p.approved ? "Approved ✓" : `Approve page ${p.n}`}</button></div>
        <div class="in-sec"><p class="in-t">Add to this page</p>
          ${R() ? `<div class="row2"><span>Article</span><select class="in-sel" data-a="placeart"><option value="">${D.inbox.stories.length ? "Choose an article…" : "None waiting"}</option>${D.inbox.stories.map(id => `<option value="${esc(id)}">${esc(story(id).title.slice(0, 48))}</option>`).join("")}</select></div>
          <div class="row2"><span>Ad</span><select class="in-sel" data-a="placead"><option value="">${D.inbox.ads.length ? "Choose an ad…" : "None waiting"}</option>${D.inbox.ads.map(id => `<option value="${esc(id)}">${esc(adOf(id).name)} · ${esc(adOf(id).size)}</option>`).join("")}</select></div>
          <p class="in-s">They go in the empty space. No space? Click a story and make it narrower or shorter first. More articles: Inbox → + Add an article.</p>` : ""}
          <div class="addrow"><button class="mini" data-a="addbox=text">+ Text box</button><button class="mini" data-a="addbox=photo">+ Photo box</button><button class="mini" data-a="addbox=empty">+ Box</button></div><p class="in-s">It goes in the largest empty space; then drag it, pull its edges, and set its columns. Every box on the page can be clicked and changed.</p></div>
        ${R() ? `<div class="in-sec"><p class="in-t">Paper styles</p><p class="in-tip">Fonts and sizes of the body text, headlines, standfirsts, bylines and captions, for every page of ${esc(D.issue.paper.name)}.</p><div class="in-act"><button class="mini" data-a="styles">Edit paper styles</button></div></div>
        <div class="in-sec"><p class="in-t">Where the content comes from</p><p class="in-tip">Stories are approved articles, with their photos and captions; to add one, open the Inbox and click <b>+ Add an article</b>. Click a story to adjust its headline, photo and caption. When the pages are done: <b>Save pages</b>, then <b>Export PDF</b> for the printer.</p></div>` : ""}
        ${templateSection(p)}
        <p class="in-tip">Click an empty space to fill it. Click a story or ad to edit it. Drag to move, pull an edge to resize. Everything snaps to the columns.</p>`;
    }
    if (i.kind === "frame" && fitStory(i.sid).real) return inspectorReal(pg, i, fitStory(i.sid), D.params[i.sid] || {});
    if (i.kind === "frame") {
      const f = fitStory(i.sid), pr = D.params[i.sid] || {};
      const pct = Math.min(130, Math.round((f.st.words / Math.max(1, f.cap)) * 100));
      const sizes = f.front ? [56, 64, 70, 78] : [24, 29.24, 36, 48];
      const pages = D.pages.filter(p => p.n !== pg.n && freeAreas(p).length).map(p => `<option value="${p.n}">Page ${p.n}</option>`).join("");
      return `<div class="in-h"><p class="in-k">Story${f.fr.length > 1 ? ` · frame ${f.fr.findIndex(x => x.i === i) + 1} of ${f.fr.length}` : ""}</p><h3>${esc(f.st.title)}</h3><p class="in-s">${f.st.author} · ${f.st.words} words · ${f.st.photos} photo${f.st.photos > 1 ? "s" : ""}</p></div>
        <div class="in-sec"><p class="in-t">Copy fit</p>
          <div class="meter ${f.fit}"><i style="width:${Math.min(100, pct)}%"></i>${pct > 100 ? `<i class="over" style="left:100%;width:0"></i>` : ""}</div>
          <p class="fitline ${f.fit}">${f.fit === "fits" ? "Fits" : f.fit === "over" ? `${f.diff} words over` : `${-f.diff} words short`}<span>${f.st.words} / ~${f.cap} words</span></p>
          ${f.fit === "over" ? `<div class="fixes"><button class="mini" data-a="ph-" ${!f.pc ? "disabled" : ""}>Shrink photo</button><button class="mini" data-a="head-">Smaller headline</button><button class="mini" data-a="cont" title="Flow the words that don't fit onto the next pages with room">Continue on next pages</button></div>` : f.fit === "short" ? `<div class="fixes"><button class="mini" data-a="ph+" ${!f.pc ? "disabled" : ""}>Enlarge photo</button><button class="mini" data-a="head+">Bigger headline</button><button class="mini" data-a="fill">Fill gap with a brief</button></div>` : ""}
        </div>
        <div class="in-sec"><p class="in-t">Frame</p>
          <div class="row2"><span>Columns</span><span class="step"><button data-a="w-">−</button><b>${i.w}</b><button data-a="w+">+</button></span></div>
          <div class="row2"><span>Height</span><span class="step"><button data-a="h-">−</button><b>${(i.h / 14).toFixed(1)} in</b><button data-a="h+">+</button></span></div>
          <div class="row2"><span>Position</span><b>col ${i.t + 1} · ${(i.y / 14).toFixed(1)} in from top</b></div></div>
        <div class="in-sec"><p class="in-t">Headline</p><div class="seg">${sizes.map(z => `<button data-a="head=${z}" ${Math.abs(f.size - z) < 0.1 ? 'aria-pressed="true"' : ""}>${Math.round(z)} pt</button>`).join("")}</div><p class="in-s">Bookman Bold · ${f.hl} line${f.hl > 1 ? "s" : ""}</p></div>
        ${f.st.photos ? `<div class="in-sec"><p class="in-t">Photo <label class="sw"><input type="checkbox" data-a="nophoto" ${pr.noPhoto ? "" : "checked"}> Show</label></p>
          ${pr.noPhoto ? "" : `<div class="row2"><span>Width</span><div class="seg sm">${[1, 2, 3, 5].filter(n => n <= f.fr[0].i.w).map(n => `<button data-a="pc=${n}" ${f.pc === n ? 'aria-pressed="true"' : ""}>${n} col</button>`).join("")}</div></div>
          <div class="row2"><span>Height</span><input type="range" data-a="ph" min="${Math.round(f.minH)}" max="${Math.round(f.maxH)}" value="${Math.round(f.photoH)}"></div>
          <div class="row2"><span></span><button class="link" data-a="phauto" ${f.auto ? "disabled" : ""}>${f.auto ? "Auto-fitting to text" : "Back to auto-fit"}</button></div>
          <p class="in-s">${pg.colour ? "Colour page: CMYK copy made automatically" : "B&W page: grayscale copy made automatically"}</p>`}</div>` : ""}
        <div class="in-sec"><p class="in-t">Text flow</p>
          <div class="row2"><span>Continue on</span><select data-a="contpage"><option value="">Choose a page…</option>${pages}</select></div>
          ${f.fr.length > 1 && f.fr.findIndex(x => x.i === i) > 0 ? '<button class="mini" data-a="unthread">Remove this frame</button>' : ""}</div>
        <div class="in-act"><button class="mini" data-a="inbox">Send back to inbox</button></div>`;
    }
    if (i.kind === "ad") {
      const a = adOf(i.aid), X = P(), shapes = X.SIZES[a.size];
      return `<div class="in-h"><p class="in-k">Ad · locked to its booked size</p><h3>${esc(a.name)}</h3><p class="in-s">${a.size} · ${a.colour ? "colour" : "black & white"}</p></div>
        <div class="in-sec"><p class="in-t">Booking</p><div class="row2"><span>Size</span><b>${i.w} col × ${X.inch(i.h)} in</b></div><div class="row2"><span>Ink</span><b>${a.colour ? "Colour" : "B&W"}</b></div><div class="row2"><span>File</span><b>${{ ok: "Ready", rgb: "Converted RGB → CMYK", colourfile: "Converted to grayscale", size: "Wrong size · flagged", missing: "Missing", awaiting: "Not received yet" }[a.file] || "—"}</b></div>
        ${a.colour && !pg.colour ? '<p class="warnline">Colour ad on a black & white page. Move it to a plate page (1, 6, 7 or 12).</p>' : ""}</div>
        ${shapes.length > 1 ? `<div class="in-sec"><p class="in-t">Shape (same size)</p><div class="seg sm">${shapes.map(([w, h], k) => `<button data-a="shape=${k}" ${w === i.w && h === i.h ? 'aria-pressed="true"' : ""}>${w} col × ${X.inch(h)}″</button>`).join("")}</div></div>` : ""}
        <div class="in-sec"><p class="in-t">Move to page</p><select data-a="adpage"><option value="">Choose a page…</option>${D.pages.filter(p => p.n !== pg.n).map(p => `<option value="${p.n}">Page ${p.n}${p.colour ? " (colour)" : ""}</option>`).join("")}</select></div>
        <div class="in-act"><button class="mini" data-a="inbox">Take off the page</button></div>`;
    }
    if (i.kind === "box") return inspectorBox(pg, i);
    if (i.kind === "mast" || i.kind === "header") return inspectorTop(pg, i);
    return `<div class="in-h"><p class="in-k">Weekly feature</p><h3>${esc(i.label)}</h3><p class="in-s">Filled from this week's file. Drag it to move it, pull an edge to resize it.</p></div>
      <div class="in-sec"><p class="in-t">Name</p><input class="in-in" data-a="flabel" maxlength="60" value="${esc(i.label)}" aria-label="Name"></div>
      ${sizeSec(i, true)}
      <div class="in-act"><button class="mini" data-a="delbox">Remove from this page</button></div>`;
  }
  /** The page's margins and columns, like InDesign's "Margins and Columns". */
  function gridSec(p) {
    const g = gridOf(p), inch = v => (v / 72).toFixed(2);
    return `<div class="in-sec"><p class="in-t">Page grid${p.grid ? ' <span class="in-s">own grid</span>' : ""}</p>
      <div class="row2"><span>Format</span><b>11 × 15 in</b></div>
      <div class="row2"><span>Columns</span><span class="step"><button data-a="gcols-">−</button><b>${g.cols}</b><button data-a="gcols+">+</button></span></div>
      <div class="row2"><span>Gutter</span><span class="step"><button data-a="ggut-">−</button><b>${inch(g.gut)} in</b><button data-a="ggut+">+</button></span></div>
      <div class="row2"><span>Margin left</span><span class="step"><button data-a="gml-">−</button><b>${inch(g.ml)} in</b><button data-a="gml+">+</button></span></div>
      <div class="row2"><span>Margin right</span><span class="step"><button data-a="gmr-">−</button><b>${inch(g.mr)} in</b><button data-a="gmr+">+</button></span></div>
      <p class="in-s">Column width ${inch(K.TCOL_W)} in. Stories and boxes follow this page's columns; ads keep their booked size.</p>
      <div class="addrow">${p.grid ? '<button class="mini" data-a="gridreset">Back to the paper\'s grid</button>' : ""}<button class="mini" data-a="gridall">Use on every page</button></div></div>`;
  }
  /** The masthead (page 1) or a page's running header: what it says, and how it looks. */
  function inspectorTop(pg, i) {
    const seg = (key, opts, cur) => `<div class="seg sm">${opts.map(([v, l]) => `<button data-a="${key}=${v}" ${cur === v ? 'aria-pressed="true"' : ""}>${l}</button>`).join("")}</div>`;
    if (i.kind === "mast") {
      const md = R() && R().data ? R().mastDate() : "";
      return `<div class="in-h"><p class="in-k">Page 1</p><h3>Masthead</h3><p class="in-s">The paper's name and the date line. Drag it to move it, pull an edge to resize it.</p></div>
        <div class="in-sec"><p class="in-t">Logo</p>
          <div class="row2"><span>Size</span><span class="step"><button data-a="mlogo-">−</button><b>${((i.logoH || 78) / 72).toFixed(2)} in</b><button data-a="mlogo+">+</button></span></div>
          <div class="row2"><span>Place</span>${seg("malign", [["left", "Left"], ["center", "Centre"], ["right", "Right"]], i.logoAlign || "left")}</div></div>
        <div class="in-sec"><p class="in-t">Date line</p><input class="in-in" data-a="mtext" maxlength="160" value="${esc(i.text || "")}" placeholder="${esc(md)}" aria-label="Date line">
          <p class="in-s">Empty: the edition's date. Add the volume and number here if you use them.</p></div>${sizeSec(i, true)}`;
    }
    const date = R() && R().data ? R().runDate() : "";
    const def = `${D.issue.paper.name.toUpperCase()} • ${D.issue.paper.url} | ${date}`;
    return `<div class="in-h"><p class="in-k">Page ${pg.n}</p><h3>Page header</h3><p class="in-s">The line at the top of the page, with its number.</p></div>
      <div class="in-sec"><p class="in-t">Text</p><input class="in-in" data-a="htext" maxlength="160" value="${esc(i.text || "")}" placeholder="${esc(def)}" aria-label="Header text">
        <label class="sw"><input type="checkbox" data-a="hnum" ${i.noNum ? "" : "checked"}> Page number</label>
        <label class="sw"><input type="checkbox" data-a="hshow" ${i.hide ? "" : "checked"}> Show the header on this page</label>
        <div class="addrow"><button class="mini" data-a="hall">Use this header on every page</button></div></div>`;
  }
  /** Width, height and position of a box, frame or weekly feature. */
  function sizeSec(i, adCols) {
    const X = P();
    return `<div class="in-sec"><p class="in-t">Size and place</p>
      <div class="row2"><span>Width</span><span class="step"><button data-a="w-">−</button><b>${adCols ? `${((X.adW(i.w)) / 72).toFixed(2)} in` : `${i.w} col`}</b><button data-a="w+">+</button></span></div>
      <div class="row2"><span>Height</span><span class="step"><button data-a="h-">−</button><b>${(i.h / 14).toFixed(1)} in</b><button data-a="h+">+</button></span></div>
      <div class="row2"><span>Position</span><b>${adCols ? `${((X.adX(i.x) - K.LIVE_X) / 72).toFixed(2)} in` : `col ${i.t + 1}`} · ${(i.y / 14).toFixed(1)} in from top</b></div>
      <p class="in-s">Or drag it on the page; the arrow keys move it too.</p></div>`;
  }
  const colsSec = (i, note) => `<div class="in-sec"><p class="in-t">Columns inside</p>
      <div class="row2"><span>Columns</span><span class="step"><button data-a="bcols-">−</button><b>${innerOf(i).n}</b><button data-a="bcols+">+</button></span></div>
      <p class="in-s">${note || "The text runs through them in order."} Column width ${(innerOf(i).cw / 72).toFixed(2)} in.</p></div>`;
  /** A box added by hand: text, photo or empty. */
  function inspectorBox(pg, i) {
    const seg = (key, opts, cur) => `<div class="seg sm">${opts.map(([v, l]) => `<button data-a="${key}=${v}" ${cur === v ? 'aria-pressed="true"' : ""}>${l}</button>`).join("")}</div>`;
    const NAME = { text: "Text box", photo: "Photo box", empty: "Box" };
    let body = "";
    if (i.type === "text") {
      const b = boxFit(i), st = b.st;
      body = `<div class="in-sec"><p class="in-t">Title</p><input class="in-in" data-a="btitle" maxlength="200" value="${esc(i.title || "")}" placeholder="No title" aria-label="Title">
          <div class="row2"><span>Size</span><span class="step"><button data-a="bts-">−</button><b>${i.ts || 18} pt</b><button data-a="bts+">+</button></span></div>
          <div class="row2"><span>Align</span>${seg("balign", [["left", "Left"], ["center", "Centre"], ["right", "Right"]], i.align || "left")}</div></div>
        <div class="in-sec"><p class="in-t">Text</p><textarea class="in-in in-ta" data-a="btext" rows="8" maxlength="20000" placeholder="Type or paste the text. A blank line starts a new paragraph." aria-label="Text">${esc(i.text || "")}</textarea>
          <p class="fitline ${b.flow.left > 0 ? "over" : "fits"}">${b.flow.left > 0 ? `${b.flow.left} words don't fit: make the box bigger or the text smaller` : "Fits"}</p><div class="fixes"><button class="mini" data-a="fitframe" title="Make the frame exactly as tall as its text (or double-click its bottom handle)">Fit frame to text</button><button class="mini tog" data-a="autofit" aria-pressed="${!!i.autofit}" title="The frame grows and shrinks with its text">Always fit</button></div></div>
        ${colsSec(i)}
        <div class="in-sec"><p class="in-t">Text type</p>
          <div class="row2"><span>Font</span><select class="in-sel" data-a="bsty" data-k="font">${Object.keys(FONT_CSS).map(x => `<option value="${x}" ${st.font === x ? "selected" : ""}>${FONT_LABEL(x)}</option>`).join("")}</select></div>
          <div class="row2"><span>Size / leading</span><span class="pair"><input class="in-num" type="number" step="0.5" data-a="bsty" data-k="size" value="${st.size}" aria-label="Size"><input class="in-num" type="number" step="0.5" data-a="bsty" data-k="lead" value="${st.lead}" aria-label="Leading"></span></div>
          <div class="row2"><span>Style</span><span class="pair"><label class="sw"><input type="checkbox" data-a="bsty" data-k="bold" ${st.bold ? "checked" : ""}> Bold</label><label class="sw"><input type="checkbox" data-a="bsty" data-k="italic" ${st.italic ? "checked" : ""}> Italic</label></span></div></div>`;
    } else if (i.type === "photo") {
      const pics = (D.issue.stories || []).flatMap(st => (st.media || []).map((m, n) => ({ src: `/api/newsroom/media/${encodeURIComponent(m.file)}`, label: `${st.title.slice(0, 32)}${st.media.length > 1 ? ` (${n + 1})` : ""}` })));
      const cur = imgSrc(i);
      body = `<div class="in-sec"><p class="in-t">Photo</p>
          ${pics.length ? `<div class="row2"><span>From the articles</span><select class="in-sel" data-a="bsrc"><option value="">Choose…</option>${pics.map(x => `<option value="${esc(x.src)}" ${cur === x.src ? "selected" : ""}>${esc(x.label)}</option>`).join("")}</select></div>` : ""}
          <label class="mini upl">Upload a photo…<input type="file" data-a="bupload" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hidden></label>
          <p class="in-s">JPG or PNG; large photos are made smaller first.</p>
          <div class="row2"><span>Fit</span>${seg("bfit", [["fill", "Fill box"], ["fit", "Whole photo"]], i.fit === "fit" ? "fit" : "fill")}</div>
          ${i.fit === "fit" ? "" : `<div class="row2"><span>Crop</span>${seg("bcrop", [["top", "Top"], ["center", "Centre"], ["bottom", "Bottom"]], i.crop || "center")}</div>
          <div class="row2"><span>Picture</span><button class="mini${pan === i.id ? " on" : ""}" data-a="pan">${pan === i.id ? "Done" : "Move inside frame"}</button></div>
        <div class="row2"><span>Zoom</span><div class="seg sm"><button data-a="pz-" ${(i.pz || 1) <= 1 ? "disabled" : ""}>−</button><button disabled>${Math.round((i.pz || 1) * 100)}%</button><button data-a="pz+" ${(i.pz || 1) >= 4 ? "disabled" : ""}>+</button></div></div>`}</div>
        <div class="in-sec"><p class="in-t">Caption</p><input class="in-in" data-a="bcap" maxlength="400" value="${esc(i.cap || "")}" placeholder="No caption" aria-label="Caption"></div>`;
    } else {
      body = `<div class="in-sec"><p class="in-t">Name</p><input class="in-in" data-a="blabel" maxlength="60" value="${esc(i.label || "")}" placeholder="Box" aria-label="Name"><p class="in-s">A space kept for something to come (weather, a notice…). Change it to a text or photo box below.</p>
        <div class="addrow"><button class="mini" data-a="btype=text">Make it a text box</button><button class="mini" data-a="btype=photo">Make it a photo box</button></div></div>`;
    }
    return `<div class="in-h"><p class="in-k">${NAME[i.type] || "Box"}</p><h3>${esc(i.title || i.label || NAME[i.type] || "Box")}</h3><p class="in-s">Added by hand on page ${pg.n}</p></div>
      ${body}${sizeSec(i, false)}
      <div class="in-sec"><p class="in-t">Look</p><label class="sw"><input type="checkbox" data-a="bborder" ${i.border ? "checked" : ""}> Border</label><label class="sw"><input type="checkbox" data-a="bshade" ${i.shade ? "checked" : ""}> Grey background</label></div>
      <div class="in-act"><button class="mini" data-a="delbox">Delete this box</button></div>`;
  }

  /** The story's controls on a real issue, like InDesign's. A click on one part of the story (headline, standfirst,
      byline, photo, caption, text) shows only that part's controls, with its own type settings for this story. */
  function inspectorReal(pg, i, f, pr) {
    const pct = Math.min(130, Math.round((f.words / Math.max(1, f.cap)) * 100));
    const pages = D.pages.filter(p => p.n !== pg.n && freeAreas(p).length).map(p => `<option value="${p.n}">Page ${p.n}</option>`).join("");
    const k = f.fr.findIndex(x => x.i === i);
    const seg = (key, opts, cur) => `<div class="seg sm">${opts.map(([v, l]) => `<button data-a="${key}=${v}" ${cur === v ? 'aria-pressed="true"' : ""}>${l}</button>`).join("")}</div>`;
    const media = f.st.media || [];
    const P_ = partOn();
    const S = {
      fit: () => `<div class="in-sec"><p class="in-t">Copy fit</p>
        <div class="meter ${f.fit}"><i style="width:${Math.min(100, pct)}%"></i></div>
        <p class="fitline ${f.fit}">${f.fit === "fits" ? "Fits" : f.fit === "over" ? `${f.diff} words don't fit (overset)` : `About ${-f.diff} words of space left`}<span>${f.cap} of ${f.words} words set</span></p>
        <div class="fixes"><button class="mini" data-a="fitframe" title="Make the frame exactly as tall as its text (or double-click its bottom handle)">Fit frame to text</button><button class="mini tog" data-a="autofit" aria-pressed="${!!i.autofit}" title="The frame grows and shrinks with its text">Always fit</button></div>
        ${f.fit === "over" ? `<div class="fixes"><button class="mini" data-a="h+">Taller frame</button><button class="mini" data-a="ph-" ${!f.pc ? "disabled" : ""}>Smaller photo</button><button class="mini" data-a="head-">Smaller headline</button><button class="mini" data-a="cont" title="Flow the words that don't fit onto the next pages with room">Continue on next pages</button><button class="mini" data-a="trim" title="Keep the whole paragraphs that fit; end with “Lire la suite sur notre site web.” (print only)">Trim to fit</button></div>` : f.fit === "short" ? `<div class="fixes"><button class="mini" data-a="h-">Shorter frame</button><button class="mini" data-a="ph+" ${!f.pc ? "disabled" : ""}>Bigger photo</button><button class="mini" data-a="head+">Bigger headline</button></div>` : ""}
      </div>`,
      frame: () => `<div class="in-sec"><p class="in-t">Frame</p>
        <div class="row2"><span>Width</span><span class="step"><button data-a="w-">−</button><b>${i.w} page col${i.w > 1 ? "s" : ""}</b><button data-a="w+">+</button></span></div>
        <div class="row2"><span>Height</span><span class="step"><button data-a="h-">−</button><b>${(i.h / 14).toFixed(1)} in</b><button data-a="h+">+</button></span></div>
        <div class="row2"><span>Position</span><b>col ${i.t + 1} · ${(i.y / 14).toFixed(1)} in from top</b></div>
        <p class="in-s">Make it narrower or shorter to free space for another article or an ad.</p></div>`,
      head: () => `<div class="in-sec"><p class="in-t">Headline</p>
        <input class="in-in" data-a="headtext" maxlength="200" value="${esc(pr.headText || "")}" placeholder="${esc(f.st.title)}" aria-label="Headline for print">
        <div class="row2"><span>Size</span><span class="step"><button data-a="head-">−</button><b>${Math.round(f.size * 10) / 10} pt</b><button data-a="head+">+</button></span></div>
        <div class="row2"><span>Align</span>${seg("align", [["left", "Left"], ["center", "Centre"], ["right", "Right"]], f.align)}</div>
        <p class="in-s">${f.hl} line${f.hl > 1 ? "s" : ""} · empty box: the article's title</p></div>`,
      under: () => `<div class="in-sec"><p class="in-t">Under the headline</p>
        <label class="sw"><input type="checkbox" data-a="deck" ${pr.deck === false ? "" : "checked"} ${f.st.deck ? "" : "disabled"}> Standfirst${f.st.deck ? "" : " (the article has none)"}</label>
        <label class="sw"><input type="checkbox" data-a="byline" ${f.byOn ? "checked" : ""}> Byline</label></div>`,
      photo: () => f.st.photos ? `<div class="in-sec"><p class="in-t">Photo <label class="sw"><input type="checkbox" data-a="nophoto" ${pr.noPhoto ? "" : "checked"}> Show</label></p>
        ${pr.noPhoto ? "" : `${media.length > 1 ? `<div class="row2"><span>Photo</span><select class="in-sel" data-a="photo">${media.map((m, n) => `<option value="${n}" ${(pr.photo || 0) === n ? "selected" : ""}>${n + 1}. ${esc((m.caption || "Photo").slice(0, 40))}</option>`).join("")}</select></div>` : ""}
        <div class="row2"><span>Width</span><div class="seg sm">${[1, 2, 3, 4, 5].filter(n => n <= f.fr[0].i.w).map(n => `<button data-a="pc=${n}" ${f.pc === n ? 'aria-pressed="true"' : ""}>${n} col</button>`).join("")}</div></div>
        <div class="row2"><span>Height</span><input type="range" data-a="ph" min="${f.minH}" max="${f.maxH}" value="${Math.round(f.photoH)}"></div>
        <div class="row2"><span></span><button class="link" data-a="phauto" ${f.auto ? "disabled" : ""}>${f.auto ? "Sized to the picture and the text" : "Back to auto size"}</button></div>
        <div class="row2"><span>Fit</span>${seg("fitmode", [["fill", "Fill frame"], ["fit", "Whole photo"]], pr.fitMode === "fit" ? "fit" : "fill")}</div>
        ${pr.fitMode === "fit" ? "" : `<div class="row2"><span>Crop</span>${seg("crop", [["top", "Top"], ["center", "Centre"], ["bottom", "Bottom"]], pr.crop || "center")}</div>
        <div class="row2"><span>Picture</span><button class="mini${pan === i.id ? " on" : ""}" data-a="pan">${pan === i.id ? "Done" : "Move inside frame"}</button></div>
        <div class="row2"><span>Zoom</span><div class="seg sm"><button data-a="pz-" ${(pr.pz || 1) <= 1 ? "disabled" : ""}>−</button><button disabled>${Math.round((pr.pz || 1) * 100)}%</button><button data-a="pz+" ${(pr.pz || 1) >= 4 ? "disabled" : ""}>+</button></div></div>`}
        <div class="row2"><span>Place</span>${seg("phpos", [["above", "Above headline"], ["below", "Below"]], f.phAbove ? "above" : "below")}</div>
        <p class="in-s">${pg.colour ? "Colour page" : "Black & white page: printed in grey"}${P_ === "photo" ? "" : ""}</p>`}</div>` : `<div class="in-sec"><p class="in-t">Photo</p><p class="in-s">This article has no photo.</p></div>`,
      cap: () => `<div class="in-sec"><p class="in-t">Caption</p>
        <label class="sw"><input type="checkbox" data-a="capshow" ${f.capOn ? "checked" : ""}> Show caption</label>
        ${f.capOn ? `<input class="in-in" data-a="captext" maxlength="400" value="${esc(pr.capText || "")}" placeholder="${esc(f.capText)}" aria-label="Caption for print">` : ""}</div>`,
      flow: () => `<div class="in-sec"><p class="in-t">Text flow</p>
        ${f.fit === "over" ? `<button class="mini" data-a="cont">Continue on next pages</button><p class="in-s">Flows the ${f.diff} words that don't fit into the empty space of the next pages. Or choose one page:</p>` : ""}
        <div class="row2"><span>Continue on</span><select data-a="contpage"><option value="">Choose a page…</option>${pages}</select></div>
        ${f.fr.length > 1 && k > 0 ? '<button class="mini" data-a="unthread">Remove this frame</button>' : ""}
        <p class="in-s">To change the words, change the article.</p></div>`,
      // This story's own type for one part; empty = the paper style
      type: (key, label, noLead) => {
        const own = (pr.sty || {})[key] || {}, st = f.SS[key];
        return `<div class="in-sec"><p class="in-t">${label} type <span class="in-s">${Object.keys(own).length ? "this story only" : "paper style"}</span></p>
        <div class="row2"><span>Font</span><select class="in-sel" data-a="psty" data-k="${key}.font">${Object.keys(FONT_CSS).map(x => `<option value="${x}" ${st.font === x ? "selected" : ""}>${FONT_LABEL(x)}</option>`).join("")}</select></div>
        ${key === "head" ? "" : `<div class="row2"><span>Size / leading</span><span class="pair"><input class="in-num" type="number" step="0.5" data-a="psty" data-k="${key}.size" value="${st.size}" aria-label="Size">${noLead ? "" : `<input class="in-num" type="number" step="0.5" data-a="psty" data-k="${key}.lead" value="${st.lead}" aria-label="Leading">`}</span></div>`}
        <div class="row2"><span>Style</span><span class="pair"><label class="sw"><input type="checkbox" data-a="psty" data-k="${key}.bold" ${st.bold ? "checked" : ""}> Bold</label><label class="sw"><input type="checkbox" data-a="psty" data-k="${key}.italic" ${st.italic ? "checked" : ""}> Italic</label></span></div>
        ${Object.keys(own).length ? `<button class="link" data-a="pstyreset=${key}">Back to the paper style</button>` : ""}</div>`;
      },
    };
    const PARTS = [["head", "Headline"], ["deck", "Standfirst", !!f.deck], ["by", "Byline", f.byOn], ["photo", "Photo", !!f.st.photos], ["cap", "Caption", !!(f.pc && f.capOn)], ["text", "Text"]].filter(x => x[2] !== false);
    const partsBar = `<div class="in-sec parts"><p class="in-t">Parts of this story</p><div class="partbar">${PARTS.map(([v, l]) => `<button data-a="part=${v}" ${P_ === v ? 'aria-pressed="true"' : ""}>${l}</button>`).join("")}</div><p class="in-s">Or grab the part on the page: drag it to move it, double-click it to change its words. Drag the text to move the whole story.</p></div>`;
    const head = `<div class="in-h"><p class="in-k">Story${f.fr.length > 1 ? ` · frame ${k + 1} of ${f.fr.length}` : ""}</p><h3>${esc(f.title)}</h3><p class="in-s">${esc(f.st.author)} · ${f.st.words} words · ${f.st.photos} photo${f.st.photos === 1 ? "" : "s"}</p></div>`;
    if (P_) {
      const NAME = { head: "Headline", deck: "Standfirst", by: "Byline", photo: "Photo", cap: "Caption", text: "Body text" };
      const body = {
        head: () => S.head() + S.type("head", "Headline"),
        deck: () => `<div class="in-sec"><p class="in-t">Standfirst</p><label class="sw"><input type="checkbox" data-a="deck" ${pr.deck === false ? "" : "checked"}> Show standfirst</label><div class="row2"><span>Align</span>${seg("align", [["left", "Left"], ["center", "Centre"], ["right", "Right"]], f.align)}</div><p class="in-s">The article's summary. To change the words, change the article.</p></div>` + S.type("deck", "Standfirst"),
        by: () => `<div class="in-sec"><p class="in-t">Byline</p><label class="sw"><input type="checkbox" data-a="byline" ${f.byOn ? "checked" : ""}> Show byline</label></div>` + S.type("byline", "Byline", true),
        photo: () => S.photo() + (f.pc ? S.cap() : ""),
        cap: () => S.cap() + S.type("caption", "Caption"),
        text: () => S.fit() + colsSec(i, `This frame is ${i.w} page column${i.w > 1 ? "s" : ""} wide; set how many text columns it holds.`) + S.flow() + S.type("body", "Body text") + S.frame(),
      }[P_];
      const moved = pr.pos && pr.pos[P_];
      const how = P_ === "text" ? "Double-click the text to change the words for print." : P_ === "photo" ? "Drag the photo to move it; pull its handles to resize it. The text flows around it." : "Drag it to move it. Side handles change its width; the round corner handles make the type bigger or smaller. Double-click it to change the words.";
      const placeSec = P_ === "text" ? "" : `<div class="in-sec"><p class="in-t">On the page</p><p class="in-s">${how}</p>${moved ? `<button class="mini" data-a="posreset=${P_}">Back to its automatic place</button>` : ""}</div>`;
      const textSec = P_ === "text" ? `<div class="in-sec"><p class="in-t">Text for print</p><textarea class="in-in in-ta" data-a="bodytext" rows="10" maxlength="60000" aria-label="Text for print">${esc(pr.bodyText != null ? pr.bodyText : f.st.text)}</textarea>
        <p class="in-s">${pr.bodyText != null ? "Changed for print; the article online is unchanged." : "Changes here are for print only; the article online is unchanged."} A blank line starts a new paragraph.</p>${pr.bodyText != null ? '<button class="mini" data-a="bodyreset">Back to the article\'s text</button>' : ""}</div>` : "";
      return `<div class="in-h"><p class="in-k"><button class="link" data-a="part=">← Whole story</button></p><h3>${NAME[P_]}</h3><p class="in-s">${esc(f.title)}</p></div>${partsBar}${placeSec}${textSec}${body ? body() : ""}${P_ === "text" ? "" : S.frame()}`;
    }
    return `${head}
      ${partsBar}${f.moved ? `<div class="in-sec"><p class="in-s">Some parts were moved by hand.</p><button class="mini" data-a="posreset=all">Put every part back in its automatic place</button></div>` : ""}
      ${S.fit()}${S.frame()}${colsSec(i, `This frame is ${i.w} page column${i.w > 1 ? "s" : ""} wide; set how many text columns it holds.`)}${S.head()}${S.under()}${S.photo()}${f.st.photos && !pr.noPhoto ? S.cap() : ""}${S.flow()}
      <div class="in-act"><button class="mini" data-a="inbox">Send back to inbox</button></div>`;
  }
  const FONT_LABEL = k => ({ serif: "Source Serif 4", caslon: "Libre Caslon Display", bookman: "Bookman", georgia: "Georgia", sans: "Archivo" })[k] || k;

  function topbar() {
    const X = P(), S = X.S, n = allIssues();
    return `<div class="ed-top">
      <button class="tb back" data-a="back" title="Back to the edition">${R() ? "← Edition" : "←"}</button>
      <div class="tb-paper"><img src="${D.issue.paper.logo}" alt="${D.issue.paper.name}"><span>${R() ? R().dayShort(D.issue.paper.date) : "17 déc. 2026"}</span></div>${R() && P().designOf(D.issue.paper.id).provisional ? '<span class="tb-prov" title="This paper\'s own InDesign files have not come yet: pages use Le Métropolitain\'s design.">Provisional design</span>' : ""}
      <span class="tb-sep"></span>
      <button class="tb" data-a="undo" title="Undo (⌘Z)" ${undo.length ? "" : "disabled"}>↶</button><button class="tb" data-a="redo" title="Redo (⇧⌘Z)" ${redo.length ? "" : "disabled"}>↷</button>
      <span class="tb-sep"></span>
      <button class="tb" data-a="z-" title="Zoom out">−</button><button class="tb zoom" data-a="zfit" title="Fit page">${Math.round(zoom * 100)}%</button><button class="tb" data-a="z+" title="Zoom in">+</button>
      <span class="tb-sep"></span>
      <button class="tb tog" data-a="guides" aria-pressed="${guides}" title="Margins and columns (G)">Guides</button>
      <button class="tb tog" data-a="baseline" aria-pressed="${baseline}" title="12 pt baseline grid">Baseline</button>
      <button class="tb tog" data-a="preview" aria-pressed="${preview}" title="Preview as printed (W)">Preview</button>
      <span class="tb-sep"></span>
      <span class="tb-lab">Version</span><div class="seg dark">${["a", "b", "c"].map((v, k) => `<button data-a="ver=${k}" ${S.version === k ? 'aria-pressed="true"' : ""}>${v}</button>`).join("")}</div>
      <button class="tb tog" data-a="plate" aria-pressed="${S.plate}" title="Colour plate on pages 1, ${D.pages.length / 2}, ${D.pages.length / 2 + 1}, ${D.pages.length}">Colour plate</button>
      <span class="tb-grow"></span>
      <button class="tb issues${n ? "" : " zero"}" data-a="nextissue" title="Go to the next problem">${n ? `${n} to fix` : "No problems"}</button>
      <button class="tb" data-a="approve">${page().approved ? "Approved ✓" : "Approve page"}</button>
      ${R() && R().versions.length ? `<select class="tb" data-a="history" aria-label="Open an earlier save"><option value="">History</option>${R().versions.map(v => `<option value="${v.rev}">Version ${v.rev} · ${esc(v.savedBy)} · ${R().when(v.savedAt)}${v.rev === R().rev ? " (current)" : ""}</option>`).join("")}</select>` : ""}
      ${R() ? `<button class="tb" data-a="pdf" title="A PDF of every page at newspaper size (11 × 15 in), for the printer">Export PDF</button>` : ""}
      ${R() && RO() ? `<span class="tb-ro" title="${R().released ? "Sent to the printer: the pages are locked" : "You can look at the pages and export the PDF"}">${R().released ? "Sent to the printer · locked" : "View only"}</span>` : R() ? `<button class="tb primary" data-a="save" title="Save these pages for everyone (⌘S)" ${R().saving ? "disabled" : ""}>${R().saving ? "Saving…" : R().dirty || !R().rev ? "Save pages" : "Saved"}</button>` : `<button class="tb primary" data-a="export">Send to printer</button>`}
    </div>`;
  }

  function statusbar() {
    const [, i] = sel ? itemById(sel) : [null, null];
    const approved = D.pages.filter(p => p.approved).length;
    return `<div class="ed-status"><span>Page ${pageN} of ${D.pages.length}</span><span>${page().colour ? "Colour" : "Black & white"}</span><span>Snap to columns and agate lines</span>
      <span>${i ? (i.kind === "frame" ? `Story frame · ${i.w} col × ${(i.h / 14).toFixed(2)} in` : i.kind === "ad" ? `Ad · ${i.w} col × ${(i.h / 14).toFixed(2)} in` : "Weekly feature") : "Nothing selected"}</span>
      <span class="grow"></span><span>${approved} of ${D.pages.length} pages approved</span>${R() ? `<span>${R().saving ? "Saving…" : R().dirty ? "Unsaved changes" : R().savedAt ? `Version ${R().rev}, saved by ${esc(R().savedBy)}, ${R().when(R().savedAt)}` : "Not saved yet"}</span>` : '<span class="sample">Sample data</span>'}</div>`;
  }

  let root = null;
  function render() {
    K = P().K; tx = P().tx; tw = P().tw; ay = P().ay;
    const wait = P().realWaiting(); if (wait) return wait;
    ensureDoc();
    if (D) { settleFresh(); useGrid(page()); }
    if (!RO()) autoFitPage(page());
    return `<div class="ed${RO() ? " ro" : ""}" id="ed">${topbar()}<div class="ed-body"><aside class="ed-left">${leftPanel()}</aside>
      <div class="ed-canvas" id="ed-canvas"><div class="ed-stage" id="ed-stage">${pageHTML(page())}</div></div>
      <aside class="ed-right" id="t-inspector">${inspector()}</aside></div>${statusbar()}${exporting ? exportWindow() : ""}${clearing ? clearWindow() : ""}${resizing ? resizeWindow() : ""}</div>`;
  }
  /** A story just placed (automatic layout, template, Add to this page) gets a frame as tall as its text, when the text
      is shorter than the space it was given; the next frames of a story are left as they are. */
  /** An article alone on its page: the photo width that leaves the least of the page empty, with every word on it. */
  function soloPhoto(sid) {
    const f0 = fitStory(sid); if (!f0 || !f0.real || !f0.pc) return;
    const pr = (D.params[sid] = D.params[sid] || {}); if (pr.pc) return;
    let best = null;
    for (let pc = f0.fr[0].i.w; pc >= 2; pc--) { pr.pc = pc; const f = fitStory(sid); if (f.fit !== "over" && (!best || f.flow.empty < best.empty)) best = { pc, empty: f.flow.empty }; }
    if (best) pr.pc = best.pc; else delete pr.pc;
  }
  function settleFresh() {
    for (const pg of D.pages) for (const i of pg.items) {
      if (!i.fresh) continue;
      delete i.fresh;
      if (i.solo) { delete i.solo; soloPhoto(i.sid); }
      const fr = framesOf(i.sid), f = fr.length && fitStory(i.sid);
      if (f && f.real && f.fit === "short" && fr[fr.length - 1].i === i) fitToText(pg, i, true);
    }
  }
  function rerender() {
    const el = document.getElementById("ed"); if (!el) return;
    const lost = D.pages.filter(p => p.approved && blockers(p).length);
    if (lost.length) { lost.forEach(p => (p.approved = false)); if (R()) R().dirty = true; window.BOToast(`Approval taken off page${lost.length > 1 ? "s" : ""} ${lost.map(p => p.n).join(", ")}: ${blockers(lost[0])[0].text}.`); }
    // Redrawn while someone types in a box (a font loaded, the window changed size): keep the words and the cursor
    const ty = typing, at = ty && ty.caret(); if (ty) ty.close();
    const sc = document.getElementById("ed-canvas"), st = sc ? [sc.scrollLeft, sc.scrollTop] : [0, 0];
    const lp = el.querySelector(".ed-pages, .ed-inbox"), lst = lp ? lp.scrollTop : 0;
    el.outerHTML = render();
    mount();
    const sc2 = document.getElementById("ed-canvas"); if (sc2) { sc2.scrollLeft = st[0]; sc2.scrollTop = st[1]; }
    const lp2 = document.querySelector(".ed-pages, .ed-inbox"); if (lp2) lp2.scrollTop = lst;
    if (ty && sel === ty.id) typeInBox(ty.id, at);
  }
  function fitZoom() {
    const c = document.getElementById("ed-canvas"); if (!c) return;
    zoom = Math.max(0.3, Math.min((c.clientHeight - 48) / K.PAGE_H, (c.clientWidth - 48) / K.PAGE_W));
  }
  function sizeStage() {
    const st = document.getElementById("ed-stage"); if (!st) return;
    st.style.width = K.PAGE_W * zoom + "px"; st.style.height = K.PAGE_H * zoom + "px";
  }

  // ---------- Interaction ----------
  let drag = null;
  function mount() {
    root = document.getElementById("ed"); if (!root) return;
    if (!zoom) { fitZoom(); rerender(); return; }
    sizeStage();
    const sheet = root.querySelector("#ed-stage .sheet");
    drawThumbs();
    sheet.addEventListener("pointerdown", onDown);
    sheet.addEventListener("dragover", e => { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; });
    sheet.addEventListener("drop", onDrop);
    root.querySelectorAll("[draggable=true]").forEach(n => n.addEventListener("dragstart", e => e.dataTransfer.setData("text/plain", n.dataset.drag)));
    root.addEventListener("click", onClick);
    root.addEventListener("input", onInput);
    root.addEventListener("change", onChange);
  }
  const toPt = e => { const r = root.querySelector("#ed-stage .sheet").getBoundingClientRect(); return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom]; };
  function onDown(e) {
    if (e.target.closest(".bx-edit, .ph-pick")) return; // typing in a box, or its photo button
    if (typing) typing.close();
    const it = e.target.closest(".it"); const hd = e.target.closest("[data-h]");
    const sp = !it && !RO() && e.target.closest("[data-space]");
    if (sp) { target = spaces[+sp.dataset.space] ? { ...spaces[+sp.dataset.space], at: +sp.dataset.k } : null; sel = null; pan = null; part = null; stylesOpen = false; rerender(); return; }
    if (!it) { if (sel || pan || target) { sel = null; pan = null; target = null; rerender(); } return; }
    if (RO()) return; // view only: nothing moves
    if (pan && pan !== it.dataset.id) pan = null;
    // Moving the picture inside its frame (after a double-click on the photo, or "Move inside frame")
    if (pan === it.dataset.id) { const phEl = e.target.closest(".ph.real"); if (phEl) { const [, pi] = itemById(pan); return startPan(e, pi, phEl); } }
    if (e.target.closest('[contenteditable="true"]')) return; // typing in a part
    const id = it.dataset.id; const [pg, i] = itemById(id);
    if (!i) return;
    useGrid(pg);
    const prevDown = lastDown;
    // Page headers: selected and changed in the panel, never moved
    if (i.kind === "header") { if (sel !== id) { sel = id; part = null; rerender(); } return; }
    // A story's parts: a click selects one; drag the selected part to move it, its handles to resize it;
    // a double-click edits its words
    const pdh = e.target.closest("[data-ph]");
    if (pdh && sel === id && partOn()) return startPartDrag(e, i, partOn(), pdh.dataset.ph);
    const pe = !hd && !preview && e.target.closest("[data-part]");
    const newPart = pe ? pe.dataset.part : null;
    // Every part of a story (headline, standfirst, byline, photo, caption) is grabbed directly: press and drag moves
    // that part, even when it was not selected yet. The text is the story's body: dragging it moves the whole story.
    if (i.kind === "frame" && newPart) {
      const dbl = sel === id && partOn() === newPart && lastDown && lastDown.id === id && lastDown.part === newPart && Date.now() - lastDown.t < 450;
      lastDown = { id, part: newPart, t: Date.now() };
      if (dbl && newPart === "photo") { lastDown = null; e.preventDefault(); return act("pan"); }
      if (dbl) { lastDown = null; e.preventDefault(); return beginEdit(i, newPart); }
      if (newPart !== "text") { sel = id; part = newPart; partFor = id; return startPartDrag(e, i, newPart, null); }
    } else lastDown = { id, part: newPart, t: Date.now() };
    if (i.kind === "frame" && (newPart !== partOn() || sel !== id)) { part = newPart; partFor = id; }
    // A photo box: a double-click moves its picture inside it
    if (i.kind === "box" && i.type === "photo" && !hd && sel === id && prevDown && prevDown.id === id && Date.now() - prevDown.t < 450 && e.target.closest(".ph.real")) { lastDown = null; e.preventDefault(); return act("pan"); }
    // A double-click on a frame's bottom handle fits the frame to its text (as in InDesign)
    if (hd && sel === id && /s/.test(hd.dataset.h) && lastHd && lastHd.id === id && Date.now() - lastHd.t < 450) { lastHd = null; e.preventDefault(); return act("fitframe"); }
    if (hd) lastHd = { id, t: Date.now() };
    if (sel !== id) { sel = id; rerender(); if (!hd) startDrag(e, pg, i, null); return; }
    if (hd) delete i.autofit; // resized by hand: it stops following its text
    startDrag(e, pg, i, hd ? hd.dataset.h : null);
  }
  let lastDown = null, lastHd = null;
  /** Makes a story frame or a text box exactly as tall as its text: the smallest height with nothing overset, as
      far as the page allows. A photo sized automatically keeps its present height. quiet: no undo step, no message. */
  function fitToText(pg, i, quiet) {
    const isBox = i.kind === "box";
    if (!(i.kind === "frame" || (isBox && i.type === "text"))) return false;
    useGrid(pg);
    if (!isBox) { const f = fitStory(i.sid); if (!f.real) return false; const pr = (D.params[i.sid] = D.params[i.sid] || {}); if (f.pc && f.auto && pr.ph == null && !(pr.pos && pr.pos.photo && pr.pos.photo.h)) pr.ph = Math.round(f.photoH); }
    const over = h => { const h0 = i.h; i.h = h; const o = isBox ? boxFit(i).flow.left > 0 : fitStory(i.sid).fit === "over"; i.h = h0; return o; };
    const h0 = i.h;
    // 12 rows is the smallest frame the page accepts (see fits)
    let max = Math.max(h0, 12); while (max < 400 && fits(pg, { ...i, h: max + 1 }, i.id)) max++;
    if (over(max)) { i.h = max; if (!quiet) window.BOToast(max > h0 ? "Made as tall as the page allows: some words still don't fit. Make it wider, the type smaller, or continue on another page." : "No room to make it taller here: make it wider, the type smaller, or continue on another page."); return i.h !== h0; }
    let lo = 12, hi = max; // smallest height with nothing overset
    while (lo < hi) { const mid = (lo + hi) >> 1; if (over(mid)) lo = mid + 1; else hi = mid; }
    i.h = lo;
    if (!quiet) window.BOToast(lo === h0 ? "The frame already fits its text." : "Frame fitted to its text.");
    return i.h !== h0;
  }
  /** Frames set to "Always fit" follow their text as it changes (once per state, so an unsolvable one is not retried). */
  const autoTried = new Map();
  function autoFitPage(pg) {
    for (const i of pg.items) {
      if (!i.autofit) continue;
      const sig = `${i.h}|${i.w}|${isBoxText(i) ? i.text : JSON.stringify(D.params[i.sid] || {})}|${JSON.stringify(styles())}`;
      if (autoTried.get(i.id) === sig) continue;
      fitToText(pg, i, true);
      autoTried.set(i.id, `${i.h}|${i.w}|${isBoxText(i) ? i.text : JSON.stringify(D.params[i.sid] || {})}|${JSON.stringify(styles())}`);
    }
  }
  const isBoxText = i => i.kind === "box";
  /** Moves the picture inside its frame (its visible part), as InDesign's content grabber. */
  function startPan(e, i, el) {
    e.preventDefault(); e.stopPropagation();
    const img = el && el.querySelector("img"); if (!img || !img.naturalWidth) return;
    const t = i.kind === "box" ? i : (D.params[i.sid] = D.params[i.sid] || {});
    const fw = el.offsetWidth, fh = el.offsetHeight, z = t.pz || 1;
    const sc = Math.max(fw / img.naturalWidth, fh / img.naturalHeight) * z;
    const ox = img.naturalWidth * sc - fw, oy = img.naturalHeight * sc - fh;
    const [px0, py0] = cropOf(t.crop).split(" ").map(parseFloat);
    const x0 = e.clientX, y0 = e.clientY, before = snapshot();
    let moved = false, raf = 0;
    const mv = ev => {
      const dx = (ev.clientX - x0) / zoom, dy = (ev.clientY - y0) / zoom;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 2) return;
      moved = true;
      const px = ox > 0.5 ? Math.max(0, Math.min(100, px0 - (dx / ox) * 100)) : px0, py = oy > 0.5 ? Math.max(0, Math.min(100, py0 - (dy / oy) * 100)) : py0;
      t.crop = `${Math.round(px)}% ${Math.round(py)}%`;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; rerender(); });
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", () => { window.removeEventListener("pointermove", mv); if (moved) pushUndo(before); rerender(); }, { once: true });
  }
  /** Moves or resizes one part of a story inside its frame; it snaps to the column edges. */
  function startPartDrag(e, i, which, hdl) {
    e.preventDefault(); e.stopPropagation();
    const pg = itemById(i.id)[0]; useGrid(pg);
    const f = fitStory(i.sid), r0 = f.rects[which]; if (!r0) return;
    const [x0, y0] = toPt(e), before = snapshot(), W = f.W, H = f.Hpt;
    const snap = v => { for (const s2 of f.snapX) if (Math.abs(v - s2) < 7) return s2; return v; };
    let raf = 0, moved = false;
    // The part's type size when the drag began, and its leading as a share of it (for corner scaling)
    const key0 = { head: "head", deck: "deck", by: "byline", cap: "caption" }[which];
    const size0 = which === "head" ? f.size : key0 ? f.SS[key0].size : 0;
    const lead0r = key0 && which !== "head" ? f.SS[key0].lead / f.SS[key0].size : 1;
    const mv = ev => {
      const [x, y] = toPt(ev), dx = x - x0, dy = y - y0;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      moved = true;
      const r = { x: r0.x, y: r0.y, w: r0.w, h: r0.h };
      // A text part's corner: scale its type (and its width with it), from the size it had when the drag began
      if (hdl && hdl.length === 2 && which !== "photo") {
        const grow = hdl.includes("e") ? dx : -dx, k = Math.max(0.3, Math.min(4, (r0.w + grow) / r0.w));
        const pr = (D.params[i.sid] = D.params[i.sid] || {}), pos = (pr.pos = pr.pos || {});
        const size = Math.max(6, Math.min(140, Math.round(size0 * k * 2) / 2));
        if (which === "head") pr.head = size;
        else { const o = ((pr.sty = pr.sty || {})[key0] = { ...((pr.sty || {})[key0] || {}) }); o.size = size; o.lead = Math.round(size * lead0r * 10) / 10; }
        const w = Math.max(30, Math.min(W, Math.round(r0.w * k)));
        pos[which] = { x: Math.round(hdl.includes("w") ? Math.max(0, r0.x + r0.w - w) : Math.min(r0.x, W - w)), y: r0.y, w };
        if (!raf) raf = requestAnimationFrame(() => { raf = 0; rerender(); });
        return;
      }
      if (!hdl) {
        r.x = snap(r0.x + dx); if (r.x === r0.x + dx) { const e2 = snap(r0.x + dx + r0.w); r.x = e2 - r0.w; }
        r.y = Math.round(r0.y + dy);
      } else {
        if (hdl.includes("e")) r.w = snap(r0.x + r0.w + dx) - r0.x;
        if (hdl.includes("w")) { const nx = snap(r0.x + dx); r.w = r0.w + (r0.x - nx); r.x = nx; }
        if (hdl.includes("s")) r.h = Math.round(r0.h + dy);
      }
      r.w = Math.max(30, Math.min(W, r.w)); r.x = Math.max(0, Math.min(W - r.w, r.x)); r.y = Math.max(0, Math.min(H - 12, r.y));
      const pr = (D.params[i.sid] = D.params[i.sid] || {}), pos = (pr.pos = pr.pos || {});
      pos[which] = which === "photo" ? { x: Math.round(r.x), y: r.y, w: Math.round(r.w), h: Math.max(30, Math.min(H - r.y, r.h)) } : { x: Math.round(r.x), y: r.y, w: Math.round(r.w) };
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; rerender(); });
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", () => { window.removeEventListener("pointermove", mv); if (moved) pushUndo(before); rerender(); }, { once: true });
  }
  /** Types over a headline, standfirst, byline or caption on the page (for print only; the article is unchanged).
      Enter or a click elsewhere keeps the words, Esc cancels. The body text opens its editor in the panel. */
  function beginEdit(i, which) {
    if (which === "text" || which === "photo") {
      part = which; partFor = sel; rerender();
      const ta = document.querySelector('[data-a="bodytext"]'); if (ta) { ta.focus(); ta.scrollIntoView({ block: "center" }); }
      return;
    }
    const el = document.querySelector(`.ed-stage [data-id="${i.id}"] [data-part="${which}"]`); if (!el) return;
    el.querySelectorAll(".pd").forEach(n => n.remove());
    const pr = (D.params[i.sid] = D.params[i.sid] || {}), key = { head: "headText", deck: "deckText", by: "byText", cap: "capText" }[which];
    const before = snapshot(), orig = el.innerText.replace(/\s+/g, " ").trim();
    el.contentEditable = "true"; el.spellcheck = true; el.setAttribute("lang", "fr"); el.classList.add("editing");
    el.focus();
    const rg = document.createRange(); rg.selectNodeContents(el); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(rg);
    let done = false;
    const finish = keep => {
      if (done) return; done = true;
      const v = el.innerText.replace(/\s+/g, " ").trim();
      if (keep && v !== orig) { pushUndo(before); if (v) pr[key] = v.slice(0, which === "cap" ? 400 : 300); else delete pr[key]; }
      rerender();
    };
    el.addEventListener("keydown", ev => { ev.stopPropagation(); if (ev.key === "Enter") { ev.preventDefault(); finish(true); } else if (ev.key === "Escape") { ev.preventDefault(); finish(false); } });
    el.addEventListener("blur", () => finish(true), { once: true });
    window.BOToast("Type the new words, then press Enter. Esc cancels.");
  }
  // ---------- Typing in a text box, on the page ----------
  let typing = null, held = false; // the box being typed in; whether a mouse button is down
  document.addEventListener("pointerdown", () => { held = true; }, true);
  ["pointerup", "pointercancel"].forEach(n => document.addEventListener(n, () => { held = false; }, true));
  /** Opens the box for typing where it stands. A click elsewhere or Esc keeps the words (⌘Z undoes them). */
  function typeInBox(id, at) {
    if (RO()) return;
    if (preview) { preview = false; rerender(); } // Preview only looks: typing goes back to the working view
    const [pg, i] = itemById(id), el = i && document.querySelector(`.ed-stage [data-id="${id}"]`);
    if (!el) return;
    const b = inGrid(pg, () => boxFit(i)), ta = document.createElement("textarea");
    ta.className = "bx-edit"; ta.maxLength = 20000; ta.lang = "fr"; ta.spellcheck = true; ta.value = i.text || "";
    ta.placeholder = "Type or paste the text. A blank line starts a new paragraph."; ta.setAttribute("aria-label", "Text of this box");
    ta.style.cssText = `left:${b.pad}px;top:${b.pad + b.tH}px;width:${b.W - 2 * b.pad}px;height:${Math.max(24, b.H - 2 * b.pad - b.tH)}px;${cssOf(b.st).replace(/"/g, "'")}`;
    let before = snapshot(), was = i.text || "";
    const store = () => {
      const v = ta.value.replace(/\r/g, "");
      if (v === was) return;
      pushUndo(before); if (v.trim()) i.text = v; else delete i.text;
      was = v; before = snapshot(); if (window.BOType) window.BOType.reset();
    };
    const me = (typing = { id, store, caret: () => [ta.selectionStart, ta.selectionEnd], close: () => { if (typing === me) { typing = null; store(); } } });
    ta.addEventListener("keydown", ev => { ev.stopPropagation(); if (ev.key === "Escape") { ev.preventDefault(); me.close(); rerender(); } });
    ta.addEventListener("input", () => { if (R()) R().dirty = true; });
    // Redraw only after the click that ended the typing has reached its button
    ta.addEventListener("blur", () => {
      if (typing !== me) return;
      me.close();
      const go = () => { if (ta.isConnected) rerender(); };
      if (held) window.addEventListener("pointerup", () => setTimeout(go, 0), { once: true }); else go();
    });
    el.classList.add("typing"); el.appendChild(ta); ta.focus({ preventScroll: true });
    if (at) ta.setSelectionRange(at[0], at[1]); else ta.setSelectionRange(ta.value.length, ta.value.length);
  }
  function startPhotoDrag(e, i) {
    e.preventDefault(); e.stopPropagation();
    const f = fitStory(i.sid), y0 = toPt(e)[1], h0 = f.photoH, before = snapshot();
    let raf = 0, moved = false;
    const mv = ev => {
      const pr = (D.params[i.sid] = D.params[i.sid] || {});
      pr.ph = Math.max(f.minH, Math.min(f.maxH, Math.round(h0 + (toPt(ev)[1] - y0)))); moved = true;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; rerender(); });
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", () => { window.removeEventListener("pointermove", mv); if (moved) pushUndo(before); rerender(); }, { once: true });
  }
  function startDrag(e, pg, i, h) {
    if (i.kind === "header") return;
    e.preventDefault();
    const [x0, y0] = toPt(e);
    drag = { pg, i, h, x0, y0, orig: { ...i }, before: snapshot(), moved: false };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
  }
  function onMove(e) {
    if (!drag) return;
    useGrid(drag.pg);
    const [x, y] = toPt(e), dxp = x - drag.x0, dyp = y - drag.y0;
    // A hand rarely clicks without moving a little: under 6 screen pixels it is a click, not a drag
    if (!drag.h && !drag.moved && Math.hypot(dxp, dyp) * zoom < 6) return;
    const o = drag.orig, i = drag.i, isF = onText(i), fx = i.kind === "fixed" || i.kind === "mast";
    // Frames and boxes snap to text columns; weekly features to ad columns; ads move by 2 ad cols (one text column)
    const colPt = isF ? K.TCOL_W + K.TGUT : fx ? (K.LIVE_W + K.TGUT) / K.COLS : (K.LIVE_W + K.TGUT) / K.COLS * 2;
    const dc = Math.round(dxp / colPt), dr = Math.round(dyp / K.AGATE);
    const cand = { ...o };
    if (!drag.h) { if (isF) cand.t = o.t + dc; else cand.x = o.x + dc * (fx ? 1 : 2); cand.y = o.y + dr; }
    else if (isF || fx) {
      const kx = isF ? "t" : "x";
      if (drag.h.includes("e")) cand.w = o.w + dc;
      if (drag.h.includes("w")) { cand[kx] = o[kx] + dc; cand.w = o.w - dc; }
      if (drag.h.includes("s")) cand.h = o.h + dr;
      if (drag.h.includes("n")) { cand.y = o.y + dr; cand.h = o.h - dr; }
    }
    const ok = cand.y >= K.HEADER_ROWS || drag.pg.n === 1 ? fits(drag.pg, cand, i.id) : false;
    const el = root.querySelector(`#ed-stage [data-id="${i.id}"]`);
    if (Math.abs(dxp) + Math.abs(dyp) > 3) drag.moved = true;
    if (ok) { Object.assign(i, cand); drag.last = { ...cand }; }
    if (el) {
      const X = P();
      el.style.left = (isF ? tx(i.t) : X.adX(i.x)) + "px"; el.style.top = K.LIVE_Y + i.y * K.AGATE + "px";
      el.style.width = (isF ? tw(i.w) : X.adW(i.w)) + "px"; el.style.height = i.h * K.AGATE - 6 + "px";
      el.classList.toggle("blocked", !ok);
    }
  }
  function onUp() {
    window.removeEventListener("pointermove", onMove);
    const d = drag;
    if (d && d.moved) pushUndo(d.before);
    drag = null; rerender();
    // A plain click on a text box: type in it, on the page
    if (d && !d.moved && !d.h && d.i.kind === "box" && d.i.type === "text") typeInBox(d.i.id);
  }
  function onDrop(e) {
    if (RO()) return;
    e.preventDefault();
    useGrid(page());
    const data = e.dataTransfer.getData("text/plain"); if (!data) return;
    const [kind, id] = data.split(":"); const [x, y] = toPt(e);
    const pg = page();
    const col = Math.max(0, Math.min(K.TCOLS - 1, Math.floor((x - K.LIVE_X) / (K.TCOL_W + K.TGUT))));
    const row = Math.max(K.HEADER_ROWS, Math.min(K.LINES - 1, Math.floor((y - K.LIVE_Y) / K.AGATE)));
    if (kind === "s") {
      // Dropped on an empty space: it fills that space, as a click would
      const over = e.target.closest && e.target.closest("[data-space]"), into = over && spaces[+over.dataset.space];
      if (into) { placeArticle(id, into); return rerender(); }
      const area = freeAreas(pg).find(a => a.t === col && row >= a.y && row < a.y + a.h);
      if (!area) return window.BOToast("No room there. Drop it on an empty area.");
      let w = 1; while (w < 3 && freeAreas(pg).some(a => a.t === col + w && a.y <= area.y && a.y + a.h >= area.y + area.h)) w++;
      commit();
      pg.items.push({ id: "f" + uid++, kind: "frame", sid: id, seq: D.seq++, t: col, w, y: area.y, h: area.h, fresh: 1 });
      D.inbox.stories = D.inbox.stories.filter(s => s !== id); sel = pg.items[pg.items.length - 1].id;
    } else {
      const a = adOf(id), shapes = P().SIZES[a.size];
      // A full-page ad takes the whole page, running header included: only on a page with nothing else on it
      if (isFullAd(a)) return putFull(id, pg);
      for (const [w, h] of shapes) {
        const x0 = Math.min(K.COLS - w, col * 2), cand = { kind: "ad", x: x0 - (x0 % 2), w, y: Math.min(K.LINES - h, row), h };
        if (fits(pg, cand)) { commit(); const it = { id: "a" + uid++, aid: id, ...cand }; pg.items.push(it); D.inbox.ads = D.inbox.ads.filter(s => s !== id); sel = it.id; rerender(); return; }
      }
      return window.BOToast("Not enough room for this ad there.");
    }
    rerender();
  }
  // ---------- Page templates (a real issue only: printlive.js loads them) ----------
  let tplPick = "", tplName = "";
  const templates = () => (R() && R().templates) || [];
  const tplOf = id => templates().find(t => t.id === id);
  /** A small picture of a template: stories in blue, ads in grey, on the live area. */
  function tplPreview(t) {
    const pc = (v, n) => (v / n * 100).toFixed(2) + "%";
    const boxes = t.slots.flatMap(sl => sl.kind === "ad"
      ? [`<i class="ad" style="left:${pc(sl.x, K.COLS)};width:${pc(sl.w, K.COLS)};top:${pc(sl.y, K.LINES)};height:${pc(sl.h, K.LINES)}"></i>`]
      : sl.frames.map(f => `<i style="left:${pc(f.t, K.TCOLS)};width:${pc(f.w, K.TCOLS)};top:${pc(f.y, K.LINES)};height:${pc(f.h, K.LINES)}"></i>`));
    return `<div class="tpl-prev" aria-hidden="true">${boxes.join("")}</div>`;
  }
  function templateSection(p) {
    if (!R()) return "";
    const list = templates().filter(t => !!t.front === (p.n === 1));
    if (!list.some(t => t.id === tplPick)) tplPick = list[0] ? list[0].id : "";
    const t = tplOf(tplPick);
    const team = list.filter(x => !x.builtIn), built = list.filter(x => x.builtIn);
    const opt = x => `<option value="${esc(x.id)}" ${x.id === tplPick ? "selected" : ""}>${esc(x.name)}</option>`;
    const borrowed = built[0] && built[0].borrowedFrom;
    return `<div class="in-sec"><p class="in-t">Page template</p>
      ${list.length ? `<select class="in-sel" data-a="tplpick" aria-label="Template for page ${p.n}">${team.length ? `<optgroup label="Saved by the team">${team.map(opt).join("")}</optgroup>` : ""}${built.length ? `<optgroup label="${borrowed ? `From ${esc(borrowed)}'s InDesign issues` : "From InDesign issues"}">${built.map(opt).join("")}</optgroup>` : ""}</select>
      ${t ? tplPreview(t) : ""}
      <div class="in-act"><button class="mini" data-a="tplapply">Apply to page ${p.n}</button>${t && !t.builtIn ? `<button class="mini" data-a="tplhide" title="Remove this template from the team's list">Remove</button>` : ""}</div>
      <p class="in-tip">Applying puts this page's stories and ads back in the Inbox, then fills the template: ads into slots of their size, the longest stories into the biggest slots. Boxes left empty stay on the page: click one to fill it.</p>` : `<p class="in-tip">No ${p.n === 1 ? "front-page " : ""}templates yet for this paper.</p>`}
      <div class="tpl-save"><input data-a="tplname" maxlength="80" placeholder="Name, e.g. Sports page" value="${esc(tplName)}" aria-label="Template name"><button class="mini" data-a="tplsave">Save page as template</button></div></div>`;
  }
  /** Fills a page from a template: what was on it goes back to the Inbox first. */
  function applyTemplate(pg, t) {
    const sids = new Set(pg.items.filter(i => i.kind === "frame").map(i => i.sid));
    sids.forEach(sid => { D.pages.forEach(p => (p.items = p.items.filter(x => x.sid !== sid))); if (!D.inbox.stories.includes(sid)) D.inbox.stories.push(sid); });
    pg.items.filter(i => i.kind === "ad").forEach(i => { if (!D.inbox.ads.includes(i.aid)) D.inbox.ads.push(i.aid); });
    pg.items = pg.items.filter(i => i.kind !== "ad");
    // The template's story boxes stay with the page: those not filled below are shown, to click and fill
    pg.slots = t.slots.filter(sl => sl.kind === "story").map(sl => sl.frames.map(f => ({ t: f.t, w: f.w, y: f.y, h: f.h })));
    target = null;
    let ads = 0, stories = 0;
    t.slots.filter(sl => sl.kind === "ad").forEach(sl => {
      for (const a of D.inbox.ads.map(adOf)) {
        if (!a || a.file === "missing") continue;
        const sh = P().SIZES[a.size].find(([w, h]) => w === sl.w && Math.abs(h - sl.h) <= 20);
        if (!sh) continue;
        const cand = { kind: "ad", x: sl.x, w: sh[0], y: Math.min(K.LINES - sh[1], sl.y + sl.h - sh[1]), h: sh[1] };
        if (!fits(pg, cand)) continue;
        pg.items.push({ id: "a" + uid++, aid: a.id, ...cand }); D.inbox.ads = D.inbox.ads.filter(x => x !== a.id); ads++; return;
      }
    });
    const area = sl => sl.frames.reduce((n, f) => n + f.w * f.h, 0);
    const slots = t.slots.filter(sl => sl.kind === "story").sort((a, b) => area(b) - area(a));
    const queue = D.inbox.stories.map(story).filter(st => st && st.status === "Ready" && (pg.n === 1 || !st.front))
      .sort((a, b) => (b.front ? 1 : 0) - (a.front ? 1 : 0) || b.words - a.words);
    slots.forEach(sl => {
      const fr = sl.frames.filter(f => fits(pg, { kind: "frame", ...f }));
      if (!fr.length || !queue.length) return;
      const st = queue.shift();
      fr.forEach(f => { if (fits(pg, { kind: "frame", ...f })) pg.items.push({ id: "f" + uid++, kind: "frame", sid: st.id, seq: D.seq++, t: f.t, w: f.w, y: f.y, h: f.h, fresh: 1 }); });
      D.inbox.stories = D.inbox.stories.filter(x => x !== st.id); stories++;
    });
    return { ads, stories };
  }
  /** This page's stories and ads as template slots. */
  function slotsOf(pg) {
    const by = {};
    pg.items.filter(i => i.kind === "frame").sort((a, b) => a.seq - b.seq).forEach(i => (by[i.sid] = by[i.sid] || []).push({ t: i.t, w: i.w, y: i.y, h: i.h }));
    return [...Object.values(by).map(frames => ({ kind: "story", frames: frames.slice(0, 8) })), ...pg.items.filter(i => i.kind === "ad").map(i => ({ kind: "ad", x: i.x, w: i.w, y: i.y, h: i.h }))].slice(0, 24);
  }

  /** Gives a page its grid, and keeps its stories and boxes inside the new columns. */
  function setGrid(p, g) {
    const same = Object.keys(GRID0).every(k2 => Math.abs(g[k2] - GRID0[k2]) < 0.01);
    if (same) delete p.grid; else p.grid = { cols: g.cols, gut: g.gut, ml: g.ml, mr: g.mr };
    p.items.filter(onText).forEach(x => { x.w = Math.min(x.w, g.cols); x.t = Math.max(0, Math.min(x.t, g.cols - x.w)); if (x.cols) x.cols = Math.min(x.cols, x.w * 2); });
    window.BOType && window.BOType.reset();
  }
  function firstFree(pg, minRows = 30) { return freeAreas(pg).filter(a => a.h >= minRows).sort((a, b) => b.h - a.h)[0]; }
  /** "Trim to fit": the print text keeps the whole paragraphs that fit and ends with a line sending readers to the
      website (stored as the story's Text for print; the article online is unchanged). One undo step. */
  const TRIM_END = "Lire la suite sur notre site web.";
  function trimToFit(sid) {
    const f0 = fitStory(sid);
    if (!f0 || !f0.real || f0.fit !== "over") return window.BOToast("Nothing to trim: the whole story fits.");
    const pr = (D.params[sid] = D.params[sid] || {}), had = pr.bodyText;
    const src = (had != null ? had : story(sid).text || "").replace(/\r/g, "").replace(new RegExp("\\n\\n" + TRIM_END + "$"), "");
    const paras = src.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
    const put = v => { if (v == null) delete pr.bodyText; else pr.bodyText = v; };
    const over = txt => { pr.bodyText = txt; return fitStory(sid).fit === "over"; };
    const build = ps => ps.join("\n\n") + "\n\n" + TRIM_END;
    let lo = 0, hi = paras.length - 1; // the most whole paragraphs that fit
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (over(build(paras.slice(0, mid)))) hi = mid - 1; else lo = mid; }
    let txt = lo >= 1 ? build(paras.slice(0, lo)) : null, kept = lo;
    if (!txt && paras.length) { // even the first paragraph is too long: cut it at a word
      const w = paras[0].split(/\s+/), cut = m => w.slice(0, m).join(" ") + "…\n\n" + TRIM_END;
      let a = 0, b = w.length - 1;
      while (a < b) { const m = (a + b + 1) >> 1; if (over(cut(m))) b = m - 1; else a = m; }
      if (a >= 5) txt = cut(a);
    }
    put(had);
    if (!txt) return window.BOToast("No room for even a few lines: make the frame bigger first.");
    commit(); pr.bodyText = txt;
    const words = txt.split(/\s+/).filter(Boolean).length;
    window.BOToast(kept ? `Trimmed for print: ${kept} of ${paras.length} paragraphs kept (${words} words), ending “${TRIM_END}” The article online is unchanged. Undo with ⌘Z.` : `Trimmed for print inside the first paragraph (${words} words). Undo with ⌘Z.`);
  }
  /** A new frame for story sid in the largest empty area of page to, as wide as the empty space beside it allows. */
  function contFrame(to, sid, minRows = 30) {
    const area = firstFree(to, minRows); if (!area) return null;
    const fa = freeAreas(to);
    let w = 1; while (fa.some(a2 => a2.t === area.t + w && a2.y <= area.y && a2.y + a2.h >= area.y + area.h)) w++;
    const it = { id: "f" + uid++, kind: "frame", sid, seq: D.seq++, t: area.t, w, y: area.y, h: area.h };
    to.items.push(it);
    return it;
  }
  /** Where a story's leftover words may go: the pages after its last one, then the earlier ones, never page 1. */
  function nextPages(f0) {
    const last = f0.fr[f0.fr.length - 1].p.n, own = new Set(f0.fr.map(x => x.p));
    return [...D.pages.filter(p => p.n > last), ...D.pages.filter(p => p.n < last && p.n > 1 && !own.has(p))];
  }
  /** "Continue on…": flows the overset text into the empty areas of the following pages (then the earlier ones, never
      page 1), frame after frame, until nothing is overset; the last frame is made as short as its text. */
  function continueAuto(sid) {
    const f0 = fitStory(sid);
    if (!f0 || f0.fit !== "over") return window.BOToast("Nothing is overset: the whole story is on the page.");
    const order = nextPages(f0);
    if (!order.some(p => firstFree(p))) return window.BOToast("No empty area on the other pages: move or shrink something, or shorten the article.");
    commit();
    const used = [];
    let lastIt = null, lastPg = null;
    for (const to of order) {
      let guard = 0;
      while (guard++ < 20 && fitStory(sid).fit === "over") {
        const it = contFrame(to, sid); if (!it) break;
        lastIt = it; lastPg = to; if (!used.includes(to.n)) used.push(to.n);
      }
      if (fitStory(sid).fit !== "over") break;
    }
    if (lastIt) fitToText(lastPg, lastIt, true);
    const f1 = fitStory(sid), pages = used.length > 1 ? `pages ${used.join(", ")}` : `page ${used[0]}`;
    window.BOToast(f1.fit === "over" ? `Continued on ${pages}; ${f1.diff} words still don't fit: no empty space left on the other pages.` : `Continued on ${pages}. Everything fits now.`);
  }
  function act(a, val) {
    if (RO() && !VIEW_ACTS.has(String(a).split("=")[0])) return roSay();
    const X = P(), S = X.S;
    useGrid(page());
    const [pg, i] = sel ? itemById(sel) : [null, null];
    const pr = i && i.sid ? (D.params[i.sid] = D.params[i.sid] || {}) : null;
    const f = i && i.kind === "frame" ? fitStory(i.sid) : null;
    const tryChange = (obj, patch) => { const cand = { ...obj, ...patch }; if (!fits(pg, cand, obj.id)) { window.BOToast("Not enough room. Move or shrink what's next to it."); return false; } commit(); Object.assign(obj, patch); return true; };
    switch (a) {
      case "back": return window.BOGo("production");
      case "placestory": placeArticle(val); break;
      case "placewaitingad": placeAd(val); break;
      case "clearslots": commit(); delete page().slots; target = null; break;
      case "pickphoto": { sel = val; rerender(); const f2 = root.querySelector('[data-a="bupload"]'); if (f2) f2.click(); return; }
      case "addart": leftTab = "inbox"; picking = "loading"; rerender(); R().choices().then(c => { picking = c || []; if (!c) window.BOToast("Could not load the articles. Please try again."); rerender(); }); return;
      case "addclose": picking = null; break;
      case "addpick": {
        const r = R();
        window.BOToast("Adding the article…");
        // Keep the work on the pages: save first, then reload the issue with the new article in the Inbox.
        (r.dirty ? r.save({ pages: D.pages, params: D.params, inbox: D.inbox, version: S.version, plate: S.plate }) : Promise.resolve())
          .then(() => (r.dirty ? false : r.addArticle(val))) // not saved: stop, so no work is lost
          .then(ok => { if (ok) { try { sessionStorage.setItem("ed.added", val); } catch { /* private mode */ } location.reload(); } else window.BOToast("Could not add it. Please try again."); });
        return;
      }
      case "undo": if (undo.length) { redo.push(snapshot()); restore(undo.pop()); sel = null; } break;
      case "redo": if (redo.length) { undo.push(snapshot()); restore(redo.pop()); sel = null; } break;
      case "z+": zoom = Math.min(2.5, zoom * 1.2); break;
      case "z-": zoom = Math.max(0.25, zoom / 1.2); break;
      case "zfit": fitZoom(); break;
      case "guides": guides = !guides; break;
      case "baseline": baseline = !baseline; break;
      case "preview": preview = !preview; sel = null; break;
      case "plate": S.plate = !S.plate; sel = null; window.BOToast(`Colour plate ${S.plate ? "on" : "off"}: a fresh draft for this setting.`); break;
      case "styles": stylesOpen = true; sel = null; stylesBefore = JSON.stringify(styles()); if (!R().styles) R().styles = JSON.parse(stylesBefore); break;
      case "stycancel": if (stylesBefore) R().styles = JSON.parse(stylesBefore); stylesOpen = false; window.BOType.reset(); break;
      case "stydefault": R().styles = JSON.parse(JSON.stringify(R().styleDefaults || DEF_STYLES)); window.BOType.reset(); break;
      case "stysave": R().saveStyles(R().styles).then(ok => { if (ok) { stylesOpen = false; window.BOToast("Paper styles saved: every page of this paper uses them."); } window.BOType.reset(); rerender(); }); return;
      case "pdf": { const c = exportCheck(); if (!c.empty.length && !c.over.length && !c.boxes.length && !c.waiting) return exportPDF(); exporting = true; break; }
      case "pdfall": exportPDF(); exporting = false; break;
      // Nothing changed or saved yet: straight away. Otherwise the window says what is lost.
      case "setpages": if (R().rev || R().dirty) resizing = +val; else return void R().setPages(+val); break;
      case "setpagesno": resizing = 0; break;
      case "setpagesok": { const n = resizing; resizing = 0; R().setPages(n); break; }
      case "pdffilled": exportPDF(exportCheck().filled); exporting = false; break;
      case "clearno": clearing = null; break;
      case "clearok": { const c = clearing; clearing = null; if (c) putFull(c.aid, D.pages[c.n - 1], c.from ? D.pages[c.from - 1] : null, true); break; }
      case "pdfclose": exporting = false; break;
      case "goad": { const p = D.pages.find(p => p.items.some(x => x.id === val)); if (p) { pageN = p.n; sel = val; } break; }
      case "pdfcont": continueAuto(val); break;
      case "trimof": trimToFit(val); break;
      case "save": if (R() && !R().saving) { const p = R().save({ pages: D.pages, params: D.params, inbox: D.inbox, version: S.version, plate: S.plate }); rerender(); p.then(rerender); } return;
      case "tplapply": {
        const t = tplOf(tplPick); if (!t) return;
        preview = false; // so its empty boxes show
        commit(); const n = applyTemplate(page(), t); sel = null;
        window.BOToast(`Template applied: ${n.stories} stor${n.stories === 1 ? "y" : "ies"} and ${n.ads} ad${n.ads === 1 ? "" : "s"} placed. ${openSlots(page()).length ? "Click an empty box to fill it." : "The rest is in the Inbox."}`);
        break;
      }
      case "tplsave": {
        const name = tplName.trim(), slots = slotsOf(page());
        if (!name) { window.BOToast("Give the template a name first."); return; }
        if (!slots.some(sl => sl.kind === "story")) { window.BOToast("Put at least one story on the page first."); return; }
        R().saveTemplate(name, slots, page().n === 1).then(ok => { if (ok) { tplName = ""; tplPick = R().templates[0].id; } rerender(); });
        return;
      }
      case "tplhide": R().hideTemplate(tplPick).then(() => { tplPick = ""; rerender(); }); return;
      case "approve": {
        const b = blockers(page());
        if (!page().approved && b.length) { window.BOToast(`Page ${pageN} can't be approved yet: ${b.map(x => x.text).join("; ")}.`); return; }
        if (R()) R().dirty = true; page().approved = !page().approved; if (page().approved) window.BOToast(`Page ${pageN} approved.`); break;
      }
      case "export": { const open = D.pages.filter(p => !p.approved).length; window.BOToast(open ? `${open} page${open > 1 ? "s" : ""} still to approve before sending.` : "In the live tool this checks every page and sends the printer PDF."); return; }
      case "nextissue": {
        // Every issue of every page in order, starting after the one shown last; empty-area notes open their page
        const all = D.pages.flatMap(p => pageIssues(p).map((x, k) => ({ p, x, key: `${p.n}:${k}` })));
        if (!all.length) { if (D.inbox.stories.length) { leftTab = "inbox"; window.BOToast("Stories waiting in the inbox."); } else window.BOToast("No problems left."); break; }
        const at = all.findIndex(e => e.key === lastIssue), next = all[(at + 1) % all.length];
        lastIssue = next.key; pageN = next.p.n; sel = next.x.id || null;
        window.BOToast(`Page ${next.p.n}: ${next.x.text} (${(at + 1) % all.length + 1} of ${all.length})`);
        break;
      }
      case "ph-": commit(); pr.ph = f.photoH - 24; if (pr.pos && pr.pos.photo) pr.pos.photo.h = Math.max(30, f.photoH - 24); break;
      case "ph+": commit(); pr.ph = f.photoH + 24; if (pr.pos && pr.pos.photo) pr.pos.photo.h = f.photoH + 24; break;
      case "phauto": commit(); delete pr.ph; if (pr.pos && pr.pos.photo) delete pr.pos.photo.h; break;
      case "head-": if (f && f.real) { commit(); pr.head = Math.max(12, Math.round((f.size - 2) * 10) / 10); break; } { const sz = f.front ? [56, 64, 70, 78] : [24, 29.24, 36, 48]; const k = sz.findIndex(z => Math.abs(z - f.size) < 0.1); if (k > 0) { commit(); pr.head = sz[k - 1]; } break; }
      case "head+": if (f && f.real) { commit(); pr.head = Math.min(110, Math.round((f.size + 2) * 10) / 10); break; } { const sz = f.front ? [56, 64, 70, 78] : [24, 29.24, 36, 48]; const k = sz.findIndex(z => Math.abs(z - f.size) < 0.1); if (k < sz.length - 1) { commit(); pr.head = sz[k + 1]; } break; }
      case "w-": if (i.w > 1) tryChange(i, { w: i.w - 1 }); break;
      case "w+": tryChange(i, { w: i.w + 1 }); break;
      case "h-": delete i.autofit; if (i.h > 24) tryChange(i, { h: i.h - 7 }); break;
      case "h+": delete i.autofit; tryChange(i, { h: i.h + 7 }); break;
      case "fitframe": commit(); fitToText(pg, i, false); break;
      case "autofit": commit(); if (i.autofit) delete i.autofit; else { i.autofit = true; fitToText(pg, i, false); } break;
      case "pan": if (i && (i.kind === "frame" || i.kind === "box")) { pan = pan === i.id ? null : i.id; if (pan) part = i.kind === "frame" ? "photo" : part; if (pan) window.BOToast("Drag the picture to choose what shows in the frame. Done or Esc to finish."); } break;
      case "pz-": case "pz+": { const t = i.kind === "box" ? i : pr; if (!t) break; commit(); const z = Math.round(Math.max(1, Math.min(4, (t.pz || 1) * (a === "pz+" ? 1.15 : 1 / 1.15))) * 100) / 100; if (z <= 1.01) delete t.pz; else t.pz = z; break; }
      case "inbox": commit();
        pg.items = pg.items.filter(x => x !== i);
        if (i.kind === "frame") { D.pages.forEach(p => (p.items = p.items.filter(x => x.sid !== i.sid))); D.inbox.stories.push(i.sid); }
        else { D.inbox.ads.push(i.aid); headerBack(pg); }
        sel = null; leftTab = "inbox"; break;
      case "gcols-": case "gcols+": case "ggut-": case "ggut+": case "gml-": case "gml+": case "gmr-": case "gmr+": {
        const p = page(), g = gridOf(p), d = a.endsWith("+") ? 1 : -1, k2 = a.slice(1, -1);
        if (k2 === "cols") g.cols = Math.max(2, Math.min(8, g.cols + d));
        if (k2 === "gut") g.gut = Math.max(4, Math.min(24, Math.round((g.gut + d * 1.5) * 10) / 10));
        if (k2 === "ml") g.ml = Math.max(18, Math.min(72, g.ml + d * 4.5));
        if (k2 === "mr") g.mr = Math.max(18, Math.min(72, g.mr + d * 4.5));
        commit(); setGrid(p, g); break;
      }
      case "gridreset": commit(); setGrid(page(), { ...GRID0 }); break;
      case "gridall": { commit(); const g = gridOf(page()); D.pages.forEach(p => setGrid(p, { ...g })); window.BOToast("Every page now uses this grid."); break; }
      case "mlogo-": commit(); i.logoH = Math.max(40, (i.logoH || 78) - 6); break;
      case "mlogo+": commit(); i.logoH = Math.min(150, (i.logoH || 78) + 6); break;
      case "hall": { commit(); D.pages.forEach(p => p.items.filter(x => x.kind === "header").forEach(x => { if (i.text) x.text = i.text; else delete x.text; if (i.noNum) x.noNum = true; else delete x.noNum; })); window.BOToast("Every page now has this header."); break; }
      case "bodyreset": commit(); delete pr.bodyText; break;
      case "delbox": commit(); pg.items = pg.items.filter(x => x !== i); sel = null; window.BOToast("Removed. Undo with ⌘Z."); break;
      case "bcols-": case "bcols+": { const n = innerOf(i).n + (a === "bcols+" ? 1 : -1); if (n < 1 || n > Math.min(8, i.w * 2)) return; commit(); i.cols = n === i.w ? undefined : n; if (i.cols === undefined) delete i.cols; break; }
      case "bts-": commit(); i.ts = Math.max(8, (i.ts || 18) - 2); break;
      case "bts+": commit(); i.ts = Math.min(96, (i.ts || 18) + 2); break;
      case "trim": trimToFit(i.sid); break;
      case "unthread": commit(); pg.items = pg.items.filter(x => x !== i); sel = null; break;
      case "cont": case "fill": {
        if (a === "fill") { const b = D.inbox.stories.map(story).find(s => s.brief) || D.issue.stories.find(s => s.brief && !framesOf(s.id).length);
          const area = firstFree(pg, 12); if (!b || !area) { window.BOToast("No brief or no empty area on this page."); return; }
          commit(); pg.items.push({ id: "f" + uid++, kind: "frame", sid: b.id, seq: D.seq++, t: area.t, w: 1, y: area.y, h: Math.min(area.h, 40) }); D.inbox.stories = D.inbox.stories.filter(x => x !== b.id); window.BOToast(`Placed the brief “${b.title}”.`); break; }
        continueAuto(i.sid); break;
      }
      default:
        if (a.startsWith("ver=")) { S.version = +a.slice(4); sel = null; break; }
        if (a.startsWith("head=")) { commit(); pr.head = +a.slice(5); break; }
        if (a.startsWith("pc=")) { commit(); pr.pc = +a.slice(3); delete pr.ph; if (pr.pos && pr.pos.photo) { pr.pos.photo.w = Math.round(tw(pr.pc)); delete pr.pos.photo.h; } break; }
        if (a.startsWith("malign=")) { commit(); i.logoAlign = a.slice(7); break; }
        if (a.startsWith("posreset=")) { commit(); const w2 = a.slice(9); if (w2 === "all") delete pr.pos; else if (pr.pos) { delete pr.pos[w2]; if (!Object.keys(pr.pos).length) delete pr.pos; } break; }
        if (a.startsWith("addbox=")) {
          const type = a.slice(7), sp = spaceNow() || anySpace(page(), type === "text" ? 20 : 14);
          if (!sp) { window.BOToast("No empty space on this page: move or shrink something first."); return; }
          preview = false;
          const f3 = sp.frames[sp.at || 0]; // the very column clicked, when a template box has several
          commit();
          // A template's box is filled whole; elsewhere the box starts at a usual height
          const it = { id: "b" + uid++, kind: "box", type, t: f3.t, w: f3.w, y: f3.y, h: sp.slot ? f3.h : Math.min(f3.h, type === "text" ? 70 : 56) };
          if (type === "empty") it.label = "Box";
          page().items.push(it); sel = it.id; part = null; target = null;
          window.BOToast(type === "text" ? "Type the text. Click elsewhere when done." : type === "photo" ? "Photo box added: click “Choose a photo”, or pick one from the articles on the right." : "Box added.");
          if (type === "text") { rerender(); return typeInBox(it.id); }
          break;
        }
        if (a.startsWith("btype=")) { commit(); i.type = a.slice(6); delete i.label; break; }
        if (a.startsWith("balign=")) { commit(); i.align = a.slice(7); break; }
        if (a.startsWith("bfit=")) { commit(); if (a.endsWith("fit")) i.fit = "fit"; else delete i.fit; break; }
        if (a.startsWith("bcrop=")) { commit(); i.crop = a.slice(6); break; }
        if (a.startsWith("part=")) { part = a.slice(5) || null; partFor = sel; break; }
        if (a.startsWith("pstyreset=")) { commit(); if (pr.sty) { delete pr.sty[a.slice(10)]; if (!Object.keys(pr.sty).length) delete pr.sty; } break; }
        if (a.startsWith("align=")) { commit(); pr.align = a.slice(6); break; }
        if (a.startsWith("fitmode=")) { commit(); if (a.endsWith("fit")) pr.fitMode = "fit"; else delete pr.fitMode; break; }
        if (a.startsWith("crop=")) { commit(); pr.crop = a.slice(5); break; }
        if (a.startsWith("phpos=")) { commit(); pr.phPos = a.slice(6); break; }
        if (a.startsWith("shape=")) { const [w, h] = X.SIZES[adOf(i.aid).size][+a.slice(6)]; const x = Math.min(i.x, K.COLS - w); tryChange(i, { w, h, x: x - (x % 2), y: Math.min(i.y, K.LINES - h) }); break; }
        if (a.startsWith("tab=")) { leftTab = a.slice(4); break; }
    }
    rerender();
  }
  function onClick(e) {
    const b = e.target.closest("[data-a]");
    if (b && b.tagName !== "INPUT" && b.tagName !== "SELECT") return act(b.dataset.a, b.dataset.id);
    const t = e.target.closest("[data-tab]"); if (t) { leftTab = t.dataset.tab; return rerender(); }
    const p = e.target.closest("[data-page]"); if (p) { pageN = +p.dataset.page; sel = null; return rerender(); }
    const s = e.target.closest("[data-sel]"); if (s) { sel = s.dataset.sel; return rerender(); }
  }
  function onInput(e) {
    if (RO()) return;
    if (e.target.dataset.a === "tplname") { tplName = e.target.value; return; }
    if (e.target.dataset.a !== "ph") return;
    const [, i] = itemById(sel); const pr = (D.params[i.sid] = D.params[i.sid] || {});
    if (!e.target._c) { commit(); e.target._c = true; }
    pr.ph = +e.target.value; if (pr.pos && pr.pos.photo) pr.pos.photo.h = pr.ph;
    const stage = document.getElementById("ed-stage"); stage.innerHTML = pageHTML(page());
    root.querySelector("#ed-stage .sheet").addEventListener("pointerdown", onDown);
    drawThumbs();
    const f = fitStory(i.sid), fl = root.querySelector(".fitline");
    if (fl) { fl.className = "fitline " + f.fit; fl.firstChild.nodeValue = f.fit === "fits" ? "Fits" : f.fit === "over" ? `${f.diff} words over` : `${-f.diff} words short`; }
  }
  function onChange(e) {
    if (RO()) return;
    const a = e.target.dataset.a; if (!a) return;
    useGrid(page());
    const [pg, i] = sel ? itemById(sel) : [null, null];
    if (a === "ph") return rerender();
    if (a === "sty") {
      const [k, fld] = e.target.dataset.k.split("."), st = R().styles[k];
      if (fld === "font") st.font = e.target.value;
      else if (fld === "bold" || fld === "italic") st[fld] = e.target.checked;
      else { const v = parseFloat(e.target.value); if (isFinite(v) && v > 0) st[fld] = Math.min(fld === "front" ? 110 : 96, Math.max(5, v)); }
      return rerender();
    }
    if (a === "tplpick") { tplPick = e.target.value; return rerender(); }
    if (a === "history" && R() && e.target.value) {
      const rev = +e.target.value;
      return R().loadVersion(rev).then(v => {
        if (!v) return rerender();
        const doc = fromSaved(v.doc, D.issue);
        if (!doc) { window.BOToast("That version has a different page count: it cannot be opened."); return rerender(); }
        commit(); // undo goes back to the pages before
        D.pages = doc.pages; D.params = doc.params; D.inbox = doc.inbox; D.seq = Math.max(D.seq, doc.seq); sel = null;
        window.BOToast(`Version ${rev} (${v.savedBy}) opened. Save to make it the current pages.`);
        rerender();
      });
    }
    const prOf = () => (D.params[i.sid] = D.params[i.sid] || {});
    const txt = (k, max) => { commit(); const v = e.target.value.replace(/\r/g, "").slice(0, max); if (v.trim()) i[k] = v; else delete i[k]; window.BOType && window.BOType.reset(); return rerender(); };
    if (a === "placeart" && e.target.value) { placeArticle(e.target.value); return rerender(); }
    if (a === "placead" && e.target.value) { placeAd(e.target.value); return rerender(); }
    if (a === "mtext") return txt("text", 160);
    if (a === "htext") return txt("text", 160);
    if (a === "hnum") { commit(); if (e.target.checked) delete i.noNum; else i.noNum = true; return rerender(); }
    if (a === "hshow") { commit(); if (e.target.checked) delete i.hide; else i.hide = true; return rerender(); }
    if (a === "bodytext") { commit(); const pr = prOf(), v = e.target.value.replace(/\r/g, "").slice(0, 60000); if (v.trim() && v !== story(i.sid).text) pr.bodyText = v; else delete pr.bodyText; return rerender(); }
    if (a === "btitle") return txt("title", 200);
    if (a === "btext") return txt("text", 20000);
    if (a === "bcap") return txt("cap", 400);
    if (a === "blabel") return txt("label", 60);
    if (a === "flabel") { const v = e.target.value.trim(); if (!v) return rerender(); commit(); i.label = v.slice(0, 60); return rerender(); }
    if (a === "bborder") { commit(); if (e.target.checked) i.border = true; else delete i.border; return rerender(); }
    if (a === "bshade") { commit(); if (e.target.checked) i.shade = true; else delete i.shade; return rerender(); }
    if (a === "bsrc") { commit(); if (e.target.value) { i.src = e.target.value; delete i.img; } return rerender(); }
    if (a === "bsty") {
      commit(); const o = (i.sty = i.sty || {}), fld = e.target.dataset.k;
      if (fld === "font") o.font = e.target.value;
      else if (fld === "bold" || fld === "italic") o[fld] = e.target.checked;
      else { const v = parseFloat(e.target.value); if (isFinite(v) && v > 0) o[fld] = Math.min(96, Math.max(5, v)); }
      return rerender();
    }
    if (a === "bupload") {
      const file = e.target.files && e.target.files[0]; if (!file) return;
      window.BOToast("Uploading the photo…");
      return shrinkImage(file).then(blob => {
        if (!blob) throw new Error("type");
        const fd = new FormData(); fd.append("file", blob, "photo.jpg");
        return fetch("/api/print/images", { method: "POST", body: fd }).then(r => r.json().then(d => { if (!r.ok) throw new Error(d.error || "upload"); return d; }));
      }).then(d => { commit(); i.img = d.file; delete i.src; window.BOToast("Photo placed. Save the pages to keep it."); rerender(); })
        .catch(err => window.BOToast(err.message === "fileType" || err.message === "type" ? "That file is not a JPG or PNG photo." : "The photo could not be uploaded. Please try again."));
    }
    if (a === "psty") {
      commit();
      const [k, fld] = e.target.dataset.k.split("."), pr = prOf();
      const o = ((pr.sty = pr.sty || {})[k] = pr.sty[k] || {});
      if (fld === "font") o.font = e.target.value;
      else if (fld === "bold" || fld === "italic") o[fld] = e.target.checked;
      else { const v = parseFloat(e.target.value); if (isFinite(v) && v > 0) o[fld] = Math.min(96, Math.max(5, v)); }
      return rerender();
    }
    if (a === "headtext") { commit(); const v = e.target.value.trim(); if (v) prOf().headText = v; else delete prOf().headText; return rerender(); }
    if (a === "captext") { commit(); const v = e.target.value.trim(); if (v) prOf().capText = v; else delete prOf().capText; return rerender(); }
    if (a === "deck") { commit(); if (e.target.checked) delete prOf().deck; else prOf().deck = false; return rerender(); }
    if (a === "byline") { commit(); if (e.target.checked) delete prOf().byline; else prOf().byline = false; return rerender(); }
    if (a === "capshow") { commit(); if (e.target.checked) delete prOf().cap; else prOf().cap = false; return rerender(); }
    if (a === "photo") { commit(); prOf().photo = +e.target.value; return rerender(); }
    if (a === "nophoto") { commit(); const pr = (D.params[i.sid] = D.params[i.sid] || {}); pr.noPhoto = !e.target.checked; return rerender(); }
    if (a === "contpage" && e.target.value) {
      const to = D.pages[+e.target.value - 1], area = firstFree(to);
      if (!area) return window.BOToast("No empty area on that page.");
      commit();
      let w = 1; while (w < 3 && freeAreas(to).some(a2 => a2.t === area.t + w && a2.y <= area.y && a2.y + a2.h >= area.y + area.h)) w++;
      to.items.push({ id: "f" + uid++, kind: "frame", sid: i.sid, seq: D.seq++, t: area.t, w, y: area.y, h: area.h });
      window.BOToast(`Continued on page ${to.n}.`);
      return rerender();
    }
    if (a === "adpage" && e.target.value) {
      const to = D.pages[+e.target.value - 1], shapes = P().SIZES[adOf(i.aid).size];
      if (isFullAd(adOf(i.aid))) return putFull(i.aid, to, pg);
      for (const [w, h] of shapes) for (let y = K.LINES - h; y >= K.HEADER_ROWS; y--) for (let x = K.COLS - w; x >= 0; x -= 2) {
        const cand = { kind: "ad", x, w, y, h };
        if (fits(to, cand)) { commit(); pg.items = pg.items.filter(z => z !== i); headerBack(pg); Object.assign(i, cand); to.items.push(i); pageN = to.n; return rerender(); }
      }
      return window.BOToast("Not enough room for this ad on that page.");
    }
  }
  function onKey(e) {
    // An Inbox card reached with Tab: Enter or Space places it, as a click does
    if ((e.key === "Enter" || e.key === " ") && document.activeElement.matches(".ib[role=button]")) { e.preventDefault(); return act(document.activeElement.dataset.a, document.activeElement.dataset.id); }
    if (!document.getElementById("ed") || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) || document.activeElement.isContentEditable) return;
    if (clearing) { if (e.key === "Escape") { clearing = null; rerender(); } return; }
    if (resizing) { if (e.key === "Escape") { resizing = 0; rerender(); } return; }
    if (exporting) { if (e.key === "Escape") { exporting = false; rerender(); } return; } // the export window is open
    useGrid(page());
    if (document.querySelector(".tour.on")) return;
    const mod = e.metaKey || e.ctrlKey;
    if (RO() && (mod || e.key === "Delete" || e.key === "Backspace" || (sel && e.key.startsWith("Arrow")))) return;
    if (mod && e.key.toLowerCase() === "s" && R()) { e.preventDefault(); return act("save"); }
    if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); return act(e.shiftKey ? "redo" : "undo"); }
    if (e.key === "Escape") { if (pan) pan = null; else if (partOn()) part = null; else sel = null; return rerender(); }
    if (e.key === "g" || e.key === "G") return act("guides");
    if (e.key === "w" || e.key === "W") return act("preview");
    if (e.key === "PageDown" || (e.key === "ArrowDown" && !sel)) { pageN = Math.min(D.pages.length, pageN + 1); sel = null; e.preventDefault(); return rerender(); }
    if (e.key === "PageUp" || (e.key === "ArrowUp" && !sel)) { pageN = Math.max(1, pageN - 1); sel = null; e.preventDefault(); return rerender(); }
    if (sel && (e.key === "Delete" || e.key === "Backspace")) { const [, i] = itemById(sel); if (i && i.kind !== "mast" && i.kind !== "header") { e.preventDefault(); return act(i.kind === "box" || i.kind === "fixed" ? "delbox" : "inbox"); } }
    if (sel && e.key.startsWith("Arrow")) {
      const [pg, i] = itemById(sel); if (!i || i.kind === "mast" || i.kind === "header") return;
      e.preventDefault();
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      const patch = onText(i) ? { t: i.t + d[0], y: i.y + d[1] * (e.shiftKey ? 7 : 1) } : { x: i.x + d[0] * 2, y: i.y + d[1] * (e.shiftKey ? 7 : 1) };
      if (fits(pg, { ...i, ...patch }, i.id)) { commit(); Object.assign(i, patch); rerender(); }
    }
  }
  document.addEventListener("keydown", onKey);
  // Text is measured with the page fonts, which load only when first used: load them all now, and measure again
  // whenever a font finishes loading (a measure taken with a fallback font would break lines differently).
  if (document.fonts) {
    const again = () => { if (window.BOType) window.BOType.reset(); if (document.getElementById("ed")) rerender(); };
    Promise.all(["Source Serif 4", "Libre Caslon Display", "Archivo"].flatMap(f => ["", "bold ", "italic "].map(v => document.fonts.load(`${v}12px '${f}'`).catch(() => null)))).then(again);
    document.fonts.addEventListener("loadingdone", again);
  }
  window.addEventListener("resize", () => { if (document.getElementById("ed")) { fitZoom(); rerender(); } });

  function openPage(n) { pageN = n; sel = null; }

  /** A photo small enough for one upload (under 3.5 MB), as on the article page. */
  async function shrinkImage(file) {
    if (file.size <= 3000000 && /^image\/(jpeg|png)$/.test(file.type)) return file;
    try {
      const bmp = await createImageBitmap(file);
      let out = null;
      for (const [side, q] of [[3000, 0.88], [3000, 0.75], [2400, 0.75], [1800, 0.7], [1400, 0.65]]) {
        const k = Math.min(1, side / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
        c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
        out = await new Promise(r => c.toBlob(r, "image/jpeg", q));
        if (out && out.size <= 3500000) break;
      }
      bmp.close(); return out;
    } catch { return /^image\/(jpeg|png)$/.test(file.type) ? file : null; }
  }

  /** Every page as printed, at newspaper size (11 × 15 in), in a print window: the browser's "Save as PDF" makes the
      printer's file. Pictures and fonts load before the print dialog opens. */
  let exporting = false; // the export window is open
  /** A page with something of its own on it: a story, an ad, or a box with words or a photo. The spaces kept for weekly
      features do not count. */
  const hasContent = pg => pg.items.some(i => i.kind === "frame" || i.kind === "ad" || (i.kind === "box" && (i.type === "text" ? (i.text || i.title || "").trim() : i.type === "photo" && imgSrc(i))));
  /** What to know before exporting: pages without content, words that don't fit, articles on no page. */
  function exportCheck() {
    const filled = D.pages.filter(hasContent), sids = [...new Set(D.pages.flatMap(p => p.items.filter(i => i.kind === "frame").map(i => i.sid)))];
    const over = sids.map(sid => ({ sid, f: fitStory(sid) })).filter(x => x.f && x.f.fit === "over").map(x => ({ sid: x.sid, title: x.f.st.title, n: x.f.diff, page: x.f.fr[x.f.fr.length - 1].p.n, room: nextPages(x.f).some(p => firstFree(p)) }));
    const boxes = D.pages.flatMap(p => p.items.filter(i => i.kind === "box" && i.type === "text").map(i => ({ page: p.n, n: inGrid(p, () => boxFit(i)).flow.left }))).filter(x => x.n > 0);
    return { filled, empty: D.pages.filter(p => !hasContent(p)), over, boxes, waiting: D.inbox.stories.length };
  }
  function exportWindow() {
    const c = exportCheck(), nums = a => a.map(p => p.n).join(", "), pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
    const warn = [
      ...c.over.map(x => `<li><span><b>${esc(x.title)}</b>, page ${x.page}: ${pl(x.n, "word")} will not be printed.${x.room || RO() ? "" : " No empty space is left on the other pages: remove a box, or click the article and choose Trim to fit."}</span>${RO() || !x.room ? "" : `<button class="mini" data-a="pdfcont" data-id="${esc(x.sid)}">Continue on next pages</button>`}</li>`),
      ...c.boxes.map(x => `<li><span>A text box on page ${x.page}: ${pl(x.n, "word")} will not be printed. Make the box bigger or the text smaller.</span></li>`),
      ...(c.waiting ? [`<li><span>${pl(c.waiting, "article")} in the Inbox ${c.waiting === 1 ? "is" : "are"} on no page, so not in the PDF.</span></li>`] : []),
    ];
    return `<div class="ex-back"><div class="ex" role="dialog" aria-modal="true" aria-label="Export PDF"><h3>Export PDF</h3>
      ${warn.length ? `<p class="in-t">Before you export</p><ul>${warn.join("")}</ul>` : ""}
      ${c.empty.length ? `<p>${c.empty.length === 1 ? `Page ${nums(c.empty)} has` : `Pages ${nums(c.empty)} have`} no content yet. The printer needs all ${D.pages.length} pages; for a proof, the filled ones are enough.</p>` : ""}
      <div class="ex-act"><button class="mini" data-a="pdfclose">Cancel</button>${c.empty.length && c.filled.length ? `<button class="mini" data-a="pdffilled">Only pages with content (${c.filled.length})</button>` : ""}<button class="mini primary" data-a="pdfall">All pages (${D.pages.length})</button></div></div></div>`;
  }
  /** Opens the print window with these pages (all of them by default). */
  function exportPDF(pages = D.pages) {
    const open = pages.filter(p => !p.approved).length;
    const keep = { zoom, preview, sel };
    zoom = 4 / 3; preview = true; sel = null; // 1 page unit = 1 pt; 4/3 CSS px per pt
    const html = pages.map(pg => `<div class="pp">${pageHTML(pg)}</div>`).join("");
    ({ zoom, preview, sel } = keep);
    const w = window.open("", "_blank");
    if (!w) return window.BOToast("Allow pop-ups for this site to export the PDF.");
    const css = [...document.querySelectorAll('link[rel="stylesheet"]')].map(l => `<link rel="stylesheet" href="${l.href}">`).join("");
    const title = `${D.issue.paper.name} ${D.issue.paper.date || ""}`.trim();
    w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title>${css}<style>@page{size:11in 15in;margin:0}html,body{margin:0;padding:0;background:#fff}.pp{position:relative;width:11in;height:15in;overflow:hidden;break-after:page;page-break-after:always}.pp:last-child{break-after:auto;page-break-after:auto}.pp .sheet{box-shadow:none!important}.pp .it{outline:none!important;box-shadow:none!important}.pp .ph>span,.pp .thread,.pp .overset,.pp .underset,.pp .h,.pp .handle,.pp .ph::after{display:none!important}.pp .ph{outline:none!important}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${html}</body></html>`);
    w.document.close();
    const go = () => {
      const imgs = [...w.document.images];
      Promise.all(imgs.map(im => (im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; }))))
        .then(() => (w.document.fonts ? w.document.fonts.ready : 0))
        .then(() => setTimeout(() => { w.focus(); w.print(); }, 300));
    };
    if (w.document.readyState === "complete") setTimeout(go, 200); else w.addEventListener("load", go);
    window.BOToast(open ? `PDF window opened. Note: ${open} page${open > 1 ? "s are" : " is"} not approved yet.` : "PDF window opened: choose “Save as PDF”.");
  }

  /** For the overview on a real issue: the editor's pages as the flat plan, and where each ad and story is. */
  function summary() {
    K = P().K; tx = P().tx; tw = P().tw; ay = P().ay;
    ensureDoc();
    const ads = {}, stories = {};
    D.pages.forEach(pg => pg.items.forEach(i => {
      if (i.kind === "ad") ads[i.aid] = { page: pg.n, w: i.w, colourPage: pg.colour };
      if (i.kind === "frame" && !stories[i.sid]) { const f = fitStory(i.sid); stories[i.sid] = { page: pg.n, fit: f.fit, diff: f.diff, story: i.sid }; }
    }));
    const flat = D.pages.map(pg => {
      const flag = pageIssues(pg).length ? "flag" : "ok";
      return `<button class="fp-page ${pg.colour ? "is-colour" : ""}" data-pg="${pg.n}" aria-label="Open page ${pg.n}">${thumbPage(pg)}
        <span class="fp-n">${pg.n}${pg.colour ? '<i class="cdot" title="Colour page"></i>' : ""}</span>
        <span class="fp-flag ${pg.approved ? "ok" : flag}">${pg.approved ? "Approved" : flag === "ok" ? "Ready" : "Check"}</span></button>`;
    }).join("");
    return { flat, ads, stories };
  }
  return { render, mount, openPage, summary };
})();
