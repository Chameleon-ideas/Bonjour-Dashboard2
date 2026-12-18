import { body, handle } from "@/server/http";
import { createPrintAd, listPrintAds } from "@/server/print";

export const dynamic = "force-dynamic";

export const GET = () => handle(listPrintAds);
export const POST = async (req: Request) => handle(async () => createPrintAd(await body(req)));
