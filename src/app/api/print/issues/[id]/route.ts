import { body, handle } from "@/server/http";
import { getIssue, updateIssue } from "@/server/print";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(() => getIssue(id));
}
export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(async () => updateIssue(id, await body(req)));
}
