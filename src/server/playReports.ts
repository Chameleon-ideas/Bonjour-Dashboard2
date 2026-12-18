import "server-only";
import { serviceAccountText } from "./db";
import { homedir } from "node:os";
import { join } from "node:path";
import { GoogleAuth } from "google-auth-library";
import { addDays } from "@/lib/data";

// Android downloads, from the monthly report files Google Play keeps in a private storage bucket.
// Read-only: the key's one permission in Play Console is "View app information and download bulk
// reports", and the token asked for here can only read storage.
//
// The key: HUB_PLAY_SERVICE_ACCOUNT (the JSON itself), or HUB_PLAY_KEY_FILE (a path). In development
// it defaults to the private file below. With no key, downloads show as "Not connected".

const BUCKET = "pubsite_prod_9182206065981141255";
const PACKAGE = "ca.altomedia.bonjourontario";
const DEV_KEY_FILE = join(homedir(), ".altomedia-keys", "play-reports.json");

const FRESH_MS = 6 * 60 * 60 * 1000; // Google adds to the files about once a day
const MONTHS = 26; // enough to compare 12 months with the 12 before
const WEEKS = 13;

/** "YYYY-MM-DD" -> devices that installed the app that day. */
type Days = Map<string, number>;
const g = globalThis as unknown as { __playDays?: { at: number; days: Days }; __playRead?: Promise<Days> };

function auth(): GoogleAuth | null {
  const scopes = ["https://www.googleapis.com/auth/devstorage.read_only"];
  const raw = process.env.HUB_PLAY_SERVICE_ACCOUNT;
  if (raw) {
    try {
      return new GoogleAuth({ credentials: JSON.parse(serviceAccountText(raw)), scopes });
    } catch {
      throw new Error("HUB_PLAY_SERVICE_ACCOUNT is not valid JSON"); // never echo the value
    }
  }
  const keyFile = process.env.HUB_PLAY_KEY_FILE ?? (process.env.NODE_ENV === "development" ? DEV_KEY_FILE : undefined);
  return keyFile ? new GoogleAuth({ keyFile, scopes }) : null;
}

/** One report file (UTF-16, comma separated). Columns are found by name, because Google has changed their order before. */
function parse(csv: string, into: Days) {
  const [head, ...lines] = csv.replace(/^\uFEFF/, "").split(/\r?\n/);
  const cols = head.split(",");
  const date = cols.indexOf("Date");
  const installs = cols.indexOf("Daily Device Installs");
  if (date < 0 || installs < 0) throw new Error("Google Play report: expected columns are missing");
  for (const line of lines) {
    const v = line.split(",");
    const n = Number(v[installs]);
    if (/^\d{4}-\d{2}-\d{2}$/.test(v[date]) && Number.isFinite(n)) into.set(v[date], n);
  }
}

async function read(a: GoogleAuth): Promise<Days> {
  const headers = { authorization: `Bearer ${await a.getAccessToken()}` };
  const get = async (path: string) => {
    const r = await fetch(`https://storage.googleapis.com/storage/v1/b/${BUCKET}/o${path}`, { headers, cache: "no-store", signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`Google Play reports: HTTP ${r.status}`);
    return r;
  };
  const list = (await (await get(`?prefix=stats/installs/installs_${PACKAGE}_&maxResults=1000&fields=items(name)`)).json()) as { items?: { name: string }[] };
  const names = (list.items ?? []).map((i) => i.name).filter((n) => /_\d{6}_overview\.csv$/.test(n)).sort().slice(-MONTHS);
  const files = await Promise.all(names.map(async (n) => Buffer.from(await (await get(`/${encodeURIComponent(n)}?alt=media`)).arrayBuffer()).toString("utf16le")));
  const days: Days = new Map();
  files.forEach((f) => parse(f, days));
  return days;
}

async function installs(a: GoogleAuth): Promise<Days> {
  if (g.__playDays && Date.now() - g.__playDays.at < FRESH_MS) return g.__playDays.days;
  g.__playRead ??= read(a)
    .then((days) => {
      g.__playDays = { at: Date.now(), days };
      return days;
    })
    .finally(() => (g.__playRead = undefined));
  try {
    return await g.__playRead;
  } catch (e) {
    if (!g.__playDays) throw e;
    console.error("Google Play reports not refreshed, showing the last copy:", e);
    return g.__playDays.days;
  }
}

export interface Downloads {
  connected: boolean;
  /** First and last day Google has reported. The periods end on `to`, not today: reports run days behind. */
  from?: string;
  to?: string;
  /** First day of the period asked for. */
  start?: string;
  total?: number;
  /** The same number of days just before, or null when the reports do not reach back that far. */
  previous?: number | null;
  weeks?: { start: string; installs: number }[];
}

export async function androidDownloads(range: number): Promise<Downloads> {
  const a = auth();
  if (!a) return { connected: false };
  const days = await installs(a);
  const dates = [...days.keys()].sort();
  const from = dates[0];
  const to = dates.at(-1);
  if (!from || !to) return { connected: true };
  const sum = (start: string, n: number) => {
    let t = 0;
    for (let i = 0; i < n; i++) t += days.get(addDays(start, i)) ?? 0;
    return t;
  };
  const start = addDays(to, 1 - range);
  const before = addDays(start, -range);
  return {
    connected: true,
    from,
    to,
    start,
    total: sum(start, range),
    previous: before >= from ? sum(before, range) : null,
    weeks: Array.from({ length: WEEKS }, (_, i) => {
      const s = addDays(to, 1 - 7 * (WEEKS - i));
      return { start: s, installs: sum(s, 7) };
    }),
  };
}
