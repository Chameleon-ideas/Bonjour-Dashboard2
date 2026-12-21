import { handle } from "@/server/http";
import { addPageImage, MAX_AD_FILE } from "@/server/print";
import { InputError } from "@/server/repo";
import { requireArea } from "@/server/staff";

/** Upload a picture for a photo box on a page (JPG or PNG, form field "file"). */
export async function POST(req: Request) {
  return handle(async () => {
    await requireArea("print"); // before reading a large body
    const f = await req.formData().catch(() => null);
    const file = f?.get("file");
    if (!(file instanceof File) || !file.size) throw new InputError("file");
    if (file.size > MAX_AD_FILE) throw new InputError("adFileSize");
    return addPageImage(Buffer.from(await file.arrayBuffer()));
  });
}
