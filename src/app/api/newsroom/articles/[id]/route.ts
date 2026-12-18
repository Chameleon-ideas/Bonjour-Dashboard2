import { discardArticle, getArticle, saveArticle } from "@/server/newsroom";
import { body, handle } from "@/server/http";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(() => getArticle(id));
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  const b = await body(req);
  return handle(() => saveArticle(id, b));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { id } = await params;
  const b = await body(req);
  return handle(() => discardArticle(id, b));
}
