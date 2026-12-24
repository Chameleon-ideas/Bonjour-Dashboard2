import { body, handle } from "@/server/http";
import { readRules, saveRules } from "@/server/rules";

export const dynamic = "force-dynamic";

export const GET = () => handle(readRules);
export const PUT = async (req: Request) => handle(async () => saveRules(await body(req)));
