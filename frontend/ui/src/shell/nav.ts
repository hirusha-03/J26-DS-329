import type { LucideIcon } from "lucide-react";
import {
  ChartColumn, ClipboardCheck, ClipboardList, History, LayoutGrid, LocateFixed, Map, Microscope,
  PlusCircle, Radar, Satellite, Sprout, TrendingUp, Lightbulb, UserRound, Rows3,
} from "lucide-react";
import type { AppMode } from "./mode";

/**
 * Navigation for both modes (plan §4.1–4.2). Hrefs are full site paths: field-app pages at
 * the root, research modules under /analytics. Each app decides how to render a link
 * (Next <Link> for its own pages, plain <a> for the other app).
 */
export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Extra path prefixes that also mark this item as current. */
  also?: string[];
  /** Match the href exactly instead of as a prefix. */
  exact?: boolean;
}
export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const RESEARCH_MODULES: NavItem[] = [
  { href: "/analytics/disease-detection", label: "Disease detection", icon: Microscope },
  { href: "/analytics/digital-twin", label: "Twin analytics", icon: Radar },
  { href: "/analytics/growth-forecast", label: "Growth & forecasting", icon: TrendingUp },
  { href: "/analytics/advisory", label: "Advisory", icon: Lightbulb },
];

const ME_PATHS = ["/profile", "/history", "/plants", "/plant/", "/add-plant", "/near-me", "/gps-capture", "/new-inspection"];

/** Phone bottom tabs. Field mode: Today · Map · Me. Analyst mode: Overview · Modules · Plants · Me. */
export const TABS: Record<AppMode, NavItem[]> = {
  field: [
    { href: "/dashboard", label: "Today", icon: ClipboardCheck, exact: true },
    { href: "/digital-twin", label: "Map", icon: Map, also: ["/blocks/"] },
    { href: "/profile", label: "Me", icon: UserRound, also: ME_PATHS },
  ],
  analyst: [
    { href: "/analytics/overview", label: "Overview", icon: ChartColumn },
    // "Modules" opens a sheet with RESEARCH_MODULES (rendered by the app shell).
    { href: "#modules", label: "Modules", icon: LayoutGrid, also: RESEARCH_MODULES.map((m) => m.href) },
    { href: "/plants", label: "Plants", icon: Sprout, also: ["/plant/"] },
    { href: "/profile", label: "Me", icon: UserRound, also: ["/profile"] },
  ],
};

/** Desktop / tablet sidebar. */
export const SIDEBAR: Record<AppMode, NavGroup[]> = {
  field: [
    {
      label: "Field work",
      items: [
        { href: "/dashboard", label: "Today", icon: ClipboardCheck, exact: true },
        { href: "/digital-twin", label: "Map", icon: Map, also: ["/blocks/"] },
        { href: "/inspect", label: "Inspect a plant", icon: ClipboardList },
        { href: "/near-me", label: "Near me", icon: LocateFixed },
      ],
    },
    {
      label: "Records",
      items: [
        { href: "/plants", label: "Plants", icon: Sprout, also: ["/plant/"] },
        { href: "/history", label: "Inspection history", icon: History },
        { href: "/add-plant", label: "Add a plant", icon: PlusCircle },
        { href: "/new-inspection", label: "Full inspection form", icon: Rows3 },
        { href: "/gps-capture", label: "Re-capture GPS", icon: Satellite },
      ],
    },
  ],
  analyst: [
    { label: "Analytics", items: [{ href: "/analytics/overview", label: "Overview", icon: ChartColumn }, ...RESEARCH_MODULES] },
    { label: "Records", items: [{ href: "/plants", label: "Plants", icon: Sprout, also: ["/plant/"] }] },
  ],
};

/** "Me › More tools" (field mode): the pages that are not tabs. */
export const MORE_TOOLS: NavItem[] = [
  { href: "/plants", label: "All plants", icon: Sprout },
  { href: "/history", label: "Inspection history", icon: History },
  { href: "/near-me", label: "Near me", icon: LocateFixed },
  { href: "/add-plant", label: "Add a plant", icon: PlusCircle },
  { href: "/new-inspection", label: "Full inspection form", icon: Rows3 },
  { href: "/gps-capture", label: "Re-capture GPS", icon: Satellite },
];

export function isCurrent(item: NavItem, path: string | null | undefined): boolean {
  if (!path) return false;
  const match = (p: string) => (p.endsWith("/") ? path.startsWith(p) : path === p || path.startsWith(`${p}/`));
  if (item.exact ? path === item.href : match(item.href)) return true;
  return (item.also ?? []).some(match);
}
