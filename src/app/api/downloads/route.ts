import { handle } from "@/server/http";
import { androidDownloads } from "@/server/playReports";

export const dynamic = "force-dynamic";

/**
 * GET /api/downloads?range=30|90|365
 * App downloads for the dashboard's Overview page (public/live.js). Android comes from Google Play.
 * iOS needs an App Store Connect key we do not have yet.
 */
export function GET(req: Request) {
  const range = Number(new URL(req.url).searchParams.get("range"));
  return handle(async () => ({
    android: await androidDownloads([30, 90, 365].includes(range) ? range : 90),
    ios: { connected: false },
  }));
}
