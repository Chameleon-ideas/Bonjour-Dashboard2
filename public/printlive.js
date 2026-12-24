/* Print production on a real issue, opened from the issue's plan as /print/<id>/pages (pages.html). Loads the issue (the newsroom's articles with their text, the booked print ads, the saved pages) and
   hands it to the prototype's layout engine (prod.js) and page editor (editor.js), which then work on it
   and save the pages with PUT /api/print/issues/<id>/layout. Elsewhere (the figures page) it does nothing. */
window.BOReal = (() => {
  "use strict";
  // From /print/<id>/pages (the page editor), or the older /?issue=<id>.
  const fromPath = location.pathname.match(/^\/print\/([^/]+)\/pages\/?$/);
  const id = fromPath ? decodeURIComponent(fromPath[1]) : new URLSearchParams(location.search).get("issue");
  if (!id || !/^[a-z]+-\d{4}-\d{2}-\d{2}$/.test(id)) return null;
  const PROTO_ID = { metropolitain: "metro", regional: "regional", rempart: "rempart", laction: "laction" };
  const R = { id, data: null, failed: "", saved: null, rev: 0, dirty: false, savedBy: "", savedAt: "", versions: [], templates: [], ownDesign: true, paperId: "" };

  const day = (iso, opts) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-CA", { timeZone: "UTC", ...opts });
  R.dayLong = iso => day(iso, { weekday: "long", month: "long", day: "numeric" });
  R.dayShort = iso => day(iso, { weekday: "short", month: "short", day: "numeric" });
  // The paper's own running heads are in French: "le 14 janvier 2027", masthead "Le jeudi 14 janvier 2027".
  const fr = (iso, opts) => new Date(iso + "T12:00:00Z").toLocaleDateString("fr-CA", { timeZone: "UTC", ...opts });
  R.runDate = () => "le " + fr(R.data.paper.date, { day: "numeric", month: "long", year: "numeric" });
  R.mastDate = () => { const t = fr(R.data.paper.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }); return "Le " + t; };

  // "Add an article": approved articles of this paper not in the issue yet, whatever their date.
  R.saveStyles = async styles => {
    const r = await fetch(`/api/print/styles?paper=${encodeURIComponent(R.paperId)}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ styles }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { window.BOToast("Styles not saved. Please try again."); return false; }
    R.styles = d.styles; R.stylesBy = d.updatedBy || ""; return true;
  };
  R.choices = async () => {
    const r = await fetch(`/api/print/issues/${encodeURIComponent(id)}/articles`, { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    return r.ok ? d.choices || [] : null;
  };
  R.addArticle = async article => {
    const r = await fetch(`/api/print/issues/${encodeURIComponent(id)}/articles`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ article, add: true }) });
    return r.ok;
  };

  R.load = async () => {
    try {
      const r = await fetch(`/api/print/issues/${encodeURIComponent(id)}/layout`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "server");
      const tpl = window.BOProd._x.PRINT_PAPERS.find(p => p.id === PROTO_ID[d.issue.paper]);
      R.paperId = d.issue.paper;
      // Page templates: the team's and the built-in ones (from the paper's InDesign issues). Without them the
      // automatic layout still works as before.
      try {
        const t = await (await fetch(`/api/print/templates?paper=${encodeURIComponent(d.issue.paper)}`, { cache: "no-store" })).json();
        R.templates = t.templates || []; R.ownDesign = t.ownDesign !== false;
      } catch { R.templates = []; }
      // The paper's text styles (like InDesign paragraph styles): body, headline, standfirst, byline, caption.
      try {
        const st = await (await fetch(`/api/print/styles?paper=${encodeURIComponent(d.issue.paper)}`, { cache: "no-store" })).json();
        R.styles = st.styles || null; R.styleFonts = st.fonts || {}; R.styleDefaults = st.defaults || null; R.stylesBy = st.updatedBy || "";
      } catch { R.styles = null; }
      // The standfirst (summary) is set under the headline; the body flows in the columns.
      const text = Object.fromEntries(d.texts.map(x => [x.id, x.body || ""]));
      const deck = Object.fromEntries(d.texts.map(x => [x.id, x.summary || ""]));
      const media = Object.fromEntries(d.texts.map(x => [x.id, x.media || []]));
      // Each photo's shape (height ÷ width), known before the pages are laid out. A slow or missing one is not waited for.
      const shape = m => new Promise(done => { const im = new Image(); im.onload = () => { if (im.naturalWidth) m.r = im.naturalHeight / im.naturalWidth; done(); }; im.onerror = done; im.src = `/api/newsroom/media/${encodeURIComponent(m.file)}`; });
      await Promise.race([Promise.all(Object.values(media).flat().map(shape)), new Promise(done => setTimeout(done, 6000))]);
      const ready = d.articles.filter(a => a.ready);
      R.data = {
        paper: { ...tpl, pages: d.issue.pages, date: d.issue.date, adDeadline: d.issue.adDeadline, printerDeadline: d.issue.printerDeadline },
        // A missing file still holds its booked space: it is placed, and flagged.
        ads: d.ads.map(a => ({ id: a.id, name: a.advertiser, size: a.size, colour: a.colour, position: a.position || "any", file: a.file ? "ok" : "awaiting", ftype: a.file ? a.file.type : "" })),
        stories: d.articles.map(a => ({
          id: a.id, title: a.title || "Untitled", words: Math.max(1, a.words), photos: a.photos, brief: a.words < 150,
          author: a.author, front: a === ready[0], status: a.ready ? "Ready" : "Editing", text: text[a.id] || "", deck: deck[a.id] || "", media: media[a.id] || [],
        })),
      };
      R.versions = d.versions || [];
      // View only once the issue is sent to the printer
      R.readOnly = d.canSave === false; R.released = !!d.issue.released;
      if (d.saved) { R.saved = d.saved.doc; R.rev = d.saved.rev; R.savedBy = d.saved.savedBy; R.savedAt = d.saved.savedAt; }
    } catch (e) {
      R.failed = e.message === "forbidden" ? "forbidden" : e.message === "notFound" ? "notFound" : "server";
    }
    window.BOGo && window.BOGo(location.hash.slice(1) === "builder" ? "builder" : "production");
  };

  /** Changes the edition's number of pages, then opens it again: the pages are laid out afresh. */
  R.setPages = async pages => {
    const u = `/api/print/issues/${encodeURIComponent(id)}`;
    try {
      const cur = await fetch(u, { cache: "no-store" }).then(r => (r.ok ? r.json() : null));
      const r = cur && await fetch(u, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ rev: cur.issue.rev, pages }) });
      if (r && r.ok) { R.dirty = false; location.reload(); return; }
    } catch { /* said below */ }
    window.BOToast("The number of pages was not changed. Please try again.");
  };

  R.save = async doc => {
    if (R.readOnly) return window.BOToast(R.released ? "This edition was sent to the printer: its pages are locked." : "View only: these pages cannot be saved.");
    if (R.saving) return;
    R.saving = true;
    try {
      const r = await fetch(`/api/print/issues/${encodeURIComponent(id)}/layout`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ doc, rev: R.rev }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return window.BOToast(d.error === "conflict" ? "Someone else saved these pages. Reload to see their version." : d.error === "released" ? "This edition was sent to the printer: its pages are locked." : "Not saved. Please try again.");
      R.rev = d.rev; R.savedBy = d.savedBy; R.savedAt = d.savedAt; R.dirty = false;
      R.versions.unshift({ rev: d.rev, savedBy: d.savedBy, savedAt: d.savedAt });
      window.BOToast("Pages saved.");
    } catch { window.BOToast("Not saved: the Hub did not answer."); } finally { R.saving = false; }
  };

  /** An earlier save, to open as a draft. */
  R.loadVersion = async rev => {
    try {
      const r = await fetch(`/api/print/issues/${encodeURIComponent(id)}/layout?rev=${rev}`, { cache: "no-store" });
      if (r.ok) return await r.json();
    } catch {}
    window.BOToast("That version could not be opened.");
    return null;
  };
  /** Saves a page's arrangement as a template for this paper, for the whole team. */
  R.saveTemplate = async (name, slots, front) => {
    const r = await fetch("/api/print/templates", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ paper: R.paperId, name, slots, front }) }).catch(() => null);
    if (!r || !r.ok) { window.BOToast("The template was not saved."); return false; }
    const { id } = await r.json();
    R.templates.unshift({ id, name, front, slots, builtIn: false, source: "Saved by you" });
    window.BOToast(`Template "${name}" saved for the team.`);
    return true;
  };
  R.hideTemplate = async id => {
    const r = await fetch(`/api/print/templates/${encodeURIComponent(id)}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ hidden: true }) }).catch(() => null);
    if (!r || !r.ok) { window.BOToast("The template was not removed."); return false; }
    R.templates = R.templates.filter(t => t.id !== id);
    window.BOToast("Template removed from the list.");
    return true;
  };
  R.when = iso => new Date(iso).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" });

  // Leaving with unsaved page edits asks first.
  addEventListener("beforeunload", e => { if (R.dirty) e.preventDefault(); });
  return R;
})();
