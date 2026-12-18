import { NextResponse } from "next/server";
import { handle } from "@/server/http";
import { addPrintAdFile, MAX_AD_FILE, readPrintAdFile } from "@/server/print";
import { InputError } from "@/server/repo";
import { requireArea } from "@/server/staff";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(async () => {
    await requireArea("print"); // before reading a large body
    const f = await req.formData().catch(() => null);
    const file = f?.get("file");
    if (!(file instanceof File) || !file.size) throw new InputError("file");
    if (file.size > MAX_AD_FILE) throw new InputError("adFileSize");
    return addPrintAdFile(id, Number(f!.get("rev")), file.name, Buffer.from(await file.arrayBuffer()));
  });
}

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  try {
    const f = await readPrintAdFile(id);
    if (!f) return NextResponse.json({ error: "notFound" }, { status: 404 });
    return new NextResponse(new Uint8Array(f.bytes), {
      headers: {
        "content-type": f.mime,
        "content-disposition": `attachment; filename="${f.name.replace(/[^\w.\- ]/g, "_")}"`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (e) {
    if (e instanceof InputError) return NextResponse.json({ error: e.message }, { status: e.message === "signIn" ? 401 : 403 });
    throw e;
  }
}
