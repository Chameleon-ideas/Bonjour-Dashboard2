import { db } from "@/server/db";
import { handle } from "@/server/http";

// Approved newsroom articles, for booking an ad on one. Titles only: these are
// articles the newsroom chose to publish. Behind the Hub's own password, like
// every ad page.
export async function GET() {
  return handle(async () => {
    const s = await (await db()).collection("articles").where("stage", "==", "approved").get();
    const articles = s.docs
      .map((d) => {
        const a = d.data();
        const live = Object.entries(a.releases ?? {})
          .filter(([, r]) => ["published", "scheduled"].includes((r as { state: string }).state))
          .map(([p]) => p);
        return { id: d.id, title: String(a.title ?? ""), category: String(a.category ?? ""), planned: String(a.planned ?? ""), papers: a.papers ?? [], live };
      })
      .sort((a, b) => b.planned.localeCompare(a.planned));
    return { articles };
  });
}
