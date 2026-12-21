import { handle } from "@/server/http";
import { listPublishing } from "@/server/publish";

export async function GET() {
  return handle(() => listPublishing());
}
