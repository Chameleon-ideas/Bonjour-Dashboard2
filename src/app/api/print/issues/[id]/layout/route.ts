import { body, handle } from "@/server/http";
import { getLayout, getLayoutVersion, saveLayout } from "@/server/print";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** The issue with its articles' text and the saved pages: for the page editor (public/printlive.js).
    With ?rev=N, only that earlier save. */
export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  const rev = new URL(req.url).searchParams.get("rev");
  return handle(() => (rev === null ? getLayout(id) : getLayoutVersion(id, Number(rev))));
}
/** Saves the page editor's document. `rev` must match the saved one (0 for the first save). */
export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(async () => saveLayout(id, await body(req)));
}
