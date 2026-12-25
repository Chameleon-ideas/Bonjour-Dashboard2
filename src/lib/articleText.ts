/** The article's text cut into paragraphs and subheadings: what is sent to the websites, and what the preview shows. */
export type Block = { sub: true; text: string } | { sub: false; lines: string[] };

/** A subheading, as on the printed page (`kinds` in public/typeset.js): a short line on its own inside the story,
 * without a sentence's end, with a paragraph under it. Lines of a list (one after the other) are not. */
function isSubhead(lines: string[], k: number) {
  const row = (x: string | undefined) => !!x && x.length <= 100 && !/[.!?…]$/.test(x);
  const x = lines[k];
  if (k === 0 || k + 1 >= lines.length || (row(x) && (row(lines[k - 1]) || row(lines[k + 1])))) return false;
  return x.length <= 70 && x.split(/\s+/).length <= 9 && !/[.,;:!?…»"”)]$/.test(x);
}

export function textBlocks(body: string): Block[] {
  const groups = body.split(/\n\s*\n/).map((p) => p.split("\n").map((x) => x.trim()).filter(Boolean)).filter((g) => g.length);
  const lines = groups.flat();
  let k = 0;
  return groups.flatMap((g) => {
    const out: Block[] = [];
    let run: string[] = [];
    const flush = () => {
      if (run.length) out.push({ sub: false, lines: run });
      run = [];
    };
    for (const x of g) {
      if (isSubhead(lines, k++)) {
        flush();
        out.push({ sub: true, text: x });
      } else run.push(x);
    }
    flush();
    return out;
  });
}

/** The line under a photo. */
export const captionOf = (m: { caption: string; credit: string }) => [m.caption, m.credit].filter(Boolean).join(" · ");
