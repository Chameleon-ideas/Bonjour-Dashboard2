/* The page editor on its own, full screen, for one issue (/print/<id>/pages). printlive.js loads the issue; the
   editor (editor.js) works on it; ← goes back to the issue's plan. */
(() => {
  "use strict";
  const page = document.getElementById("page");
  const R = window.BOReal;
  let t;
  window.BOToast = msg => { const el = document.getElementById("toast"); el.textContent = msg; el.classList.add("show"); clearTimeout(t); t = setTimeout(() => el.classList.remove("show"), 2600); };
  if (!R) { page.innerHTML = '<div class="card span-12"><h2>No issue given</h2><p class="sub">Open an issue from Print, then "Lay out pages".</p><a class="mini" href="/print">Print issues</a></div>'; return; }
  let ready = false;
  function show() {
    page.innerHTML = window.BOEditor.render();
    window.BOEditor.mount();
    ready = !!R.data;
    if (R.data) document.title = `Pages · ${R.data.paper.name} · ${R.dayShort(R.data.paper.date)}`;
  }
  // printlive.js calls this once the issue is loaded; the editor's ← calls it to leave.
  window.BOGo = pg => { if (ready && pg !== "builder") location.assign(`/print/${encodeURIComponent(R.id)}`); else show(); };
  show();
})();
