import { campaignById, createCampaign, InputError, MAX_UPLOAD } from "@/server/repo";
import { publishCampaign } from "@/server/wordpress";
import { handle } from "@/server/http";

// Multipart, because an image creative travels with the booking.
export async function POST(req: Request) {
  return handle(async () => {
    let f: FormData;
    try {
      f = await req.formData();
    } catch {
      throw new InputError("form");
    }
    const s = (k: string) => String(f.get(k) ?? "");
    const upload = async (k: string) => {
      const file = f.get(k);
      if (!(file instanceof File) || !file.size) return undefined;
      if (file.size > MAX_UPLOAD) throw new InputError("fileSize");
      return { bytes: Buffer.from(await file.arrayBuffer()), mime: file.type };
    };
    const appFile = await upload("appFile"); // the app's own picture, if it has one
    const id = await createCampaign({
      advertiserId: s("advertiserId"),
      name: s("name"),
      surfaces: f.getAll("surfaces").map(String),
      slots: f.getAll("slots").map(String),
      start: s("start"),
      end: s("end"),
      creativeType: s("creativeType") as "image" | "tag",
      width: Number(s("width")),
      height: Number(s("height")),
      tag: s("tag"),
      file: await upload("file"),
      app: appFile && { ...appFile, width: Number(s("appWidth")), height: Number(s("appHeight")) },
      linkUrl: s("linkUrl"),
      price: s("price"),
    });
    // Saved first; publishing failures show on the campaign page and can be retried.
    const publish = await publishCampaign((await campaignById(id))!);
    return { id, publish };
  });
}
