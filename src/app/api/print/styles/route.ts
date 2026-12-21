import { body, handle } from "@/server/http";
import { getStyles, saveStyles } from "@/server/printStyles";

export const dynamic = "force-dynamic";

/** GET ?paper=<id>: the paper's text styles (or the defaults). PUT ?paper=<id> { styles }: save them (editors, admins). */
export const GET = (req: Request) => handle(() => getStyles(new URL(req.url).searchParams.get("paper") ?? ""));
export const PUT = async (req: Request) => handle(async () => saveStyles(new URL(req.url).searchParams.get("paper") ?? "", await body(req)));
