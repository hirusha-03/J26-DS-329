"use client";

import AuthGuard from "./AuthGuard";
import { DashBottomTabs, DashSideNav } from "./shell/DashNav";

// The service worker, manifest and install prompt belong to the field app
// (one PWA at one address; its /sw.js scope "/" also covers /analytics/*).
// Navigation follows the app mode (UI redesign M3): sidebar from lg, bottom tabs below.
export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <DashSideNav />
      <main
        className="min-w-0 flex-1 overflow-y-auto p-4 pt-[max(1rem,var(--safe-top))] pb-[calc(5.5rem+var(--safe-bottom))] md:p-8 md:pb-[calc(6rem+var(--safe-bottom))] lg:pb-8"
      >
        <AuthGuard>{children}</AuthGuard>
      </main>
      <DashBottomTabs />
    </div>
  );
}
