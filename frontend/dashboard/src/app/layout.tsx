import type { Metadata, Viewport } from "next";
import "./globals.css";
import ClientLayout from "@/components/ClientLayout";
import { fontVariables } from "./fonts";

// Same installed app as the field app: point at its manifest and icons (served at the site root).
export const metadata: Metadata = {
  title: "Vanilla Monitor — Dashboard",
  description:
    "AI-powered vanilla plantation dashboard: disease detection, digital twin, growth forecasting, and advisory.",
  manifest: "/manifest.json",
  appleWebApp: { capable: true, title: "Vanilla", statusBarStyle: "default" },
  icons: { apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }] },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1b4332",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${fontVariables} h-full antialiased`}>
      <body className="min-h-full bg-surface">
        <ClientLayout>{children}</ClientLayout>
      </body>
    </html>
  );
}
