import { createStaff, listStaff } from "@/server/staff";
import { body, handle } from "@/server/http";

export async function GET() {
  return handle(async () => ({ staff: await listStaff() }));
}

export async function POST(req: Request) {
  const b = await body(req);
  return handle(async () => ({ id: await createStaff(b) }));
}
