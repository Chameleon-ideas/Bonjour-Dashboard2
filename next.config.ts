import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The PDF report embeds the bundled fonts at runtime (src/server/reportFiles.ts).
  // Ship them with every API function that can build a report: downloads, emails, and
  // /api/hub, which runs the monthly email jobs.
  outputFileTracingIncludes: {
    "/api/**/*": ["./src/fonts/**/*.ttf"],
  },
};

export default nextConfig;
