import { logout } from "@/server/staff";
import { handle } from "@/server/http";

export async function POST() {
  return handle(() => logout());
}
