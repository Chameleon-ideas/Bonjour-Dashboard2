import { hubData } from "@/server/repo";
import { handle } from "@/server/http";
import { runBackgroundJobs } from "@/server/background";

export const dynamic = "force-dynamic";

export function GET() {
  runBackgroundJobs();
  return handle(() => hubData());
}
