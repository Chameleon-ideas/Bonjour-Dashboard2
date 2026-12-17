import { updateStaff } from "@/server/staff";
import { body, handle } from "@/server/http";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await body(req);
  return handle(() => updateStaff(id, b));
}
