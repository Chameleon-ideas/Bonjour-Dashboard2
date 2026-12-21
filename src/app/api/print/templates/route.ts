import { body, handle } from "@/server/http";
import { createTemplate, listTemplates } from "@/server/printTemplates";

export const dynamic = "force-dynamic";

/** GET ?paper=<id>: the team's templates for that paper, then the built-in ones. POST: save a page as a template. */
export const GET = (req: Request) => handle(() => listTemplates(new URL(req.url).searchParams.get("paper") ?? ""));
export const POST = async (req: Request) => handle(async () => createTemplate(await body(req)));
