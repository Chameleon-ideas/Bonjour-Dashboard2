import { releaseAgain } from "@/server/newsroom";
import { body, handle } from "@/server/http";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await body(req);
  return handle(() => releaseAgain(id, b));
}
