import { body, handle } from "@/server/http";
import { releaseIssue } from "@/server/publish";

/** { action: "release" } sends the issue to the printer and locks its pages; { action: "reopen" } unlocks them. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await body(req);
  return handle(() => releaseIssue(id, b));
}
