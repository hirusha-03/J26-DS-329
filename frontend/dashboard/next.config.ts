import type { NextConfig } from "next";

// One installed app: this dashboard is served under the field app's address at /analytics
// (the field app rewrites /analytics/* here). Open it locally at http://localhost:3001/analytics
// or, with both apps running, at http://localhost:3000/analytics.
const BASE_PATH = "/analytics";

const nextConfig: NextConfig = {
  output: "standalone",
  basePath: BASE_PATH,
  env: { NEXT_PUBLIC_BASE_PATH: BASE_PATH },
  // Shared design system (frontend/ui), shipped as TypeScript source.
  transpilePackages: ["@vanilla/ui"],
  // Keep the dev-only Next.js badge off the sidebar.
  devIndicators: { position: "bottom-right" },
};

export default nextConfig;
