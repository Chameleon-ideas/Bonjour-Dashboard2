import { addDays, advertiserName, monthRange, soldShare, statusOf, surface, SURFACES, type Space, type Surface } from "@/lib/data";
import { periodLabel, whereLine } from "@/components/ReportCard";
import { hubData } from "@/server/repo";
import { emailLog, emailMode, REMIND_DAYS } from "@/server/email";
import { handle } from "@/server/http";
import { runBackgroundJobs } from "@/server/background";

export const dynamic = "force-dynamic";

/**
 * GET /api/dashboard?paper=all|<paper>&platform=all|web|ios|android
 * Figures for the dashboard's "Inventory & ads" and "Advertiser reports" pages (public/live.js).
 * The app is sold for the whole network, so choosing one paper leaves it out.
 */
export function GET(req: Request) {
  runBackgroundJobs();
  const q = new URL(req.url).searchParams;
  const paper = q.get("paper") ?? "all";
  const platform = q.get("platform") ?? "all";
  const inScope = (s: Surface) =>
    s.kind === "app" ? paper === "all" && platform !== "web" : (paper === "all" || s.id === paper) && (platform === "all" || platform === "web");

  return handle(async () => {
    const [{ today, slots, advertisers, campaigns }, log] = await Promise.all([hubData(), emailLog()]);
    const mail = emailMode();

    const surfaces = SURFACES.filter(inScope);
    const spaces = (list: Surface[], slotId?: string): Space[] =>
      list.flatMap((s) => slots.filter((sl) => sl.kind === s.kind && (!slotId || sl.id === slotId)).map((sl) => ({ surface: s.id, slot: sl.id })));
    const here = campaigns.filter((c) => c.surfaces.some((id) => surfaces.some((s) => s.id === id)));
    const [from, to] = monthRange(today);
    const status = here.map((c) => statusOf(c, today));
    const reminded = new Set(log.filter((e) => e.kind === "reminder" && e.mode === "sent").map((e) => e.key));

    return {
      today,
      remindDays: REMIND_DAYS,
      inventory: {
        surfaces: surfaces.length,
        sold: soldShare(here, spaces(surfaces), from, to),
        soldLastMonth: soldShare(here, spaces(surfaces), ...monthRange(today, -1)),
        running: status.filter((s) => s === "live" || s === "renewSoon").length,
        upcoming: status.filter((s) => s === "booked").length,
        endingSoon: status.filter((s) => s === "renewSoon").length,
        slots: slots
          .filter((sl) => surfaces.some((s) => s.kind === sl.kind))
          .map((sl) => ({ name: sl.nameEn, width: sl.width, height: sl.height, sold: soldShare(here, spaces(surfaces, sl.id), from, to) })),
        papers: surfaces.map((s) => ({ name: s.name, color: s.accent, sold: soldShare(here, spaces([s]), today, addDays(today, 29)) })),
        booked: here
          .filter((c) => c.end >= today)
          .sort((a, b) => a.end.localeCompare(b.end))
          .map((c) => ({
            id: c.id,
            name: c.name,
            advertiser: advertiserName(advertisers, c.advertiserId),
            where: c.surfaces.length === SURFACES.length ? "Network-wide" : c.surfaces.map((s) => surface(s).name).join(", "),
            slots: slots.filter((sl) => c.slots.includes(sl.id)).map((sl) => sl.nameEn),
            start: c.start,
            end: c.end,
            status: statusOf(c, today),
            reminderSent: reminded.has(`reminder:${c.id}:${c.end}`),
          })),
      },
      reports: {
        emailLive: mail.live,
        teamCopied: !!mail.staff,
        campaigns: campaigns
          .map((c) => {
            const adv = advertisers.find((a) => a.id === c.advertiserId);
            const lang = adv?.reportLang ?? "fr";
            return {
              id: c.id,
              name: c.name,
              advertiserId: c.advertiserId,
              advertiser: adv?.name ?? "—",
              email: adv?.contactEmail ?? "",
              monthlyEmail: !!adv?.monthlyEmail,
              lang,
              where: whereLine(c, lang),
              months: Object.keys(c.monthly)
                .sort()
                .map((m) => ({ month: m, period: periodLabel(m, lang), ...c.monthly[m] })),
            };
          })
          .sort((a, b) => a.advertiser.localeCompare(b.advertiser, "fr", { sensitivity: "base" })),
      },
    };
  });
}
