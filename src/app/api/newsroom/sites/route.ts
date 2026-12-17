import { connectedPapers } from "@/server/release";
import { handle } from "@/server/http";
import { requireStaff } from "@/server/staff";

export async function GET() {
  return handle(async () => {
    await requireStaff();
    return { connected: connectedPapers() };
  });
}
