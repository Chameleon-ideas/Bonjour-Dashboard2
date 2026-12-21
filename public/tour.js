/* Guided tour of Print production. Starts on its own the first 3 visits; "How it works" replays it. */
window.BOTour = (() => {
  "use strict";
  const KEY = "bo-prod-tour-runs", AUTO_RUNS = 3, PAGES = ["production", "builder", "learned"];
  const STEPS = [
    { page: "production", sel: ".pp-tabs", title: "Pick the paper", body: "Each paper has its own template and its own weekly edition. Switch between them here." },
    { page: "production", sel: ".pipeline", title: "The week runs on its own", body: "Friday: ads are checked and placed. Monday and Tuesday: stories flow in from the planning sheet as they're marked Ready. Wednesday: an editor reviews the pages, then the printer PDF goes out." },
    { page: "production", sel: ".kpi.plate", title: "The colour plate decision", body: "The tool compares what colour advertisers pay with what the 4-page plate costs, and recommends. Turn the plate off to see which ads would print in black and white." },
    { page: "production", sel: "#t-flat", title: "The flat plan, drafted for you", body: "Every page is laid out on the paper's real grid: 5 text columns, ads on the rate-card sizes. Yellow means a person should look. A green edge means a colour page. Click any page to open it." },
    { page: "production", sel: "#t-flat [data-act='version']", title: "Versions a, b, c", body: "Like the designer's working files today: one click gives another arrangement to compare." },
    { page: "production", sel: "#t-ads", title: "Ads checked on arrival", body: "Each ad file is checked against its rate-card size and colour. RGB files are converted, wrong sizes go back to sales, missing files get a reminder." },
    { page: "production", sel: "#t-stories", title: "Stories from the planning sheet", body: "The same Google Sheet the team uses today. Word and photo counts come from each story folder, and every story gets a fit check: fits, words over, or words short." },
    { page: "production", sel: "#t-printer", title: "Checked before the printer sees it", body: "Size, colour pages, photo resolution and fonts are checked, then the printer PDF and the web edition go out in one step." },
    { page: "builder", sel: ".ed-stage", title: "The page editor", body: "Each page at real proportions, with margins and the 5 text columns as guides. Click a story or ad to select it, drag to move it, pull an edge to resize it. Everything snaps to the columns and the agate lines, and nothing can overlap an ad." },
    { page: "builder", sel: "#t-inspector", title: "Fine-tune the selection", body: "Change the headline size, photo width and height, or the number of columns, and the fit meter updates as you go. Red +N on the page means words that don't fit, the same as InDesign's overset marker." },
    { page: "builder", sel: ".ed-left", title: "Pages and inbox", body: "Every page with its issue count. The Inbox holds stories and ads not on a page yet: drag one onto an empty area and it fills the space." },
    { page: "builder", sel: ".ed-top", title: "Check, approve, send", body: "Undo, zoom, guides and preview are at the top. “To fix” jumps to the next problem. Approve each page, then Send to printer once every page is approved." },
    { page: "learned", sel: "#t-auto", title: "What's automatic, and what isn't", body: "Built from the files Denis sent. Each step the designer does today, and whether the tool does it, drafts it, or leaves it to a person." },
  ];
  let i = -1, el = null;

  function build() {
    el = document.createElement("div");
    el.className = "tour";
    el.innerHTML = `<div class="tour-spot"></div><div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-t">
      <p class="tour-n"></p><h3 id="tour-t"></h3><p class="tour-b"></p>
      <div class="tour-btns"><button data-t="skip" class="tour-skip">Skip tour</button><span></span><button data-t="back" class="mini">Back</button><button data-t="next" class="mini primary">Next</button></div></div>`;
    el.addEventListener("click", e => { const b = e.target.closest("[data-t]"); if (!b) return; ({ skip: stop, back: () => go(i - 1), next: () => go(i + 1) })[b.dataset.t](); });
    document.body.appendChild(el);
    document.addEventListener("keydown", e => { if (i < 0) return; if (e.key === "Escape") stop(); if (e.key === "ArrowRight") go(i + 1); if (e.key === "ArrowLeft") go(i - 1); });
    window.addEventListener("resize", () => i >= 0 && place());
  }
  function go(n) {
    if (n < 0) return;
    if (n >= STEPS.length) return stop();
    i = n;
    const cur = location.hash.slice(1) || "overview";
    if (cur !== STEPS[i].page) window.BOGo(STEPS[i].page); // afterRender will place it
    else place(true);
  }
  function place(scroll) {
    const s = STEPS[i], t = document.querySelector(s.sel);
    if (!t) return;
    if (scroll) t.scrollIntoView({ block: "center", behavior: "instant" });
    const r = t.getBoundingClientRect(), pad = 8;
    const spot = el.querySelector(".tour-spot"), card = el.querySelector(".tour-card");
    Object.assign(spot.style, { left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px" });
    el.querySelector(".tour-n").textContent = `Step ${i + 1} of ${STEPS.length}`;
    el.querySelector("#tour-t").textContent = s.title;
    el.querySelector(".tour-b").textContent = s.body;
    el.querySelector("[data-t=back]").disabled = i === 0;
    el.querySelector("[data-t=next]").textContent = i === STEPS.length - 1 ? "Done" : "Next";
    el.classList.add("on");
    const cw = card.offsetWidth, ch = card.offsetHeight, vw = innerWidth, vh = innerHeight;
    let top = r.bottom + 16, left = Math.min(Math.max(16, r.left), vw - cw - 16);
    if (top + ch > vh - 16) top = r.top - ch - 16;
    if (top < 16) { top = Math.max(16, Math.min(vh - ch - 16, r.top + 16)); left = Math.min(vw - cw - 16, r.right + 16 > vw - cw ? 16 : r.right + 16); }
    Object.assign(card.style, { top: top + "px", left: left + "px" });
    el.querySelector("[data-t=next]").focus({ preventScroll: true });
  }
  function start(fromPage) { if (!el) build(); const k = fromPage ? STEPS.findIndex(s => s.page === fromPage) : 0; go(Math.max(0, k)); }
  function stop() { i = -1; el && el.classList.remove("on"); }
  function afterRender(page) {
    // "How it works" button on Print production pages
    let b = document.getElementById("tour-btn");
    if (!b) {
      b = document.createElement("button"); b.id = "tour-btn"; b.className = "pill tour-pill"; b.textContent = "How it works";
      b.addEventListener("click", () => start()); document.querySelector(".top-right").prepend(b);
    }
    b.hidden = !PAGES.includes(page);
    if (i >= 0) { if (STEPS[i].page === page) requestAnimationFrame(() => place(true)); return; }
    if (PAGES.includes(page)) {
      const runs = +(localStorage.getItem(KEY) || 0);
      if (!window.BOReal && runs < AUTO_RUNS && !sessionStorage.getItem(KEY)) { localStorage.setItem(KEY, runs + 1); sessionStorage.setItem(KEY, "1"); setTimeout(() => start(page), 400); }
    }
  }
  return { start, afterRender };
})();
