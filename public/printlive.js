/* Print production on a real issue. Opened from an issue's plan in the Hub as /?issue=<id>#production.
   Loads the issue (the newsroom's articles with their text, the booked print ads, the saved pages) and
   hands it to the prototype's layout engine (prod.js) and page editor (editor.js), which then work on it
   and save the pages with PUT /api/print/issues/<id>/layout. Without ?issue= nothing changes. */
window.BOReal = (() => {
  "use strict";
  const id = new URLSearchParams(location.search).get("issue");
  if (!id || !/^[a-z]+-\d{4}-\d{2}-\d{2}$/.test(id)) return null;
  const PROTO_ID = { metropolitain: "metro", regional: "regional", rempart: "rempart", laction: "laction" };
  const R = { id, data: null, failed: "", saved: null, rev: 0, dirty: false, savedBy: "", savedAt: "", versions: [] };

  const day = (iso, opts) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-CA", { timeZone: "UTC", ...opts });
  R.dayLong = iso => day(iso, { weekday: "long", month: "long", day: "numeric" });
  R.dayShort = iso => day(iso, { weekday: "short", month: "short", day: "numeric" });
  // The paper's own running heads are in French: "le 14 janvier 2027", masthead "Le jeudi 14 janvier 2027".
  const fr = (iso, opts) => new Date(iso + "T12:00:00Z").toLocaleDateString("fr-CA", { timeZone: "UTC", ...opts });
  R.runDate = () => "le " + fr(R.data.paper.date, { day: "numeric", month: "long", year: "numeric" });
  R.mastDate = () => { const t = fr(R.data.paper.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }); return "Le " + t; };

  R.load = async () => {
    try {
      const r = await fetch(`/api/print/issues/${encodeURIComponent(id)}/layout`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "server");
      const tpl = window.BOProd._x.PRINT_PAPERS.find(p => p.id === PROTO_ID[d.issue.paper]);
      const text = Object.fromEntries(d.texts.map(x => [x.id, [x.summary, x.body].filter(Boolean).join("\n\n")]));
      const ready = d.articles.filter(a => a.ready);
      R.data = {
        paper: { ...tpl, pages: d.issue.pages, date: d.issue.date, adDeadline: d.issue.adDeadline, printerDeadline: d.issue.printerDeadline },
        // A missing file still holds its booked space: it is placed, and flagged.
        ads: d.ads.map(a => ({ id: a.id, name: a.advertiser, size: a.size, colour: a.colour, file: a.file ? "ok" : "awaiting" })),
        stories: d.articles.map(a => ({
          id: a.id, title: a.title || "Untitled", words: Math.max(1, a.words), photos: a.photos, brief: a.words < 150,
          author: a.author, front: a === ready[0], status: a.ready ? "Ready" : "Editing", text: text[a.id] || "",
        })),
      };
      R.versions = d.versions || [];
      if (d.saved) { R.saved = d.saved.doc; R.rev = d.saved.rev; R.savedBy = d.saved.savedBy; R.savedAt = d.saved.savedAt; }
    } catch (e) {
      R.failed = e.message === "forbidden" ? "forbidden" : e.message === "notFound" ? "notFound" : "server";
    }
    window.BOGo && window.BOGo(location.hash.slice(1) === "builder" ? "builder" : "production");
  };

  R.save = async doc => {
    try {
      const r = await fetch(`/api/print/issues/${encodeURIComponent(id)}/layout`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ doc, rev: R.rev }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return window.BOToast(d.error === "conflict" ? "Someone else saved these pages. Reload to see their version." : "Not saved. Please try again.");
      R.rev = d.rev; R.savedBy = d.savedBy; R.savedAt = d.savedAt; R.dirty = false;
      R.versions.unshift({ rev: d.rev, savedBy: d.savedBy, savedAt: d.savedAt });
      window.BOToast("Pages saved.");
    } catch { window.BOToast("Not saved: the Hub did not answer."); }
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
  R.when = iso => new Date(iso).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" });

  // Leaving with unsaved page edits asks first.
  addEventListener("beforeunload", e => { if (R.dirty) e.preventDefault(); });
  return R;
})();
