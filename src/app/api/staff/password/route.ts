import { changeOwnPassword } from "@/server/staff";
import { body, handle } from "@/server/http";

export async function POST(req: Request) {
  const b = await body(req);
  return handle(async () => {
    await changeOwnPassword(b);
    return { ok: true };
  });
}
