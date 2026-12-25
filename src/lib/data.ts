// Shared types and pure helpers, safe for both server and browser.
// Records live in the local database (src/server); only the fixed network of
// five papers + the app is defined here.

export type PaperId = "laction" | "metropolitain" | "regional" | "rempart" | "bonjour";
export type SurfaceId = PaperId | "app";

export interface Surface {
  id: SurfaceId;
  name: string;
  /** Accent from the app's PublicationTheme. Le Métropolitain is still unresolved (grey vs green). */
  accent: string;
  kind: "web" | "app";
}

export const SURFACES: Surface[] = [
  { id: "laction", name: "L'Action", accent: "#C1071E", kind: "web" },
  { id: "metropolitain", name: "Le Métropolitain", accent: "#6B6862", kind: "web" },
  { id: "regional", name: "Le Régional", accent: "#0A3268", kind: "web" },
  { id: "rempart", name: "Le Rempart", accent: "#0090C8", kind: "web" },
  { id: "bonjour", name: "Bonjour Ontario", accent: "#4F9E3F", kind: "web" },
  { id: "app", name: "App", accent: "#1E3A2E", kind: "app" },
];

export const SURFACE_IDS = SURFACES.map((s) => s.id);
export const surface = (id: SurfaceId) => SURFACES.find((s) => s.id === id)!;

export interface Slot {
  id: string;
  kind: "web" | "app";
  width: number;
  height: number;
  nameFr: string;
  nameEn: string;
}

export interface Advertiser {
  id: string;
  name: string;
  contactName: string;
  contactEmail: string;
  reportLang: "fr" | "en";
  monthlyEmail: boolean;
}

export interface Totals {
  impressions: number;
  clicks: number;
}

export interface Campaign {
  id: string;
  advertiserId: string;
  name: string;
  surfaces: SurfaceId[];
  slots: string[];
  start: string; // ISO date
  end: string;
  /** `app`: the app's own picture, when it is not the website's. */
  creative: { type: "image" | "tag"; width: number; height: number; tag: string | null; file: string | null; app?: { file: string; width: number; height: number } };
  linkUrl: string;
  /** What the advertiser pays for the whole campaign, CAD before tax. null = not entered. Team only. */
  price: number | null;
  /** Website only: show only on articles in these categories (names as on the sites). Empty: everywhere. */
  categories: string[];
  /** Website only: show only on these newsroom articles. Empty: everywhere. */
  articles: string[];
  /** Print "Presented by <advertiser>" at the top of the articles it targets. */
  sponsor: boolean;
  /** Totals keyed "YYYY-MM", all surfaces. */
  monthly: Record<string, Totals>;
  /** Totals keyed surface then "YYYY-MM". */
  bySurface: Partial<Record<SurfaceId, Record<string, Totals>>>;
}

export interface WeeklyRow {
  week: string; // Monday, ISO date
  web: number;
  app: number;
  bySurface: Partial<Record<SurfaceId, number>>;
}

export interface HubData {
  today: string;
  slots: Slot[];
  advertisers: Advertiser[];
  campaigns: Campaign[];
  weekly: WeeklyRow[];
}

export type Status = "booked" | "live" | "renewSoon" | "ended";

/** Local calendar date as YYYY-MM-DD. */
export function todayIso(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addDays(iso: string, n: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Monday of the week containing iso. */
export function mondayOf(iso: string) {
  const dow = (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;
  return addDays(iso, -dow);
}

export function statusOf(c: Pick<Campaign, "start" | "end">, today: string): Status {
  if (today < c.start) return "booked";
  if (today > c.end) return "ended";
  const daysLeft = (Date.parse(c.end) - Date.parse(today)) / 86_400_000;
  return daysLeft <= 14 ? "renewSoon" : "live";
}

/** Which campaign, if any, holds this slot on this surface during the given week. */
/** Every campaign in this space that week. Several take turns, one per page view. */
export function bookedAll(campaigns: Campaign[], s: SurfaceId, slotId: string, weekStart: string) {
  const weekEnd = addDays(weekStart, 6);
  return campaigns.filter((c) => c.surfaces.includes(s) && c.slots.includes(slotId) && c.start <= weekEnd && c.end >= weekStart);
}

export function bookedBy(campaigns: Campaign[], s: SurfaceId, slotId: string, weekStart: string, ignoreId?: string) {
  const weekEnd = addDays(weekStart, 6);
  return campaigns.find(
    (c) => c.id !== ignoreId && c.surfaces.includes(s) && c.slots.includes(slotId) && c.start <= weekEnd && c.end >= weekStart,
  );
}

/** First and last day of the month `offset` months from the one containing iso. */
export function monthRange(iso: string, offset = 0): [string, string] {
  const [y, m] = iso.split("-").map(Number);
  const day = (mm: number, d: number) => new Date(Date.UTC(y, mm, d)).toISOString().slice(0, 10);
  return [day(m - 1 + offset, 1), day(m + offset, 0)];
}

/** Days from a to b, both included. */
const daysIncl = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) + 1);

/** Days of the campaign that fall inside the period. */
const overlap = (c: Pick<Campaign, "start" | "end">, from: string, to: string) =>
  daysIncl(c.start > from ? c.start : from, c.end < to ? c.end : to);

/** One thing that can be sold: a slot on one paper's website, or in the app. */
export interface Space {
  surface: SurfaceId;
  slot: string;
}

/**
 * Share of space sold over a period, from 0 to 1. Counted in days: a slot on one paper
 * for one day is one unit, and it is sold once however many campaigns overlap on it.
 */
export function soldShare(campaigns: Campaign[], spaces: Space[], from: string, to: string) {
  const days = daysIncl(from, to);
  if (!spaces.length || !days) return 0;
  let sold = 0;
  for (const sp of spaces) {
    const here = campaigns.filter((c) => c.surfaces.includes(sp.surface) && c.slots.includes(sp.slot) && overlap(c, from, to) > 0);
    for (let i = 0; i < days && here.length; i++) {
      const d = addDays(from, i);
      if (here.some((c) => c.start <= d && c.end >= d)) sold++;
    }
  }
  return sold / (spaces.length * days);
}

/** Campaign prices spread evenly over their days, for the days inside the period. */
export function revenue(campaigns: Campaign[], from: string, to: string) {
  return campaigns.reduce((sum, c) => sum + ((c.price ?? 0) * overlap(c, from, to)) / daysIncl(c.start, c.end), 0);
}

/** Totals for a campaign, optionally limited to one month and/or one surface. */
export function totalsOf(c: Campaign, opts: { month?: string; surface?: SurfaceId } = {}): Totals {
  const src = opts.surface ? (c.bySurface[opts.surface] ?? {}) : c.monthly;
  const rows = opts.month ? [src[opts.month]].filter(Boolean) : Object.values(src);
  return rows.reduce((a, r) => ({ impressions: a.impressions + r.impressions, clicks: a.clicks + r.clicks }), { impressions: 0, clicks: 0 });
}

export const slotName = (s: Pick<Slot, "nameFr" | "nameEn">, lang: "fr" | "en") => (lang === "fr" ? s.nameFr : s.nameEn);

/** Weeks to show in availability views: this week and the next seven. */
export function upcomingWeeks(today: string, n = 8) {
  const first = mondayOf(today);
  return Array.from({ length: n }, (_, i) => addDays(first, i * 7));
}

export const advertiserName = (list: Advertiser[], id: string) => list.find((a) => a.id === id)?.name ?? "—";
