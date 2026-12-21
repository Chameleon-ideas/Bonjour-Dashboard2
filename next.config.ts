import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dashboard at "/" is bonjour-ontario-dashboard-demo, its files copied unchanged into public/.
  // The Hub's working pages (/campaigns, /inventory, /reports...) are the Next.js app.
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", destination: "/index.html" },
        // The page editor of an issue, full screen: static, like the figures page.
        { source: "/print/:id/pages", destination: "/pages.html" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  // The PDF report embeds the bundled fonts at runtime (src/server/reportFiles.ts).
  // Ship them with every API function that can build a report: downloads, emails, and
  // /api/hub, which runs the monthly email jobs.
  outputFileTracingIncludes: {
    "/api/**/*": ["./src/fonts/**/*.ttf"],
  },
};

export default nextConfig;
