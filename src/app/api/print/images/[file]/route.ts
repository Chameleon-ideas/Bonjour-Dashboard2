import { NextResponse } from "next/server";
import { readPageImage } from "@/server/print";
import { InputError } from "@/server/repo";

type Ctx = { params: Promise<{ file: string }> };

/** A picture placed on a page, for the page editor and the PDF. */
export async function GET(_req: Request, { params }: Ctx) {
  const { file } = await params;
  try {
    const f = await readPageImage(file);
    if (!f) return NextResponse.json({ error: "notFound" }, { status: 404 });
    return new NextResponse(new Uint8Array(f.bytes), {
      headers: { "content-type": f.mime, "cache-control": "private, max-age=86400", "x-content-type-options": "nosniff" },
    });
  } catch (e) {
    if (e instanceof InputError) return NextResponse.json({ error: e.message }, { status: e.message === "signIn" ? 401 : 403 });
    throw e;
  }
}
