import type { PaperId } from "./data";
import { shiftDate } from "./print";

// When each newspaper comes out, and when articles go online. Set by the admin on the Publishing rules page
// (/rules), stored in meta/publishing_rules. Pure: the browser offers exactly the dates the server works with.

export interface PaperRule {
  /** Weeks between two editions: 1 is every week. */
  every: number;
  /** A date an edition comes out: it sets the weekday, and which weeks when it is not every week. */
  start: string;
  /** The number of the edition that comes out on `start`: the others count from it. */
  number: number;
  /** Regular dates without an edition (holidays). */
  skip: string[];
  /** Editions on other dates. */
  extra: string[];
  pages: number;
  /** Days before the edition, end of day: articles due, ads due, file to the printer. Reminders: nothing is blocked. */
  articleDays: number;
  adDays: number;
  printerDays: number;
}
export type RulePapers = Partial<Record<PaperId, PaperRule>>;
export interface Rules {
  rev: number;
  /** When a dated article goes online, HH:MM, the websites' own time. */
  webTime: string;
  papers: RulePapers;
}

const base = { start: "2026-12-17", number: 1, skip: [], extra: [], articleDays: 2, adDays: 6, printerDays: 1 };
/** As seen on the papers' websites, 2026-12-24 (Docs/current/08): to confirm with the client. */
export const DEFAULT_RULES: Rules = {
  rev: 0,
  webTime: "05:00",
  papers: {
    metropolitain: { ...base, every: 1, pages: 12 },
    regional: { ...base, every: 2, pages: 12 },
    rempart: { ...base, every: 2, pages: 12 },
    laction: { ...base, every: 2, pages: 8 },
  },
};

export const ruleOf = (r: Rules, paper: string): PaperRule => r.papers[paper as PaperId] ?? DEFAULT_RULES.papers[paper as PaperId] ?? DEFAULT_RULES.papers.metropolitain!;

/** On the paper's regular rhythm, whether or not that date is skipped. */
export const isRegular = (r: PaperRule, date: string) => {
  const step = 7 * r.every;
  const days = Math.round((Date.parse(date + "T12:00:00Z") - Date.parse(r.start + "T12:00:00Z")) / 86_400_000);
  return ((days % step) + step) % step === 0;
};
export const isEditionDay = (r: PaperRule, date: string) => r.extra.includes(date) || (isRegular(r, date) && !r.skip.includes(date));

/** An edition's number, counted from the one on `start`. Skipped dates are not counted, added ones are. Null for a date
    that is not in the rules, or before edition 1. */
export function numberOf(r: PaperRule, date: string): number | null {
  if (!r.start || !isEditionDay(r, date)) return null;
  const step = 7 * r.every, back = date < r.start;
  const [from, to] = back ? [date, r.start] : [r.start, date]; // editions counted from `from`, up to but not including `to`
  const days = Math.round((Date.parse(to + "T12:00:00Z") - Date.parse(from + "T12:00:00Z")) / 86_400_000);
  const inside = (d: string) => d >= from && d < to;
  const n =
    (back ? Math.floor(days / step) : Math.ceil(days / step)) -
    r.skip.filter((d) => inside(d) && isRegular(r, d) && !r.extra.includes(d)).length +
    r.extra.filter((d) => inside(d) && !isRegular(r, d)).length;
  const no = back ? r.number - n : r.number + n;
  return no >= 1 ? no : null;
}
/** "Edition 12", or "" without a number. */
export const editionName = (no: number | null | undefined, lang: "fr" | "en") => (no ? `${lang === "fr" ? "Édition" : "Edition"} ${no}` : "");

const FAR = 1500; // days looked through: more than the skipped dates allowed could cover
const seek = (r: PaperRule, from: string, step: 1 | -1) => {
  let d = from;
  for (let k = 0; k < FAR; k++, d = shiftDate(d, step)) if (isEditionDay(r, d)) return d;
  return from;
};
/** The first edition on or after the date. */
export const editionFrom = (r: PaperRule, from: string) => seek(r, from, 1);
/** The next `n` editions, on or after the date. */
export function editionsFrom(r: PaperRule, from: string, n: number) {
  const out: string[] = [];
  for (let d = editionFrom(r, from); out.length < n; d = editionFrom(r, shiftDate(d, 1))) out.push(d);
  return out;
}

/** An article planned after the previous edition, and up to this one's date, goes in this one. `others`: the dates
    of the paper's editions already created, which may be off the rule. */
export function inEditionOf(planned: string, date: string, r: PaperRule, others: string[]) {
  if (!planned || planned > date) return false;
  const before = [seek(r, shiftDate(date, -1), -1), ...others.filter((d) => d < date)];
  return before.every((d) => planned > d);
}

export const articlesDue = (r: PaperRule, date: string) => shiftDate(date, -r.articleDays);
export const deadlinesOf = (r: PaperRule, date: string) => ({ adDeadline: shiftDate(date, -r.adDays), printerDeadline: shiftDate(date, -r.printerDays) });

/** Dates when every one of these papers comes out; the dates of any of them when they never meet. */
export function sharedEditions(rules: Rules, papers: string[], from: string, days = 200) {
  const rs = (papers.length ? papers : ["metropolitain"]).map((p) => ruleOf(rules, p));
  const all = Array.from({ length: days }, (_, k) => shiftDate(from, k));
  const shared = all.filter((d) => rs.every((r) => isEditionDay(r, d)));
  return shared.length ? shared : all.filter((d) => rs.some((r) => isEditionDay(r, d)));
}

/** The first day, on or after this one, when at least one of these papers comes out. */
export const soonestEdition = (rules: Rules, papers: string[], from: string) => (papers.length ? papers : ["metropolitain"]).map((p) => editionFrom(ruleOf(rules, p), from)).sort()[0];

/** 05:00 as people write it: "5 h", "5:30 a.m.". */
export function clock(time: string, lang: "fr" | "en") {
  const [h, m] = time.split(":").map(Number);
  if (lang === "fr") return `${h} h${m ? ` ${String(m).padStart(2, "0")}` : ""}`;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "a.m." : "p.m."}`;
}
