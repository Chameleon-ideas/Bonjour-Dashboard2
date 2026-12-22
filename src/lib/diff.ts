// Word-level differences between two texts, for "Show changes" on an article (tracked changes).

export type Part = { op: "=" | "+" | "-"; text: string };

/** Words, spaces and line breaks as separate pieces, so a change is shown word by word and paragraphs stay put. */
const pieces = (s: string) => s.match(/\n+|[^\S\n]+|[^\s]+/g) ?? [];

/** The shortest edit from `a` to `b` (Myers' algorithm), as kept, added and removed text. */
export function diffWords(a: string, b: string): Part[] {
  const x = pieces(a), y = pieces(b);
  // The unchanged start and end are skipped: most edits touch a small part of a long article
  let s = 0;
  while (s < x.length && s < y.length && x[s] === y[s]) s++;
  let e = 0;
  while (e < x.length - s && e < y.length - s && x[x.length - 1 - e] === y[y.length - 1 - e]) e++;
  const A = x.slice(s, x.length - e), B = y.slice(s, y.length - e);
  const n = A.length, m = B.length, max = n + m, off = max + 1;
  const v = new Int32Array(2 * max + 3);
  // Each step keeps only the diagonals it can reach (-d..d), so memory grows with the edit, not with the text
  const trace: { base: number; row: Int32Array }[] = [];
  let done = n === 0 && m === 0;
  for (let d = 0; d <= max && !done; d++) {
    if (d > MAX_EDIT) {
      // Rewritten rather than edited: shown as the old part removed and the new part added
      const mid: Part[] = [...(n ? [{ op: "-" as const, text: A.join("") }] : []), ...(m ? [{ op: "+" as const, text: B.join("") }] : [])];
      return join([...x.slice(0, s).map((t) => ({ op: "=" as const, text: t })), ...mid, ...y.slice(y.length - e).map((t) => ({ op: "=" as const, text: t }))]);
    }
    trace.push({ base: off - d - 1, row: v.slice(off - d - 1, off + d + 2) });
    for (let k = -d; k <= d; k += 2) {
      let i = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
      let j = i - k;
      while (i < n && j < m && A[i] === B[j]) {
        i++;
        j++;
      }
      v[off + k] = i;
      if (i >= n && j >= m) {
        done = true;
        break;
      }
    }
  }
  // Walk back through the saved rows to recover the edit
  const out: Part[] = [];
  let i = n, j = m;
  for (let d = trace.length - 1; d >= 0 && (i > 0 || j > 0); d--) {
    const { base, row } = trace[d], k = i - j;
    const at = (kk: number) => row[off + kk - base];
    const prevK = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1;
    const pi = at(prevK), pj = pi - prevK;
    while (i > pi && j > pj) {
      out.push({ op: "=", text: A[--i] });
      j--;
    }
    if (d > 0) {
      if (i === pi) out.push({ op: "+", text: B[--j] });
      else out.push({ op: "-", text: A[--i] });
    }
  }
  while (i > 0 && j > 0) {
    out.push({ op: "=", text: A[--i] });
    j--;
  }
  out.reverse();
  const all: Part[] = [...x.slice(0, s).map((t) => ({ op: "=" as const, text: t })), ...out, ...y.slice(y.length - e).map((t) => ({ op: "=" as const, text: t }))];
  return join(all);
}

/** Above this many word changes the text counts as rewritten: keeps the work small on a long article. */
const MAX_EDIT = 2000;

/** Neighbouring pieces of the same kind joined into one. */
function join(all: Part[]): Part[] {
  const merged: Part[] = [];
  for (const p of all) {
    const last = merged[merged.length - 1];
    if (last && last.op === p.op) last.text += p.text;
    else merged.push({ ...p });
  }
  return merged;
}

/** How many places were changed (a removal next to an addition counts once). */
export const changeCount = (parts: Part[]) => parts.filter((p, k) => p.op !== "=" && !(p.op === "+" && parts[k - 1]?.op === "-")).length;
