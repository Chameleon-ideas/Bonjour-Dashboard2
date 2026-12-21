import { body, handle } from "@/server/http";
import { articleChoices, setIssueArticle } from "@/server/print";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Approved articles of this paper not yet in the issue. */
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(() => articleChoices(id));
}
/** { article, add: true } puts it in the issue; { article, add: false } takes it back out. */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(async () => setIssueArticle(id, await body(req)));
}
