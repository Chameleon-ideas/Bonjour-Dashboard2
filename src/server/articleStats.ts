import "server-only";
import { SURFACES, type PaperId } from "@/lib/data";
import { stageOf, type Article, type Stage } from "@/lib/newsroom";
import { db } from "./db";
import { InputError } from "./repo";
import { requireArea } from "./staff";

// The dashboard's "Articles" page: what the newsroom approved and published, and what is waiting.
// For the chief editor and the owner only; ad sales use the dashboard too but not the newsroom.

const WAITING: Stage[] = ["submitted"];
const DAY = 86_400_000;

const lastAt = (a: Article, move: string) => a.history.filter((h) => h.move === move || (move === "approve" && h.move.startsWith("approve"))).at(-1);
const firstAt = (a: Article, move: string) => a.history.find((h) => h.move === move);
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((x, y) => x - y), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export async function articleStats(q: { paper: string; range: string }) {
  const me = await requireArea("dashboard");
  if (me.role !== "owner") throw new InputError("forbidden");
  const papers = SURFACES.filter((s) => s.kind === "web" && (q.paper === "all" || s.id === q.paper));
  const ids = papers.map((p) => p.id as PaperId);
  const days = { "30": 30, "90": 90, "365": 365 }[q.range] ?? 90;
  const since = new Date(Date.now() - days * DAY).toISOString();
  const before = new Date(Date.now() - 2 * days * DAY).toISOString();

  const all = (await (await db()).collection("articles").get()).docs
    .map((d) => ({ ...d.data(), id: d.id, stage: stageOf(d.get("stage")) }) as Article)
    .filter((a) => !a.deletedAt && a.stage !== "draft")
    // An article with no paper yet still counts for "all papers".
    .filter((a) => q.paper === "all" || a.papers.some((p) => ids.includes(p)));

  const approved = all.filter((a) => a.stage === "approved");
  const approvedIn = (from: string, to?: string) =>
    approved.filter((a) => { const at = lastAt(a, "approve")?.at ?? ""; return at >= from && (!to || at < to); });
  const inRange = approvedIn(since);
  const releaseStates = (a: Article) => ids.map((p) => a.releases?.[p]?.state).filter(Boolean);

  // Time from the writer's first submission to the approval, in hours.
  const turnaround = inRange
    .map((a) => { const s = firstAt(a, "submit"), ap = lastAt(a, "approve"); return s && ap ? (Date.parse(ap.at) - Date.parse(s.at)) / 3_600_000 : null; })
    .filter((h): h is number => h !== null && h >= 0);

  return {
    days,
    approved: inRange.length,
    approvedBefore: approvedIn(before, since).length,
    published: inRange.filter((a) => releaseStates(a).includes("published")).length,
    scheduled: inRange.filter((a) => releaseStates(a).includes("scheduled")).length,
    printOnly: inRange.filter((a) => !a.channels.includes("web")).length,
    medianHours: median(turnaround),
    byPaper: papers.map((p) => ({ name: p.name, color: p.accent, approved: inRange.filter((a) => a.papers.includes(p.id as PaperId)).length })),
    waiting: WAITING.map((stage) => {
      const list = all.filter((a) => a.stage === stage).sort((x, y) => x.updatedAt.localeCompare(y.updatedAt));
      return { stage, count: list.length, oldest: list[0]?.updatedAt ?? null };
    }),
    latest: approved
      .map((a) => ({ a, at: lastAt(a, "approve") }))
      .sort((x, y) => (y.at?.at ?? "").localeCompare(x.at?.at ?? ""))
      .slice(0, 15)
      .map(({ a, at }) => ({
        id: a.id,
        title: a.title || "(no title)",
        author: a.authorName,
        approvedBy: at?.by ?? "",
        approvedAt: at?.at ?? "",
        planned: a.planned,
        channels: a.channels,
        papers: a.papers.filter((p) => ids.includes(p)).map((p) => ({
          name: SURFACES.find((s) => s.id === p)?.name ?? p,
          state: a.releases?.[p]?.state ?? (a.channels.includes("web") ? "notConnected" : "printOnly"),
          link: a.releases?.[p]?.link ?? "",
        })),
      })),
  };
}
