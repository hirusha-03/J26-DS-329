// @vanilla/ui — shared design system (UI redesign plan §3).
// Tokens: import "@vanilla/ui/tokens.css" from each app's globals.css.
export { cn, TONE, FOCUS, type Tone } from "./cn";
export { Button, IconButton, buttonClass, type ButtonProps, type ButtonVariant, type ButtonSize } from "./components/Button";
export { TextField, SelectField, TextareaField, ErrorSummary } from "./components/Field";
export { StatusPill, Badge, SyncStatus, OfflineNotice, type SyncState } from "./components/Status";
export { Card, Section, StatCard, List, ListRow, ListRowLink, ListRowButton, ListRowContent, listRowClass } from "./components/Card";
export { Segmented, type SegmentOption } from "./components/Segmented";
export { EmptyState, ErrorState, Skeleton } from "./components/Feedback";
export { ToastProvider, useToast, type ToastOptions } from "./components/Toast";
export { Sheet, Dialog } from "./components/Overlay";
export { StepProgress, ProgressBar, Legend, type LegendShape } from "./components/Progress";
// Shell (M3): modes, navigation, sidebar, bottom tabs, page header
export { type AppMode, MODE_KEY, MODE_HOME, defaultModeForRole, readMode, writeMode, useAppMode } from "./shell/mode";
export { type NavItem, type NavGroup, TABS, SIDEBAR, MORE_TOOLS, RESEARCH_MODULES, isCurrent } from "./shell/nav";
export { type LinkRenderer, plainLink, ModeSwitch, SideNav, SideNavUser, BottomTabs, ModulesSheet, PageHeader } from "./shell/Shell";
