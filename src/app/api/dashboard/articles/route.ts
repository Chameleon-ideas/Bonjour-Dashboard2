import { handle } from "@/server/http";
import { articleStats } from "@/server/articleStats";

export const dynamic = "force-dynamic";

/** GET /api/dashboard/articles?paper=all|<paper>&range=30|90|365 · the dashboard's Articles page (chief editor, owner). */
export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  return handle(() => articleStats({ paper: q.get("paper") ?? "all", range: q.get("range") ?? "90" }));
}
