// Paper styles for the print page editor: like InDesign's paragraph styles, one set per paper.
// Fonts are limited to those the Hub serves (public/fonts) and common system ones, so what is measured on screen is
// what is printed.

export const STYLE_FONTS = {
  serif: { label: "Source Serif 4", css: '"Source Serif 4", Georgia, serif' },
  caslon: { label: "Libre Caslon Display", css: '"Libre Caslon Display", Georgia, serif' },
  bookman: { label: "Bookman (system)", css: '"Bookman Old Style", "URW Bookman", "Source Serif 4", Georgia, serif' },
  georgia: { label: "Georgia (system)", css: "Georgia, serif" },
  sans: { label: "Archivo", css: "Archivo, Arial, sans-serif" },
} as const;
export type StyleFont = keyof typeof STYLE_FONTS;

export interface TextStyle {
  font: StyleFont;
  /** Points (page units). */
  size: number;
  /** Line spacing in points. */
  lead: number;
  bold: boolean;
  italic: boolean;
}
export interface PaperStyles {
  body: TextStyle;
  head: TextStyle & { front: number };
  deck: TextStyle;
  byline: TextStyle;
  caption: TextStyle;
}

export const DEFAULT_STYLES: PaperStyles = {
  body: { font: "serif", size: 10.5, lead: 12, bold: false, italic: false },
  head: { font: "bookman", size: 29.24, lead: 29, bold: true, italic: false, front: 70 },
  deck: { font: "serif", size: 13, lead: 15, bold: false, italic: true },
  byline: { font: "serif", size: 10, lead: 12, bold: true, italic: false },
  caption: { font: "sans", size: 8.5, lead: 10, bold: true, italic: false },
};

const LIMITS: Record<keyof PaperStyles, [number, number]> = { body: [7, 14], head: [12, 96], deck: [8, 24], byline: [7, 14], caption: [6, 12] };

/** A clean copy of styles sent by a browser: unknown fonts, sizes out of range and stray keys are dropped. */
export function cleanStyles(input: unknown): PaperStyles {
  const i = (input ?? {}) as Record<string, Record<string, unknown>>;
  const out = structuredClone(DEFAULT_STYLES) as PaperStyles;
  for (const k of Object.keys(DEFAULT_STYLES) as (keyof PaperStyles)[]) {
    const s = i[k];
    if (!s || typeof s !== "object") continue;
    const [lo, hi] = LIMITS[k];
    const num = (v: unknown, a: number, b: number, d: number) => (typeof v === "number" && isFinite(v) ? Math.min(b, Math.max(a, Math.round(v * 100) / 100)) : d);
    const t = out[k] as TextStyle & { front?: number };
    if (typeof s.font === "string" && s.font in STYLE_FONTS) t.font = s.font as StyleFont;
    t.size = num(s.size, lo, hi, t.size);
    t.lead = num(s.lead, lo, hi * 1.4, t.lead);
    if (typeof s.bold === "boolean") t.bold = s.bold;
    if (typeof s.italic === "boolean") t.italic = s.italic;
    if (k === "head") t.front = num(s.front, 24, 110, t.front as number);
  }
  return out;
}
