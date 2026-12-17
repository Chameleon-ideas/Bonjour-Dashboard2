import { currentStaff } from "@/server/staff";
import { handle } from "@/server/http";

export async function GET() {
  return handle(async () => ({ me: await currentStaff() }));
}
