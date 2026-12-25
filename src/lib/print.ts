// Print issues and print ads: shared rules, safe for server and browser.
// Measurements come from Le Métropolitain's printer PDFs (3 and 10 Dec 2026), as in the dashboard prototype
// (public/prod.js): tabloid page, ads on the rate card's 10 columns × 200 agate lines, text on 5 columns
// (1 text column = 2 ad columns), body 10.5/12 pt at about 5.2 words a line.

import type { PaperId } from "./data";
import type { Role } from "./newsroom";

export const PRINT_PAPERS: { id: PaperId; name: string; pages: number }[] = [
  { id: "metropolitain", name: "Le Métropolitain", pages: 12 },
  { id: "regional", name: "Le Régional", pages: 12 },
  { id: "rempart", name: "Le Rempart", pages: 12 },
  { id: "laction", name: "L'Action", pages: 8 },
];
export const PRINT_PAPER_IDS = PRINT_PAPERS.map((p) => p.id);
export const printPaper = (id: string) => PRINT_PAPERS.find((p) => p.id === id);

export const PAGE_COUNTS = [4, 8, 12, 16, 20, 24] as const;

/** Rate-card sizes: [ad columns, agate lines]. The first shape is the usual one. */
export const AD_SIZES: Record<string, [number, number][]> = {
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
  Card: [[4, 28]],
};
export const AD_SIZE_NAMES = Object.keys(AD_SIZES);

/** Under 150 dots per inch a picture prints blurry. One ad column is 1 in wide, an agate line 5.04 pt. */
export const PRINT_DPI = 150;
/** A size's space in inches, the fewest pixels that print sharp enough, and the best number (300 per inch). */
export function printPixels(size: string) {
  const [c, l] = AD_SIZES[size]?.[0] ?? [0, 0], inch = { w: c, h: (l * 5.04) / 72 };
  const at = (dpi: number) => ({ w: Math.ceil(inch.w * dpi), h: Math.ceil(inch.h * dpi) });
  return { inch, min: at(PRINT_DPI), best: at(PRINT_DPI * 2) };
}
/** The pixels a picture needs to be sharp at this size, or null when this one has enough. */
export function printTooSmall(size: string, w: number, h: number) {
  if (!AD_SIZES[size]) return null;
  const need = printPixels(size).min;
  return w >= need.w || h >= need.h ? null : need;
}

/** Who plans issues, and who books print ads. */
export const PLANNERS: Role[] = ["editor", "owner"];
/** Who lays out the pages. */
export const LAYOUT: Role[] = ["editor", "owner"];
/** Who may open the pages. */
export const PAGE_VIEWERS: Role[] = LAYOUT;
export const BOOKERS: Role[] = ["sales", "owner"];
/** Who may add or replace a print ad's file: those who book it and the desk (files often arrive by email).
 *  Booking stays with BOOKERS. */
export const FILERS: Role[] = ["sales", "editor", "owner"];

export interface Issue {
  /** `${paper}-${date}` */
  id: string;
  rev: number;
  paper: PaperId;
  /** Publication day, YYYY-MM-DD. */
  date: string;
  pages: number;
  /** Last day to book and send print ads. */
  adDeadline: string;
  /** When the pages go to the printer. */
  printerDeadline: string;
  notes: string;
  /** Articles put in this issue by hand ("Add an article"), whatever their publication date. */
  added?: string[];
  /** Marked as sent to the printer: the pages are locked until it is reopened. */
  released?: { by: string; at: string };
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

/** Premium places sold in print: the front page (a strip under the stories), page 3, the back page. */
export const AD_POSITIONS = ["any", "front", "p3", "back"] as const;
export type AdPosition = (typeof AD_POSITIONS)[number];
/** The page an ad was sold on, in an edition of `pages` pages; null = anywhere. */
export const positionPage = (pos: AdPosition | undefined, pages: number) => (pos === "front" ? 1 : pos === "p3" ? 3 : pos === "back" ? pages : null);

export interface PrintAdFile {
  name: string;
  type: "pdf" | "jpg" | "png" | "tif";
  size: number;
  by: string;
  at: string;
}

export interface PrintAd {
  id: string;
  rev: number;
  advertiser: string;
  paper: PaperId;
  /** Issue dates it runs in, YYYY-MM-DD, sorted. */
  dates: string[];
  size: string;
  colour: boolean;
  /** Where it was sold: anywhere (default), or a premium page. Missing on ads booked before 2026-12-22 = anywhere. */
  position?: AdPosition;
  /** CAD before tax for all its dates. null = not entered. */
  price: number | null;
  notes: string;
  file: PrintAdFile | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  /** Cancelled: hidden, kept. */
  deletedAt?: string;
}

/** Where a booked ad stands for one of its dates: no edition yet (or none was made), in the edition but on no page,
 *  on a saved page, sent to the printer with it, or sent without it. */
export interface AdPlace {
  state: "waiting" | "none" | "offPage" | "onPage" | "sent" | "missed";
  pages: number[];
  issue: string;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isIsoDate = (s: unknown): s is string => typeof s === "string" && ISO.test(s) && !Number.isNaN(Date.parse(s + "T12:00:00Z"));
export const shiftDate = (iso: string, days: number) => new Date(Date.parse(iso + "T12:00:00Z") + days * 86_400_000).toISOString().slice(0, 10);

/** Today in Ontario, where the papers come out, wherever the person or the server is. (UTC is already tomorrow there
 *  from 7 or 8 p.m.) */
export const ontarioToday = (at = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);

/** The article was approved after this edition went to the printer: it is not in it, and needs a later one. */
export const missedEdition = (issue: Pick<Issue, "released">, approvedAt: string) => !!issue.released && approvedAt > issue.released.at;

// ---------- Space estimate, in ad-grid units (one ad column × one agate line) ----------
const LINES = 200, COLS = 10;
const AGATE_PER_TEXT_LINE = 12 / 5.04; // 12 pt leading on a 5.04 pt agate line
const WORDS_PER_LINE = 5.2;
/** Masthead, page headers and fixed features (staff box, puzzles…), measured from the two editions: about 12%. */
const FURNITURE = 0.12;

export const pageArea = (pages: number) => pages * COLS * LINES * (1 - FURNITURE);
export const adArea = (size: string) => {
  const s = AD_SIZES[size]?.[0];
  return s ? s[0] * s[1] : 0;
};
/** A story set on one text column (2 ad columns): its text, a headline, and each photo at 2 columns × 60 lines. */
export const storyArea = (words: number, photos: number) =>
  Math.round((words / WORDS_PER_LINE) * AGATE_PER_TEXT_LINE * 2 + 2 * 24 + Math.min(photos, 3) * 2 * 60);

export interface PagesDone {
  pages: number;
  approved: number;
  /** Pages were laid out and saved at least once. */
  saved: boolean;
}
/** How far an edition's pages are, from its last saved pages (the JSON the page editor saves). */
export function pagesDone(doc: string | undefined, planned: number): PagesDone {
  if (doc === undefined) return { pages: planned, approved: 0, saved: false };
  try {
    const pages = (JSON.parse(doc) as { pages?: { approved?: boolean }[] }).pages ?? [];
    return { pages: pages.length || planned, approved: pages.filter((p) => p.approved).length, saved: true };
  } catch {
    return { pages: planned, approved: 0, saved: true };
  }
}
