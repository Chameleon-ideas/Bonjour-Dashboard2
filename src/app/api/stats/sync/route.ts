import { handle } from "@/server/http";
import { lastSync, publishEnabled, syncStats } from "@/server/wordpress";

/** When the numbers were last read from the sites. */
export async function GET() {
  return handle(async () => ({ enabled: publishEnabled(), last: await lastSync() }));
}

/** Read the sites' counts now. */
export async function POST() {
  return handle(async () => ({ enabled: publishEnabled(), last: publishEnabled() ? await syncStats() : await lastSync() }));
}
