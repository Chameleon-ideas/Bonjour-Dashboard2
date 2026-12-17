import { createArticle, listArticles } from "@/server/newsroom";
import { handle } from "@/server/http";

export async function GET() {
  return handle(async () => ({ articles: await listArticles() }));
}

export async function POST() {
  return handle(async () => ({ id: await createArticle() }));
}
