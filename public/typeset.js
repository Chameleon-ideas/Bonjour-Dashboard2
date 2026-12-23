/* Altomédia Hub · Text setting for the page editor.
   Measures real text in the browser, with the page's own fonts, so each column holds whole lines only:
   paragraphs flow from column to column and frame to frame, a paragraph split at the foot of a column carries on in
   the next one, and what does not fit is counted (overset), as in InDesign. Results are cached by content and size. */
window.BOType = (() => {
  "use strict";
  let box = null;
  const cache = new Map();
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  // Same as the page's text blocks (styles.css, .col.set): nothing inherited may change line breaks.
  const NORM = "letter-spacing:normal;word-spacing:normal;font-kerning:normal;font-variant:normal;text-transform:none;white-space:normal;text-indent:0;";
  function measurer() {
    if (!box) {
      box = document.createElement("div");
      box.setAttribute("lang", "fr");
      box.setAttribute("aria-hidden", "true");
      box.style.cssText = "position:absolute;left:-20000px;top:0;visibility:hidden;pointer-events:none";
      document.body.appendChild(box);
    }
    return box;
  }
  /** Height in page units of some HTML set in a box of this width and CSS. */
  function height(html, width, css) {
    const b = measurer();
    b.className = "bt-measure";
    b.setAttribute("style", `position:absolute;left:-20000px;top:0;visibility:hidden;pointer-events:none;width:${width}px;${NORM}${css}`);
    b.innerHTML = html;
    return b.getBoundingClientRect().height;
  }

  /** A short fingerprint of a text, so a cached result is reused only for the same words. */
  function hash(t) { let h = 2166136261; for (let k = 0; k < t.length; k++) h = Math.imul(h ^ t.charCodeAt(k), 16777619); return `${t.length}.${(h >>> 0).toString(36)}`; }
  /** French typography: no line break inside "21 h", "15 %", "« mot »", "1 000", "M. Dupont", or before ; : ! ?
      (non-breaking spaces, as the printer's typesetting would). */
  const NB = "\u00a0", NNB = "\u202f";
  function fr(t) {
    return String(t || "")
      .replace(/«[ \t]*/g, "«" + NB).replace(/[ \t]*»/g, NB + "»")
      .replace(/[ \t]+([;!?])/g, NNB + "$1").replace(/[ \t]+:/g, NB + ":")
      .replace(/(\d)[ \t]+(?=\d{3}\b)/g, "$1" + NNB)
      .replace(/(\d)[ \t]+(h|min|s|%|\$|€|km|m|cm|kg|g|°C|°|ans|an|ha|L)(?=[\s.,;:!?)»]|$)/g, "$1" + NB + "$2")
      .replace(/\b(M\.|Mme|Mmes|MM\.|Dr|Me|St|Ste|p\.|art\.|no|n°)[ \t]+/g, "$1" + NB);
  }
  // Splits on ordinary spaces only: a non-breaking space keeps its two words together
  const split = p => p.trim().split(/[ \t\r\f\v]+/).filter(Boolean);
  /** Paragraphs of words. Blank lines and single line breaks both start a new paragraph. */
  function words(text) {
    return fr(text).split(/\n+/).map(split).filter(p => p.length);
  }
  /** A subheading: a short line on its own inside the story (not the first), without a sentence's end. */
  const isShort = (raw, k) => k > 0 && raw.length <= 70 && raw.split(/\s+/).length <= 9 && !/[.,;:!?…»"”)]$/.test(raw);

  /** A line of a list (dates, names, results): short, and not a sentence. */
  const isRow = raw => !!raw && raw.length <= 100 && !/[.!?…]$/.test(raw);
  /** Each paragraph's kind: "sub" (a subheading stands alone, with a real paragraph under it), "row" (a line of a list,
      with another next to it: all set alike, never bold), or "". */
  const kinds = raw => raw.map((x, k) => (isRow(x) && ((k > 0 && isRow(raw[k - 1])) || isRow(raw[k + 1])) ? "row" : isShort(x, k) && k + 1 < raw.length ? "sub" : ""));

  /** Body text CSS: the style's font CSS, justified and hyphenated. */
  const bodyCss = s => `${s.css}text-align:justify;hyphens:auto;-webkit-hyphens:auto;`;
  /** One paragraph segment: indented unless it is the story's first paragraph or carries on from the column before;
      justified to the end when it carries on into the next column. */
  const seg = (ws, first, cont, split, sh, top, row) => `<p class="tp${first || cont || sh || row ? " ni" : ""}${split ? " sp" : ""}${sh ? " sh" : ""}${sh && top ? " top" : ""}${row ? " row" : ""}">${esc(ws.join(" "))}</p>`;
  // Subheadings: bold, not justified, one blank line above (none at the top of a column), so lines stay on the grid
  const PCSS = `<style>.bt-measure p{margin:0}.bt-measure p.tp:not(.ni){text-indent:1em}.bt-measure p.sp{text-align-last:justify}.bt-measure p.sh{font-weight:700;text-align:left;hyphens:manual;-webkit-hyphens:manual;padding-top:var(--lead)}.bt-measure p.sh.top{padding-top:0}.bt-measure p.row{text-align:left;text-align-last:left;hyphens:manual;-webkit-hyphens:manual}</style>`;

  /**
   * Flows a story's text through columns, in order.
   * cols: [{ w, h }] width and height of each column, in page units; style: { css (font, size, line height), lead }.
   * Returns { cols: [{ html, lines }], left (words not set), placed (words set), empty (unused lines at the end) }.
   */
  function flow(key, text, cols, style) {
    const ck = `${key}|${style.css}|${style.lead}|${cols.map(c => `${Math.round(c.w)}x${Math.round(c.h)}`).join(",")}|${hash(String(text))}`;
    if (cache.has(ck)) return cache.get(ck);
    const raw = fr(text).split(/\n+/).map(x => x.trim()).filter(x => split(x).length);
    const P = raw.map(split), KD = kinds(raw), css = bodyCss(style) + `--lead:${style.lead}px;`;
    let p = 0, w = 0, placed = 0;
    const out = [];
    for (const c of cols) {
      const maxLines = Math.max(0, Math.floor((c.h + 0.5) / style.lead));
      let room = maxLines * style.lead, html = "", used = 0;
      while (p < P.length && room >= style.lead - 0.5) {
        const rest = P[p].slice(w);
        const first = p === 0 && w === 0, cont = w > 0, sh = KD[p] === "sub" && w === 0, row = KD[p] === "row", top = used === 0;
        const hAll = height(PCSS + seg(rest, first, cont, false, sh, top, row), c.w, css);
        // A subheading is never split, and never left at the foot of a column without two lines of text under it
        if (sh && hAll + 2 * style.lead > room + 0.5 && !top) { room = 0; continue; }
        if (hAll <= room + 0.5) {
          html += seg(rest, first, cont, false, sh, top, row); room -= hAll; used += hAll; placed += rest.length; p++; w = 0;
          continue;
        }
        if (sh) { room = 0; continue; }
        // Part of the paragraph: the most words that fit the lines left
        let lo = 0, hi = rest.length;
        while (lo < hi) {
          const mid = (lo + hi + 1) >> 1;
          if (height(PCSS + seg(rest.slice(0, mid), first, cont, true, false, false, row), c.w, css) <= room + 0.5) lo = mid; else hi = mid - 1;
        }
        if (lo > 0) {
          const hPart = height(PCSS + seg(rest.slice(0, lo), first, cont, true, false, false, row), c.w, css);
          html += seg(rest.slice(0, lo), first, cont, true, false, false, row); used += hPart; placed += lo; w += lo;
        }
        room = 0;
      }
      out.push({ html, lines: Math.round(used / style.lead), max: maxLines });
    }
    const total = P.reduce((n, x) => n + x.length, 0);
    let empty = 0;
    for (let k = out.length - 1; k >= 0; k--) { empty += out[k].max - out[k].lines; if (out[k].lines) break; }
    const r = { cols: out, left: total - placed, placed, total, empty };
    cache.set(ck, r);
    if (cache.size > 600) cache.delete(cache.keys().next().value);
    return r;
  }

  /** Lines a short text takes at this width (headlines, standfirsts, captions). */
  function linesOf(text, width, css, lead) {
    const k = `L|${width}|${css}|${text}`;
    if (!cache.has(k)) cache.set(k, Math.max(1, Math.round(height(esc(text), width, css) / lead)));
    return cache.get(k);
  }

  /** Width a short text takes on one line (a byline). */
  function textWidth(text, css) {
    const k = `TW|${css}|${text}`;
    if (!cache.has(k)) {
      const b = measurer();
      b.setAttribute("style", `position:absolute;left:-20000px;top:0;visibility:hidden;pointer-events:none;width:auto;white-space:nowrap;${css}`);
      b.textContent = text;
      cache.set(k, Math.ceil(b.getBoundingClientRect().width) + 2);
    }
    return cache.get(k);
  }

  return { flow, linesOf, height, textWidth, words, fr, reset: () => cache.clear(), PCSS };
})();
