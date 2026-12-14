import { notFound } from "next/navigation";
import Showcase from "./Showcase";

// Dev-only review page for @vanilla/ui (UI redesign M2.6). 404 in production builds.
// Rendered per request so notFound() answers with a real 404 status (not a prerendered 200).
export const dynamic = "force-dynamic";

export default function DevUiPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Showcase />;
}
