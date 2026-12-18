import { addPhoto, MAX_PHOTO } from "@/server/newsroom";
import { InputError } from "@/server/repo";
import { requireArea } from "@/server/staff";
import { handle } from "@/server/http";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handle(async () => {
    await requireArea("newsroom"); // before reading a large body
    const f = await req.formData().catch(() => null);
    const file = f?.get("file");
    if (!(file instanceof File) || !file.size) throw new InputError("file");
    if (file.size > MAX_PHOTO) throw new InputError("photoSize");
    return addPhoto(id, Number(f!.get("rev")), Buffer.from(await file.arrayBuffer()));
  });
}
