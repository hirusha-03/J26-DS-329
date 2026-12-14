"use client";

import SideNav from "./SideNav";
import AuthGuard from "./AuthGuard";

// The service worker, manifest and install prompt now belong to the field app
// (one PWA at one address; its /sw.js scope "/" also covers /analytics/*).
export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <SideNav />
      <main className="min-w-0 flex-1 overflow-y-auto p-4 md:p-8">
        <AuthGuard>{children}</AuthGuard>
      </main>
    </div>
  );
}
