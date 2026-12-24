import "server-only";
import { PAGE_COUNTS, PRINT_PAPERS, isIsoDate, ontarioToday, shiftDate, type Issue, type PrintAd } from "@/lib/print";
import { DEFAULT_RULES, isRegular, type PaperRule, type RulePapers, type Rules } from "@/lib/rules";
import { db, getMeta } from "./db";
import { InputError } from "./repo";
import { requireArea, requireStaff } from "./staff";

// The publishing rules: meta/publishing_rules. Nothing stored yet: DEFAULT_RULES.

const KEY = "publishing_rules";

export async function getRules(): Promise<Rules> {
  const s = await getMeta<Rules>(KEY);
  if (!s) return DEFAULT_RULES;
  // Paper by paper: rules saved before a setting existed get its usual value
  const papers = Object.fromEntries(PRINT_PAPERS.map((p) => [p.id, { ...DEFAULT_RULES.papers[p.id]!, ...s.papers?.[p.id] }]));
  return { ...DEFAULT_RULES, ...s, papers };
}

/** Everyone signed in needs the dates. The admin also gets what already sits on each coming date. */
export async function readRules() {
  const me = await requireStaff();
  const rules = await getRules();
  if (me.role !== "owner") return { rules };
  const fs = await db(), today = ontarioToday();
  const [issues, ads] = await Promise.all([fs.collection("printIssues").where("date", ">=", today).get(), fs.collection("printAds").get()]);
  const used: Record<string, Record<string, { edition: boolean; ads: number }>> = {};
  const at = (paper: string, date: string) => ((used[paper] ??= {})[date] ??= { edition: false, ads: 0 });
  for (const d of issues.docs) at((d.data() as Issue).paper, (d.data() as Issue).date).edition = true;
  for (const d of ads.docs) {
    const a = d.data() as PrintAd;
    if (!a.deletedAt) for (const x of a.dates) if (x >= today) at(a.paper, x).ads++;
  }
  return { rules, used };
}

const whole = (v: unknown, min: number, max: number, code: string) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new InputError(code);
  return n;
};
const dates = (v: unknown, start: string) => {
  if (!Array.isArray(v) || v.length > 150 || !v.every(isIsoDate)) throw new InputError("date");
  // Long past ones no longer matter, unless the edition numbers are counted over them
  const old = shiftDate(ontarioToday(), -120);
  const since = start < old ? start : old;
  return [...new Set(v as string[])].filter((d) => d >= since).sort();
};

export async function saveRules(i: Record<string, unknown>) {
  await requireArea("settings");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(i.webTime))) throw new InputError("webTime");
  const given = (i.papers ?? {}) as Record<string, Record<string, unknown>>;
  const papers: RulePapers = {};
  for (const p of PRINT_PAPERS) {
    const g = given[p.id];
    if (!g || !isIsoDate(g.start)) throw new InputError("start");
    const r: PaperRule = {
      every: whole(g.every, 1, 4, "every"),
      start: g.start,
      number: whole(g.number ?? 1, 1, 99999, "number"),
      skip: dates(g.skip, g.start),
      extra: dates(g.extra, g.start),
      pages: whole(g.pages, 1, 99, "pages"),
      articleDays: whole(g.articleDays ?? 2, 0, 30, "deadline"),
      adDays: whole(g.adDays, 0, 30, "deadline"),
      printerDays: whole(g.printerDays, 0, 30, "deadline"),
    };
    if (!PAGE_COUNTS.includes(r.pages as never)) throw new InputError("pages");
    if (r.printerDays > Math.min(r.adDays, r.articleDays)) throw new InputError("order");
    // A skipped date only means something on the regular rhythm, an extra one only off it
    papers[p.id] = { ...r, skip: r.skip.filter((d) => isRegular(r, d)), extra: r.extra.filter((d) => !isRegular(r, d)) };
  }
  const fs = await db();
  const ref = fs.collection("meta").doc(KEY);
  await fs.runTransaction(async (t) => {
    const s = await t.get(ref);
    const rev = s.exists ? (s.get("value") as Rules).rev : 0;
    if (i.rev !== rev) throw new InputError("conflict");
    t.set(ref, { value: { rev: rev + 1, webTime: String(i.webTime), papers } satisfies Rules });
  });
  return readRules();
}

