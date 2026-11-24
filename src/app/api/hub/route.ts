import { hubData } from "@/server/repo";
import { handle } from "@/server/http";
import { lastSync, publishEnabled, syncStats } from "@/server/wordpress";
import { lastEmailRun, runEmailJobs } from "@/server/email";

export const dynamic = "force-dynamic";

const STALE_MS = 60 * 60 * 1000;
const g = globalThis as unknown as { __statsSync?: Promise<unknown>; __emailJobs?: Promise<unknown> };

/**
 * Keeps the counts fresh without a scheduler: if the last read of the sites is
 * over an hour old, start one in the background. This request answers with what
 * is stored now; the next load shows the new numbers.
 */
function refreshIfStale() {
  if (!publishEnabled() || g.__statsSync) return;
  const last = lastSync();
  if (last && Date.now() - Date.parse(last.at) < STALE_MS) return;
  g.__statsSync = syncStats()
    .catch((e) => console.error("stats sync failed:", e))
    .finally(() => (g.__statsSync = undefined));
}

/** Same idea for the monthly reports and end-of-campaign reminders: check at most hourly. */
function emailsIfDue() {
  if (g.__emailJobs) return;
  const last = lastEmailRun();
  if (last && Date.now() - Date.parse(last) < STALE_MS) return;
  g.__emailJobs = runEmailJobs()
    .catch((e) => console.error("email jobs failed:", e))
    .finally(() => (g.__emailJobs = undefined));
}

export function GET() {
  refreshIfStale();
  emailsIfDue();
  return handle(() => hubData());
}
