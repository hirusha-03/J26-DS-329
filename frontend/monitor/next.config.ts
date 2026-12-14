import type { NextConfig } from "next";

// One installed app: the research dashboard (frontend/dashboard, basePath "/analytics")
// is served through this app's address. DASHBOARD_ORIGIN = where that app runs.
const DASHBOARD_ORIGIN = (process.env.DASHBOARD_ORIGIN || "http://localhost:3001").replace(/\/$/, "");

// Changes on every build so installed phones fetch the new service worker (sw.js?v=...).
const APP_VERSION =
  process.env.NEXT_PUBLIC_APP_VERSION ||
  process.env.RENDER_GIT_COMMIT?.slice(0, 12) ||
  new Date().toISOString().replace(/\D/g, "").slice(0, 14);

const nextConfig: NextConfig = {
  output: "standalone",
  // Keep the dev-only Next.js badge off the sidebar.
  devIndicators: { position: "bottom-right" },
  env: { NEXT_PUBLIC_APP_VERSION: APP_VERSION },
  // Shared design system (frontend/ui), shipped as TypeScript source.
  transpilePackages: ["@vanilla/ui"],
  async rewrites() {
    return [
      { source: "/analytics", destination: `${DASHBOARD_ORIGIN}/analytics` },
      { source: "/analytics/:path*", destination: `${DASHBOARD_ORIGIN}/analytics/:path*` },
    ];
  },
};

export default nextConfig;
