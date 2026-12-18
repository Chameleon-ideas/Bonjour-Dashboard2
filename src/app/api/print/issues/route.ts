import { body, handle } from "@/server/http";
import { createIssue, listIssues } from "@/server/print";

export const dynamic = "force-dynamic";

export const GET = () => handle(listIssues);
export const POST = async (req: Request) => handle(async () => createIssue(await body(req)));
