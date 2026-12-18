import { connectedPapers } from "@/server/release";
import { handle } from "@/server/http";
import { requireArea } from "@/server/staff";

export async function GET() {
  return handle(async () => {
    await requireArea("newsroom");
    return { connected: connectedPapers() };
  });
}
