import { SURFACES } from "@/lib/data";
import { runBackgroundJobs } from "@/server/background";
import { handle } from "@/server/http";
import { adFigures } from "@/server/repo";

export const dynamic = "force-dynamic";

/**
 * GET /api/ads?range=30|90|365&paper=all|<paper>
 * Ad revenue and website ad views for the dashboard's Overview page (public/live.js).
 */
export function GET(req: Request) {
  runBackgroundJobs();
  const q = new URL(req.url).searchParams;
  const range = Number(q.get("range"));
  const paper = SURFACES.find((s) => s.kind === "web" && s.id === q.get("paper"))?.id;
  return handle(() => adFigures([30, 90, 365].includes(range) ? range : 90, paper));
}
