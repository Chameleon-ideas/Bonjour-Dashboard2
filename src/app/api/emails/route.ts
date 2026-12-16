import { handle } from "@/server/http";
import { emailLog, emailMode, lastEmailRun, runEmailJobs } from "@/server/email";

export const dynamic = "force-dynamic";

/** The outbox: every email written, and whether it was really sent. */
export async function GET() {
  return handle(async () => ({ mode: emailMode(), lastRun: await lastEmailRun(), emails: await emailLog() }));
}

/** Run the due jobs now (monthly reports, end reminders). Each email still goes once. */
export async function POST() {
  return handle(() => runEmailJobs());
}
