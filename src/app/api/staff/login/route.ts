import { login } from "@/server/staff";
import { body, handle } from "@/server/http";

export async function POST(req: Request) {
  const b = await body(req);
  return handle(() => login(b.email, b.password));
}
