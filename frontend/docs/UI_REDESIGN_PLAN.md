# UI/UX Redesign Plan — Vanilla Monitor (field app + research modules)

Branch: `issue/hirusha/ui-redesign` (from `main` @ 6d71719, 2026-12-14)
Owner: Hirusha · Design reference: `ui-ux-pro-max` skill (`D:\claude skills\ui-ux-pro-max-skill`)
Status: **M0, M1 (incl. M1.8), M2, M3 done** — next M4 (field pages) · skeleton **v2 (two modes, task-first field mode)** chosen 2026-12-14
Mockups: https://claude.ai/artifact/V7bXMutXjKumXBqnpuEZkc (page "v2 · Two modes"; "v1" page = restyle of current layout, superseded)

---

## 0. Goal and decisions

**Goal:** one consistent, mobile-first, installable PWA that covers the field app
(`frontend/monitor`) and the four research modules (`frontend/dashboard`), readable
outdoors, usable with one hand, reliable offline, and updated on installed phones
after every deploy.

### Locked decisions (2026-12-14)
| # | Decision | Choice |
|---|---|---|
| D1 | App shape | **One web address, one PWA.** Keep two Next.js codebases; dashboard served under the monitor's address at `/analytics/*`. |
| D2 | Teammates' pages (digital twin, vine growth, advisory) | **Full redesign** of layout and flow. Their logic, API calls and data shapes stay as-is; coordinate in PRs. |
| D3 | Font | **Fira Sans** (UI) + **Fira Code** (numbers, IDs, readings) + **Noto Sans Sinhala** (Sinhala fallback). |
| D4 | Platform | PWA only (no native wrapper). |
| D5 | App skeleton | **v2 = two modes.** *Field mode* (phone, task-first: Today · Map · Me) and *Analyst mode* (desktop/tablet, module sidebar). Role picks the start mode; anyone can switch. See §4. |
| L0 | **Logic preservation (hard rule)** | No change to existing logic: hooks, state, handlers, `lib/*`, `context/*`, Supabase/API calls, offline/sync, auth, validation, routing behaviour. Redesign = markup + styling + **additive** features. No page or flow removed. Element `id`s and accessible names used by tests stay. See §1.3. |
| D6 | Palette | Existing forest greens + vanilla cream/pod accent; all text pairs verified ≥4.5:1. See §3.2. |

### Open decisions (answer before the phase that needs them)
| # | Question | Recommendation | Needed by |
|---|---|---|---|
| O1 | Dark mode in v1? | Light only in v1 (outdoor use); tokens structured so dark mode is a later add. | M2 |
| O2 | Field map vs twin analytics: keep two map pages or merge into one map with an "analytics" layer? | Keep two in v1, clearly named; merge is a stretch goal with the twin owner. | M3 |
| ~~O3~~ | ~~Which inspection flow survives~~ | Decided by L0: **all three stay** (`/inspect`→`/inspect/form`, `/new-inspection`, `/inspect/step1–5`); fields differ and step1–5 is covered by TestSprite. Restyle only. | — |
| O4 | PR target and slicing | One PR per milestone into `Develop` (or a `feat/ui-redesign` umbrella branch if the team prefers). | M1 end |
| ~~O5~~ | ~~Brand colour~~ | Decided → D6. | — |
| O6 | Analyst mode on a phone (supervisor away from desk)? | Bottom tabs Overview · Modules · Plants · Me, same pages single-column. | M3 |
| O7 | Which `supervisor_accounts.role` values exist in the live DB (type says `admin \| supervisor \| inspector`)? | Map `inspector` → Field, `supervisor`/`admin` → Analyst; default Field. Check DB first. | M3 |
| O8 | Field rounds: assign zones to workers, or derive? | Derive (worker picks zone; progress = today's inspections by `supervisor_email` vs plan). Assignments = later. | M4b |
| O9 | DB changes for skip reasons + stored disease results (§4.6) | Agree with team first; disease results are M1 (Hirusha). | M7 |

---

## 1. Current state (audit 2026-12-14, code only)

### 1.1 Apps
| App | Path | Pages | Size | Notes |
|---|---|---|---|---|
| Field app | `frontend/monitor` | 20 | ~16k lines | Google sign-in, offline queue (`offline-db.ts`, `syncService.ts`), bottom tabs on phone, sidebar on desktop |
| Research modules | `frontend/dashboard` | 6 | ~5k lines | No auth, hamburger only on phone, 2 Playwright specs (44 tests) |
| Manager dashboard | `frontend/manager-dashboard` | 0 | empty | out of scope |
| Static mockups | `mock-uis/` | 5 HTML | — | 2026-08-27 prototype; reference only |

Deploy: two Render services (`render.yaml`: `vanilla-monitor-frontend`, `vanilla-monitor-dashboard`),
`output: "standalone"`, npm workspaces `frontend/*`, CI = lint + build per app.

### 1.2 Findings (ranked by skill priority)
**P1 Accessibility (critical)**
- Text ≤11px: **622** uses in monitor (77× 9px, 25× 8px), ~110 in dashboard. Worst:
  `inspect/form` 98, `add-plant` 67, monitor `dashboard` 51, monitor `digital-twin` 51,
  `history` 46, dashboard `digital-twin` 45.
- Measured contrast failures (need ≥4.5:1 for text):

  | Pair | Ratio | Uses |
  |---|---|---|
  | `slate-400` on white | 2.56 | 48 |
  | `amber-warning #F4A261` on white | 2.06 | 1 + backgrounds |
  | `white/40` on nav green | 3.15 | 2 |
  | `white/45` on nav green | 3.60 | 3 |
  | `emerald-600` on white | 3.77 | 24 |
  | `red-alert #E63946` on white | 4.17 | several |
  | OK: `text-secondary` on surface 4.61, `white/75` on nav 7.01, `warn` on `warn-soft` 4.93 | | |
- Keyboard focus styles in only 13 monitor files / 9 dashboard files.
- Heading levels skip (dashboard digital twin `h1` → `h4`).
- 95 form controls vs 79 labels/aria-labels in monitor — some unlabeled.

**P2 Touch (critical)**
- Many controls ~30px tall (`px-3 py-1.5 text-xs`); target ≥44×44px.
- Bottom-tab labels 10px; tabs have no `aria-current`.

**P3–P4 Style / performance**
- Two token sets (monitor Material-style tokens; dashboard small set) + raw Tailwind palette:
  slate 283, red 132, emerald 96, green 84, amber 80 uses; 88 hex literals in monitor, ~34 in dashboard.
- Emoji as icons in 5 files (`PlantationMap` ×2 apps, `add-plant`, `inspect/form`, `MeterCamera`).
- Infinite `animate-pulse` on decorative icons (twin page); no reduced-motion guard there.
- Fonts: monitor loads Geist but body uses system stack; dashboard has none; advisory sets its own inline font stack.

**P5 Layout**
- Page widths vary (6xl, 7xl, none). Each page has its own header style.
- `100vh`/`h-screen` ×26; no `dvh`; **no safe-area insets anywhere** (bottom tabs sit under the iOS home bar).
- `ClientLayout` path special-cases + global CSS override restyling banners on desktop.

**P7–P8 Feedback / forms**
- **28** `alert()`/`confirm()` calls across 11 pages.
- `inspect/form` is a 1,468-line single page.

**P9 Navigation**
- Three inspection flows: `/new-inspection` (desktop sidebar), `/inspect` → `/inspect/form` (Home card),
  `/inspect/step1–5` (unreachable — only linked from each other).
- Inspect is not in the phone bottom tabs (primary field task).
- "Digital Twin" appears twice in the sidebar (field map + analytics) with two drifting
  `PlantationMap.tsx` copies (347 / 316 lines) and two `plantStatus.ts` copies (797 / 588).
- Cross-app links use `MONITOR_URL` → leave the installed app.

**PWA platform**
- Both service workers: **cache-first for everything incl. HTML**, fixed cache name
  `vanilla-monitor-cache-v1` → installed users never get new UI. Offline fallback = `/` (login).
- Manifests: SVG icon only (no PNG 192/512/maskable, no apple-touch-icon), no `id`, `scope`,
  `shortcuts`, `screenshots`; monitor forces `orientation: portrait`.
- No `viewport` export (`viewportFit: cover`, `themeColor`), no `appleWebApp` metadata.
- Dashboard has **no auth**; monitor auth is client-side (localStorage) — see
  `ai_context/vanilla-monitor/known-issues.md`. Not fixed by this plan, but D1 lets the dashboard reuse the session.

### 1.3 Code map & preservation rules (explored 2026-12-14)
Every page has the same shape: **one component = state + effects + handlers, then one large JSX
`return`**, plus small presentational helpers (`Section`, `Row`, `Metric`, `FormField`…) in the same file.
Redesign therefore touches only the JSX `return` and helpers' markup; everything above it stays byte-identical.

| Page | Logic that must stay untouched |
|---|---|
| `/` login | `signInWithPassword`, `signUp`, Google OAuth (`authService`, `AuthContext`) |
| `/dashboard` Home | `loadData`, `handleDeadSubmit` (mortality), `handleQuickPhotoSubmit`, totals, recent submissions, sign-out |
| `/inspect` | QR scan (`#qr-reader-container`), map option, manual ID → `/inspect/form?…` |
| `/inspect/form` | 21 handlers (pH/EC/moisture/temp/humidity/sunlight, meter OCR, photo, fertilizer, GPS fix toggle), `handleSubmit` |
| `/inspect/step1–5` | `InspectionContext` flow (TestSprite-covered) |
| `/new-inspection` | `handlePhoto`, `handleSubmit` (own field set) |
| `/add-plant` | `handleSavePlant`, 21 state fields |
| `/history` | `loadSubmissions`, `handleSyncNow`, details open/close, `handleDeleteSubmission` |
| `/near-me` | `load`, retrieval + `retrievalLog`, trial panel |
| `/gps-capture` | `load`, `savePosition`, `sync`, session review |
| `/plants`, `/plant/[id]`, `/blocks/…` | load functions, `deriveHealth`, sunlight/shade mapping |
| `/digital-twin` (both apps) | `loadData`, `plantStatus`, `mapConfig`, `PlantationMap` logic |
| `/profile` | settings state, counts, sign-out |
| dashboard modules | `disease/api`, `advisory/api`, `overview/*` libs, `VineWorkspace` handlers |
| shared | `lib/*` (offline-db, syncService, gpsCapture, meterOcr, retrieval…), `context/*` — **not edited** |

Selectors tests depend on (keep ids + accessible names):
`#email #password #submit-login #signup-email #signup-password #submit-signup #full-name #confirm-password
#toggle-offline-btn #sync-pending-btn #qr-reader-container #ocr-file-upload #photo #plant-ids #slot-ids
#care #environment #fertilizer #measurements`; step buttons "Next Step: Plant Info", "Next: Care & Environment";
block buttons "01 Block 01 100 plants"; dashboard e2e: "Show explanation", "Analyse photo", "Analyse again",
"Check availability", "Retry explanation", slider "Highlight opacity", test ids `field-plan`, `check-context`.
One TestSprite test uses an absolute XPath (`/html/body/div[2]/main/…`) — will break on any layout change; update that test, not the app.

**Implementation pattern (per page):** (1) copy page → keep everything above `return (` unchanged;
(2) rebuild JSX with `@vanilla/ui` components, wiring the *same* state/handlers;
(3) diff check: `git diff` must show no changes above the JSX return and none in `lib/`/`context/`;
(4) run tests (Playwright/TestSprite ids) + manual offline check.

---

## 2. Target architecture — one PWA, one address

```
https://<monitor-host>/              → frontend/monitor   (field app, owns manifest + sw.js)
https://<monitor-host>/analytics/*   → rewrite → frontend/dashboard (basePath "/analytics")
```

### 2.1 Changes
1. **Dashboard** `next.config.ts`: `basePath: "/analytics"`, keep `output: "standalone"`.
   - Fix root-relative assets: `fetch("/geo/...")` in `src/lib/plantStatus.ts:312,440` and
     `mapConfig.ts` → prefix with base path (`process.env.NEXT_PUBLIC_BASE_PATH`).
   - Remove `public/manifest.json`, `public/sw.js`, the SW registration in `ClientLayout`,
     and `manifest` from metadata (monitor owns them).
   - Update Playwright `baseURL` / routes to `/analytics/...`.
2. **Monitor** `next.config.ts`: `rewrites()` → `/analytics/:path*` → `${DASHBOARD_ORIGIN}/analytics/:path*`
   (env `DASHBOARD_ORIGIN`, default `http://localhost:3001`).
3. **Render** (`render.yaml`): set `DASHBOARD_ORIGIN` on the monitor service to the dashboard
   service's URL; dashboard stays a separate service (not linked publicly).
4. **Links:** replace `MONITOR_URL` absolute links with same-origin paths. Links between apps
   are plain `<a href>` (full navigation, same origin → stays inside the installed PWA).
5. **Auth:** dashboard gets a light guard reading the same session the monitor stores
   (same origin → shared localStorage); unauthenticated → `/` (monitor login).
6. **Local dev:** `npm run dev:monitor` + `npm run dev:dashboard`; open everything via
   `http://localhost:3000`. (HMR for dashboard through the proxy may be unreliable → can still
   open `:3001/analytics` directly while developing.)

### 2.2 Shared UI package
New workspace package **`frontend/ui`** (`@vanilla/ui`), consumed by both apps:
```
frontend/ui/
  package.json          name @vanilla/ui, private, "exports" for ./tokens.css and ./*
  src/tokens.css        @theme tokens (colours, type, spacing, radius, shadow, motion, z)
  src/components/       PageHeader, AppShell, BottomTabs, SideNav, Button, IconButton, Card,
                        StatCard, Badge, StatusPill, Field (Input/Select/Textarea), Sheet,
                        Dialog, Toast, EmptyState, ErrorState, Skeleton, Tabs/Segmented,
                        ListRow, SyncStatus, OfflineBanner, StepProgress, Legend
  src/icons.ts          the only lucide import point (consistent size/stroke)
  src/hooks/            useOnline, useInstallPrompt, useToast, useReducedMotion
  src/map/              shared PlantationMap + marker styles (replaces the two copies)
```
- Both apps: `transpilePackages: ["@vanilla/ui"]`; in `globals.css`:
  `@import "@vanilla/ui/tokens.css";` and `@source "../../ui/src";` (Tailwind v4 scanning).
- Shared non-UI logic (`plantStatus.ts`) — consolidate only where both copies agree;
  otherwise leave and log as follow-up (data logic is not this plan's scope).

---

## 3. Design system

### 3.1 Principles
1. **Field first:** readable in sunlight, one-handed, gloves-friendly (large targets, high contrast).
2. **Meaning colours only for meaning:** ok / warn / danger / info never decorative, always
   paired with an icon or text (colour-blind safe).
3. **One way to do a thing:** one header, one button set, one feedback pattern, one inspection flow.
4. **Offline is a state, not an error:** always visible, never blocking.
5. **Analytics can be denser** than field screens, but body text never < 14px.

### 3.2 Colour tokens (verified 2026-12-14; ratios = text on its background)
| Token | Value | Use | Contrast |
|---|---|---|---|
| `brand-900` | `#012d1d` | headings, analyst sidebar | — |
| `brand-800` | `#1b4332` | field header, primary buttons, nav | white on it 11.1:1 |
| `brand-600` | `#2c694e` | links, ok status | 6.5:1 on white |
| `brand-100` | `#d8f3dc` | selected / active tint | — |
| `nav-text` / `nav-muted` | `#b7d3c3` / `#9fbfad` | text on `brand-800` | 6.9:1 / 5.6:1 |
| `vanilla-cream` / `vanilla-pod` | `#f6ecd6` / `#6b4a1f` | warm accent, brand mark, citations | pod on cream 6.8:1 |
| `bg` / `surface` / `surface-2` | `#f7f8f4` / `#ffffff` / `#eef1ea` | page (off-white, less glare) / card / inset | — |
| `text` / `text-muted` | `#18201b` / `#55605a` | body / secondary | 15.6:1 / 6.1:1 |
| `border` / `border-input` (`line` / `line-strong`) | `#dde3dc` / `#858f89` | dividers / input + button outlines | 3.1:1 on canvas, 3.3:1 on card (non-text ≥3:1) |
| `ok` / `ok-soft` | `#2c694e` / `#e6f2eb` | healthy, synced | 5.6:1 |
| `warn` / `warn-soft` | `#8a5000` / `#fbf0dc` | needs care, leaf spot | 5.8:1 |
| `danger` / `danger-soft` | `#b42318` / `#fdecea` | disease, stem rot, delete | 5.8:1 |
| `info` / `info-soft` | `#1f5f9e` / `#e8f0f8` | offline, waiting to sync | 5.7:1 |
| `zone-a..d` | `#0072b2` `#e69f00` `#cc79a7` `#009e73` (Okabe–Ito) | map zones only, always lettered + dark outline | non-text |

Outdoor guidance (field-app practitioners): aim ≥7:1 for primary field text (met: 15.6:1),
avoid pure white page backgrounds (glare), no thin/light-blue text on key controls.
- Replace every `slate/gray/emerald/green/red/amber/rose/indigo/blue` utility and hex literal with tokens.
- Add a token contrast check script (`frontend/ui/scripts/contrast.mjs`) run in CI.

### 3.3 Typography
- Load via `next/font/google` (self-hosted at build → works offline): Fira Sans 400/500/600/700,
  Fira Code 500 (tabular numbers), Noto Sans Sinhala 400/600.
- Stack: `--font-sans: "Fira Sans", "Noto Sans Sinhala", system-ui, sans-serif`;
  `--font-mono: "Fira Code", ui-monospace, monospace` for plant IDs, GPS, readings, percentages.
- Scale (rem, 1.25 ratio): 12 caption (badges only) · **14 small** · **16 body/inputs** ·
  18 lead · 20 h3 · 24 h2 · 30 h1. Line-height 1.5 body, 1.25 headings.
- Rule: no `text-[Npx]` arbitrary sizes; nothing below 12px; body/inputs 16px (prevents iOS zoom).

### 3.4 Spacing, shape, elevation, motion
- 4/8 rhythm: 4, 8, 12, 16, 24, 32, 48. Page gutter 16px phone / 24px tablet / 32px desktop.
- Radius: 8 (inputs, chips), 12 (cards), 16 (sheets), full (pills).
- Elevation: 3 levels only (card, raised/sticky, overlay).
- Motion tokens: 120ms (press), 200ms (enter), 280ms (sheet); ease-out enter, ease-in exit;
  every animation wrapped in `motion-safe:`; no infinite animation except active progress.
- Z-index tokens: base, sticky, nav, sheet, toast.

### 3.5 Components (specs = Definition of Done for each)
| Component | Key rules |
|---|---|
| `AppShell` | phone: header + content + `BottomTabs`; ≥1024px: `SideNav` + content. Safe-area padding, `min-h-dvh`. |
| `PageHeader` | title (h1), optional back, subtitle, actions slot, status slot (sync/offline). Same on every page. |
| `BottomTabs` | 5 items, 56px min height + `env(safe-area-inset-bottom)`, 12px labels, `aria-current`, centre **Inspect** action. |
| `SideNav` | groups "Field" / "Analytics", ≥44px rows, visible focus, text ≥12px at ≥4.5:1. |
| `Button` / `IconButton` | variants primary/secondary/ghost/danger; sizes md 44px, lg 52px; pressed state w/o layout shift; loading + disabled states; icon buttons require `aria-label`. |
| `Field` | visible label, hint, inline error (`aria-describedby`), 16px text, 48px height, error summary on submit. |
| `Sheet` / `Dialog` | replaces all `alert`/`confirm`; focus trap, Esc/close button, scrim ≥4.5:1 legibility. |
| `Toast` | success/info/error, polite live region, auto-dismiss ≥4s, action slot (Undo/Retry). |
| `StatusPill` / `Badge` | icon + text + colour; never colour alone. |
| `StatCard` | label, value (mono), delta, trend icon; skeleton state. |
| `ListRow` | ≥56px, leading icon/avatar, title/subtitle, trailing meta/chevron, whole row tappable. |
| `EmptyState` / `ErrorState` / `Skeleton` | every async section uses these (pattern already in overview `Section.tsx`). |
| `SyncStatus` / `OfflineBanner` | header chip: Synced · N pending · Offline · Syncing; tap → History. |
| `StepProgress` | wizard step indicator (reuse/replace `ProgressBar.tsx`). |
| `Legend` | for maps/charts: swatch + shape + label. |

---

## 4. Information architecture & navigation — skeleton v2 (two modes)

### 4.0 Principle
Today the app is organised **by feature** (each feature a page; the user must know where to go).
v2 organises it **by role and task**: field workers get "what to do next", analysts get
dashboards and modules. One app, one install, two skeletons sharing the same components.

```
Sign in ─► role ─┬─ inspector ──────────► FIELD MODE (phone)    Today · Map · Me
                 └─ supervisor / admin ─► ANALYST MODE (desktop) sidebar: Overview, M1–M4, Plants
          (switch any time: Me tab ↔ sidebar mode toggle; choice remembered on the device)
```

### 4.1 Field mode (phone, 3 bottom tabs)
| Tab | Route | Content |
|---|---|---|
| **Today** (start screen) | `/dashboard` (same route; Today block added above existing Home sections) | round progress (n of m done), **Next plant** card (Start · Guide me), *Needs attention* (hotspot checks), *Due in block* in walking order, *Done today* (collapsed), sync chip, search button to inspect any plant |
| **Map** | `/digital-twin` (field map) | segmented: *Today's round* (numbered route, done ticks, hotspot rings, you) · *All plants* (old Near Me) · *Hotspots*; bottom panel = next plant + Start |
| **Me** | `/profile` | mode switch (Field / Analyst), sync status + Sync now, *More tools*: Add a plant, All plants, Inspection history, Re-capture GPS, Language; Sign out |

The round loop: **Today → Inspect (`/inspect/form?plant=…`, steps) → Saved → Next plant → …**
- *Saved* screen (`/inspect/success`, reworked): summary chips, Edit, **Inspect next plant** (primary),
  Skip plant (asks reason), Back to list.
- Inspect is **not a tab**: it always starts from a task, the Next card, the map panel, or search.

### 4.2 Analyst mode (desktop/tablet sidebar; phone = O6)
Sidebar: mode toggle (Field | Analyst) · **Overview** · Disease detection (M1) · Twin analytics (M2) ·
Growth & forecasting (M3) · Advisory (M4) · Plants (→ plant timeline) · Settings.
Overview = *Field rounds today* (progress per zone/worker) · *Needs a decision* queue (hotspots,
expert reviews, skipped plants, overdue zones) · KPIs (healthy %, inspected this cycle, disease
cases, median growth) · *Plants that changed this cycle* (→ timeline).

### 4.3 What moves where (current → v2)
| Current | v2 |
|---|---|
| Phone tabs Home · Map · Near Me · History · Profile | **Today · Map · Me** |
| Home = stats, quick actions (New inspection, Add plant, Map, **Dead vine report**, **Quick photo**), recent submissions | `/dashboard` **stays the route**; Today work list is added on top; every existing section and handler kept (actions regrouped, recent → *Done today*) |
| Near Me tab | `/near-me` kept as is; reached from Map › *Nearby* and Me › More tools |
| History tab | Me › Inspection history + *Done today* |
| Add plant, Plants, GPS re-capture (Home buttons / sidebar) | Me › More tools |
| Login always → `/dashboard` | **Unchanged** (AuthGate untouched). Analyst mode only adds a client-side hop `/dashboard` → `/analytics/overview` when the stored mode is Analyst |
| After save → success page → home | After save → **next plant** in the round |
| One sidebar mixing field links + research modules | Split by mode |
| `/inspect/step1–5`, `/new-inspection` | **Kept and restyled** (L0); `/new-inspection` listed in Me › More tools as "Full inspection form" |
| Disease check only from dashboard | Also from Today (hotspot task), Map panel, plant timeline (`?plant=&hotspot=` exists) |

### 4.4 Existing logic reused (no new rules)
| v2 need | Existing code to reuse |
|---|---|
| Which plants are due + why (ranked) | `dashboard/src/lib/overview/fieldPlan.ts` — weighted reasons (disease hotspot 100, high-risk overdue 80, expert-review hotspot 60, moderate overdue 50, never inspected 40, weak GPS 15). Move to `@vanilla/ui`/shared lib, filter by zone/block. |
| Overdue / data trust | `lib/overview/dataTrust.ts` (`last_inspection_date`) |
| Hotspots | `plant_health_hotspots`, `twin_state`, `plantStatus.ts` |
| Plants changed this cycle / health by cycle | `lib/overview/cycleChanges.ts`, `health_trends` |
| Distance to plant | haversine in `monitor/src/lib/retrieval.ts` |
| Sync chip count | `offline-db.ts` `getPendingCount()` |
| Offline save + sync | `offline-db.ts`, `syncService.ts` (unchanged) |
| Per-worker progress | inspections carry `supervisor_email` |
| Role | `supervisor_accounts.role` (AuthContext already reads it) |
| Plant timeline | `plant/[plant_id]` page History/Timeline sections |
| Form with plant pre-selected | `/inspect/form?…` query (exists) |

### 4.5 New logic (no DB change) — M4b
| Item | Rule |
|---|---|
| Today list | `fieldPlan` items for the chosen zone/block → sections: attention (hotspot reasons), due (rest), done (today's inspections by this user) |
| Walking order | sort due by block → row → plant number, **alternating direction per row** (serpentine); fallback nearest-first from GPS |
| Next plant | after save: first not-done item in walking order; none left → round-complete state |
| Mode switch | role → default mode (O7); user override in `localStorage`; route guard sends each mode to its home |
| Field rounds (analyst) | today's inspections per `supervisor_email` and per zone vs plan size (O8: no assignment table) |
| Median growth | from inspection `height` per plant over the last 30 days |
| Map route | draw walking order (numbered markers + dashed path) on existing Leaflet map |
| Direction arrow | optional (device orientation); drop if unreliable |

### 4.6 New data (DB change — needs team agreement, O9) — M7
| Item | Why | Owner |
|---|---|---|
| **Skip reason** (`skips` table or inspection status: plant, reason, user, time) | skipped plants stay due; feed *Needs a decision* | field app (shared) |
| **Stored disease results** (`disease_checks`: plant, photo ref, class, scores, action, model version, user, time) | dashboard is **read-only today** (no inserts); needed for "Save to plant", expert-review queue, timeline photo checks | **M1 (Hirusha)** |
| Round assignments (optional) | "Zone C not scheduled" | later / only if O8 changes |

### 4.7 Cross-cutting
- **Back behaviour:** every non-tab page has a header back button; deep links work on cold start.
- **Disease check deep link** from field: `/analytics/disease-detection?plant=&hotspot=` (exists).
- Field mode never shows analytics clutter; analyst mode never hides field data (rounds widget).

---

## 5. PWA platform (Phase 1)

### 5.1 Service worker (`frontend/monitor/public/sw.js`, rewrite)
| Request | Strategy |
|---|---|
| Navigations (HTML) | **network-first**, 3s timeout → cached page → `/offline` page |
| `/_next/static/*`, fonts, icons | cache-first (immutable, hashed) |
| `/geo/*` and other static data | stale-while-revalidate |
| API / Supabase / non-GET | network only (offline queue stays in `offline-db.ts`) |
- Cache name includes build id (inject at build, e.g. `scripts/stamp-sw.mjs` → `sw.js?v=<build>`
  or constant replaced at build). Delete old caches on `activate`.
- **Update flow:** new SW waits → app shows "New version available — Reload" toast →
  `postMessage('SKIP_WAITING')` → reload. (Avoid silent `skipWaiting` mid-inspection.)
- **Migration:** the old `vanilla-monitor-cache-v1` is deleted by the new SW's `activate`.
  Old dashboard SW on the dashboard's former origin: ship a tiny self-unregistering `sw.js` there once.
- Scope `/` covers `/analytics/*`. Keep the dev-mode self-destruct.

### 5.2 Manifest (`frontend/monitor/public/manifest.json`)
- `id: "/"`, `scope: "/"`, `start_url: "/dashboard?source=pwa"`, `display: "standalone"`,
  `orientation: "any"`, `theme_color` = `brand-800`, `background_color` = `bg`.
- Icons: PNG 192, 512, maskable 192/512 (safe zone), keep SVG; `apple-touch-icon` 180 PNG.
- `shortcuts`: New inspection (`/inspect`), Near me, Disease check (`/analytics/disease-detection`).
- `screenshots`: 2 phone (narrow) + 1 desktop (wide) for the rich install UI.

### 5.3 Metadata & CSS (both apps' `layout.tsx` / `globals.css`)
- `export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor }`
  (no `maximumScale` — zoom must stay allowed).
- `metadata.appleWebApp = { capable: true, statusBarStyle: "default", title: "Vanilla" }`, `icons.apple`.
- Safe areas: `--safe-top/bottom/left/right: env(safe-area-inset-*)` used by `AppShell`, `BottomTabs`, sticky bars.
- Replace `h-screen`/`min-h-screen`/`100vh` with `dvh` variants (26 places).
- `overscroll-behavior-y: contain` on app shell; `touch-action: manipulation` on controls;
  `-webkit-tap-highlight-color: transparent` with our own pressed state.

### 5.4 Install & offline UX
- `useInstallPrompt`: Android `beforeinstallprompt` → "Install app" in Profile + one-time Home card;
  iOS: "Share → Add to Home Screen" hint card (detect iOS Safari, not standalone).
- `/offline` page; `SyncStatus` in `PageHeader`; pending items badged in History;
  consistent use of `useOnline` (replace ad-hoc `navigator.onLine` checks).

---

## 6. Page-by-page redesign

Legend: **Own** = owner (H = Hirusha, M2/M3/M4 = teammate module, F = field app/shared).
Tiny = count of ≤11px text uses today.

### 6.1 Field app (`frontend/monitor`)
| Route | Own | Today | Redesign target | Pri |
|---|---|---|---|---|
| `/` login | F | Google sign-in, spinner states use raw emerald/slate | Brand splash, single large "Sign in with Google", denied/offline/error states, version footer | P1 |
| `/today` **Today** (new landing; `/dashboard` redirects) | F | old Home: 777 lines, tiny 51 | v2 §4.1: round progress, Next plant card, Needs attention, Due in walking order, Done today, sync chip, search | P1 |
| `/inspect` select plant | F | 341 lines | Search + recent + near-me tabs (`Segmented`), large `ListRow`s, scan/enter ID | P1 |
| `/inspect/form` | F | 1,468 lines, tiny 98, 4 alerts, emoji | Split into section components + `StepProgress`; sticky bottom bar (Back/Next/Save); `Field` everywhere; meter OCR in `Sheet`; draft autosave notice; inline errors + summary | P1 |
| `/inspect/success` → **Saved / next plant** | F | 133 lines, ends the flow | Summary chips, Edit, **Inspect next plant**, Skip (reason, Phase 7 stores it), Back to list | P1 |
| `/inspect/step1–5` | F | no UI link, but 35 TestSprite tests use it | **Keep**, restyle only (L0) | P3 |
| `/new-inspection` | F | 532 lines, different field set (humidity, temp, supervisor, date) | **Keep**, restyle; entry in Me › More tools (L0) | P2 |
| `/add-plant` | F | 851 lines, tiny 67, 2 alerts, emoji | Stepped form (location → details → photo/GPS → review), `Field`s, GPS accuracy indicator, `Sheet` confirms | P1 |
| `/history` | F | 718 lines, tiny 46, 5 alerts | Filter chips (All/Pending/Synced/Failed), grouped by day, status pills, retry per item, `Toast` instead of alerts | P1 |
| `/digital-twin` field map | F/M2 | 846 lines, tiny 51, emoji | Segmented *Today's round* (numbered route) · *All plants* · *Hotspots*; full-height map, bottom sheet plant details (drag + button alt), `Legend`, zone filter chips, locate-me FAB, shared `PlantationMap` | P2 |
| `/near-me` | F | 625 lines, 1 alert | Folded into Map › *All plants* (distance list + map); route kept as redirect | P2 |
| `/plants` | F | 393 lines | Searchable list, filters (zone/status), `ListRow`, empty state | P2 |
| `/plant/[plant_id]` | F | 530 lines | Header w/ status pill; tabs Overview · Inspections · Health; actions Inspect / Disease check / Re-capture GPS | P2 |
| `/blocks/[zone]/[block]` | F | 343 lines | Block summary + plant grid/list, same `ListRow`/status patterns | P3 |
| `/gps-capture` | F | 506 lines | Single-purpose capture screen: accuracy meter, big capture button, confirm sheet | P3 |
| `/profile` → **Me** | F | 182 lines, 4 alerts | Mode switch, sync + Sync now, More tools (Add plant, All plants, History, Re-capture GPS, Language), install app, Sign out (confirm `Sheet`) | P1 |
| `/offline` (new) | F | — | Offline fallback page | P1 |

### 6.2 Research modules (`frontend/dashboard` → `/analytics/*`)
| Route | Own | Today | Redesign target | Pri |
|---|---|---|---|---|
| `/analytics/overview` (analyst home) | H | good patterns (Section, loading/error) | v2 §4.2: Field rounds today, Needs a decision, KPIs, Plants changed this cycle; mode toggle in sidebar | P1 |
| `/analytics/disease-detection` | H | good a11y; Grad-CAM panel | Phone flow: capture/upload → result card → explanation `Sheet`; camera capture (`capture="environment"`); keep `?plant=&hotspot=` | P1 |
| `/analytics/digital-twin` | M2 | 779 lines, tiny 45, own palette, emoji, pulse | Twin analytics: hotspot list ↔ map, `Legend`, filters as chips, referral to M1 as action button, no infinite animation, tokenised | P2 |
| `/analytics/growth-forecast` | M3 | 1-line page + `VineWorkspace` 834 + `GrowthForecast` 149 | Measure flow as steps (photo → route → calibrate → result), chart with accessible legend/tooltip, recent measurements list | P2 |
| `/analytics/advisory` | M4 | 446 lines, own font stack | Chat layout for phone (sticky composer above safe area, keyboard-aware), Sinhala rendering via shared font stack, source citations as chips, model status pill | P2 |

### 6.3 Mockups
Use `mock-uis/*.html` (2026-08) as content reference only; new visuals come from §3.

---

## 7. Milestones

Work on `issue/hirusha/ui-redesign`; one PR per milestone (O4). Every milestone: lint + build +
existing tests green, behaviour/data unchanged unless listed, §8 checklist for touched pages.

### M0 — Baseline & safety net
- [x] M0.1 Plan + mockup link committed; `ai_context` pointer
- [x] M0.2 Playwright in `frontend/monitor` (login, home, inspect, history smoke; mocked Supabase/auth)
- [x] M0.3 Baseline screenshots of every page at 375 / 768 / 1280 (both apps)
- **Exit:** baseline exists; tests run locally

### M1 — PWA platform & one address
- [x] M1.1 Service worker rewrite: network-first pages, cache-first `/_next/static`, versioned cache, old v1 cache purge
- [x] M1.2 Update prompt toast ("New version — Reload") + `/offline` page
- [x] M1.3 Manifest: `id`, `scope`, PNG + maskable icons, apple-touch-icon, shortcuts, `orientation: any` (store `screenshots` → M6, after the new UI exists)
- [x] M1.4 Root metadata: `viewport` (viewportFit cover, themeColor), `appleWebApp`; safe-area vars (bottom nav uses them). `dvh` swap → M3.1 with the shell
- [x] M1.5 Dashboard `basePath: /analytics`, `/geo` asset paths, remove its manifest + SW
- [x] M1.6 Monitor rewrite `/analytics/*` → `DASHBOARD_ORIGIN`; `render.yaml` env
- [x] M1.7 Dashboard auth guard (shared same-origin session)
- **Exit:** installed PWA reaches field + analytics without leaving the app; redeploy shows update prompt; offline shows cache or `/offline`
- **Done 2026-12-14:** `npm run test:pwa -w frontend/monitor` (prod builds, see `monitor/e2e-pwa/README.md`) 4/4; dashboard e2e 44/44 under `/analytics`; monitor smoke 18/18.
- **Finding F1 (existing logic, not changed):** offline *cold start* hangs on "Verifying access…" — `AuthContext.checkAllowlist` queries Supabase on every start and never resolves offline. Field app unusable without signal until it was opened online in the same session. Fix = auth logic change (e.g. remember last successful allowlist check on the device for N days) → **needs owner OK**; proposed as M1.8.
- [x] M1.8 (approved 2026-12-14) Offline cold start: last successful allowlist check remembered on the device for 7 days (same email); used when offline or Supabase unreachable; offline start with an expired token opens from the stored session and is not signed out while offline. Real "not allowed" or sign-out clears it. Tests: `e2e-pwa/offline-signin.spec.ts`
- Deploy notes: `DASHBOARD_ORIGIN` must be set on the frontend service **at build time** (rewrites are compiled); dashboard dev URL is now `http://localhost:3001/analytics`; users who installed the old separate dashboard app should remove it.

### M2 — Design system (`@vanilla/ui`)
- [x] M2.1 Workspace package scaffold; `transpilePackages` + Tailwind `@source` in both apps
- [x] M2.2 Tokens (§3.2–3.4) as `@theme`; contrast check script in CI
- [x] M2.3 Fonts via `next/font` (Fira Sans, Fira Code, Noto Sans Sinhala)
- [x] M2.4 Primitives: Button, IconButton, Field, Badge/StatusPill, Card, StatCard, ListRow, Segmented
- [x] M2.5 Feedback: Toast, Sheet, Dialog, EmptyState, ErrorState, Skeleton, SyncStatus, OfflineBanner, StepProgress, Legend
- [x] M2.6 Dev-only `/dev/ui` showcase
- **Exit:** every component meets its §3.5 spec; contrast script passes
- **Done 2026-12-14:** `frontend/ui` (`@vanilla/ui`) linked as workspace dep in both apps; tokens use NEW names (canvas, card, inset, ink, line, brand-*, map-*) so existing classes are untouched; dashboard ok/warn/danger now from shared tokens (warn #8a5000, better contrast); `line-strong` darkened to #858f89 (3:1 on canvas). Fonts loaded as CSS vars only (pages switch in M3–M5). Showcase `/dev/ui` (dev only; prod renders not-found). CI runs `contrast.mjs`; Render builds from repo root + buildFilter `frontend/ui/**`. Tests: monitor 26/26 (incl. showcase: no h-scroll, ≥44px), dashboard 44/44, PWA 8/8.

### M3 — Shell, modes & navigation (v2 skeleton)
- [x] M3.1 `AppShell` + `PageHeader` (safe areas, sync chip) — PageHeader built (pages adopt it in M4); layouts use dvh + safe-area padding
- [x] M3.2 Field `BottomTabs` (Today · Map · Me); analyst `SideNav` with mode toggle — shared SideNav/BottomTabs in @vanilla/ui; old SideNav/BottomNav (both apps) removed, their sign-out/user/current-page logic carried over
- [x] M3.3 Mode layer (additive): role → default mode (O7), localStorage override, nav shell per mode, optional `/dashboard`→analyst hop; AuthGate untouched — vm_mode (localStorage, shared by both apps), role default supervisor/admin→analyst else field, first /dashboard view per session hops analysts to /analytics/overview
- [x] M3.4 Entry points (no route removed): Today on `/dashboard`; Near Me, History, Add plant, Plants, Full inspection form, GPS re-capture under Me › More tools — Me shows mode switch + More tools (Profile logic untouched)
- [x] M3.5 Remove `ClientLayout` path special-cases + desktop banner CSS override — partial: wizard-page layout rules KEPT (pages still old) and desktop banner CSS override kept until M4 page restyles
- [x] M3.6 Analyst mode on phone (O6) — analyst phone tabs Overview · Modules (sheet) · Plants · Me
- **Exit:** both modes navigable on phone + desktop; no content under bars
- **Done 2026-12-14:** tests monitor 37 (+shell.spec: tabs/sidebar per mode, Me current, Modules sheet, mode switch persists, supervisor lands on analytics / inspector stays, no tabs on wizard pages), dashboard 44+4 (shell.spec), PWA 8/8 ×2. Browser check: analyst landing + Field/Analyst switch work with a real account.
- Notes: field "Map" (/digital-twin) is a tab/sidebar item again (a teammate had hidden it from the old desktop sidebar in 6d236d0 — confirm with M2 owner). Sidebar breakpoint unified at lg (dashboard was md). TestSprite's absolute-XPath test needs updating.

### M4 — Field mode pages
- [ ] M4.1 Login (role-aware landing, error/offline states)
- [ ] M4.2 Today (§4.1) on existing data (`fieldPlan`, `dataTrust`, `getPendingCount`)
- [ ] M4.3 `/inspect/form` shown in steps + sticky action bar (same state + `handleSubmit`, sections only re-laid out); `/new-inspection` and `/inspect/step1–5` restyled, kept
- [ ] M4.4 Saved → next plant screen
- [ ] M4.5 Map: Today's round / All plants / Hotspots; shared `PlantationMap`
- [ ] M4.6 Me (mode switch, sync, more tools) + Plants list, Plant timeline, Add plant, History, GPS re-capture, Blocks restyled
- [ ] M4.7 Replace all 28 `alert`/`confirm`; remove emoji icons; tokens only
- **Exit:** zero `text-[8–11px]`, raw palette classes and `alert(` in `frontend/monitor/src`

### M4b — Field workflow logic (no DB change, §4.5)
- [ ] M4b.1 Move `fieldPlan`/`dataTrust` to shared lib; zone/block filter
- [ ] M4b.2 Walking order (serpentine block → row → plant no.; GPS fallback)
- [ ] M4b.3 Next-plant selection + round-complete state
- [ ] M4b.4 Map route drawing (numbered markers + dashed path)
- [ ] M4b.5 Unit tests for ordering + next-plant rules
- [ ] M4b.6 **PWA/offline:** cache the plan inputs (`twin_state`, hotspots, plants) in IndexedDB so Today + route work with no signal; show data age; new keys only, existing `offline-db` stores untouched
- [ ] M4b.7 `fieldPlan`/`dataTrust` reused by moving the files unchanged into the shared package (imports updated, bodies identical)
- **Exit:** a full round can be walked Today → Inspect → Next without returning home

### M5 — Analyst mode pages
- [ ] M5.1 Overview (§4.2): field rounds, needs-a-decision (existing sources), KPIs, plants changed
- [ ] M5.2 Disease detection (M1, Hirusha)
- [ ] M5.3 Twin analytics (M2) — owner review before merge
- [ ] M5.4 Growth & forecasting (M3) — owner review
- [ ] M5.5 Advisory (M4) — owner review; Sinhala font stack
- [ ] M5.6 Plants + plant timeline (analyst view)
- **Exit:** same as M4 for `frontend/dashboard/src`; dashboard Playwright green

### M6 — Hardening & release
- [ ] M6.1 §8 checklist on every page; axe scan; Lighthouse (PWA, a11y ≥95)
- [ ] M6.2 Real devices: Android install, iOS add-to-home, offline round → sync
- [ ] M6.3 After-screenshots vs baseline in PR; README + `ai_context` updates
- **Exit:** merged to Develop → main

### M7 — DB-backed features (needs team agreement, O9, §4.6)
- [ ] M7.1 Skip reasons (table/migration, offline queue support, UI in Saved screen)
- [ ] M7.2 Stored disease results (M1): table + API insert, "Save to plant", timeline entries
- [ ] M7.3 *Needs a decision* adds expert reviews + skipped plants
- [ ] M7.4 (optional) round assignments (O8)

## 8. Definition of Done per page (from ui-ux-pro-max pre-delivery checklist)
- [ ] Ran targeted skill searches for the page's concerns (e.g. `"multi-step form progress" --domain ux`).
- [ ] Tested at 375px, large phone, tablet, landscape; with reduced motion and 200% text size.
- [ ] Touch targets ≥44px; nothing hidden behind safe areas or sticky bars.
- [ ] Only tokens (no raw palette/hex); one icon family (lucide via `@vanilla/ui/icons`); no emoji icons.
- [ ] Text ≥4.5:1; colour never the only indicator; decorative icons `aria-hidden`.
- [ ] Every control labelled; icon buttons named and expose state; focus visible; tab order = visual order.
- [ ] Forms: visible labels, hints, inline errors, error summary focus on submit.
- [ ] Loading (skeleton), empty, error, offline states present.
- [ ] Pressed/disabled states clear; no layout shift on press; animations `motion-safe`.
- [ ] Drag/swipe has a button alternative (map sheets, vine route editor).
- [ ] No `alert`/`confirm`; success and failure confirmed via `Toast`/`Sheet`.

## 9. Testing
| Layer | Tool | Scope |
|---|---|---|
| Lint/build | existing CI | both apps + `@vanilla/ui` |
| Contrast | `frontend/ui/scripts/contrast.mjs` (CI) | all token pairs used for text |
| E2E | Playwright (dashboard existing 44 + new monitor smoke) | key flows at 375px and 1280px |
| A11y | `@axe-core/playwright` | every route, fail on serious/critical |
| PWA | Lighthouse CI or manual | installability, offline, SW update |
| Manual | Android + iPhone | install, offline inspect → sync, Sinhala text, sunlight readability |
| Legacy | `frontend/monitor/testsprite_tests` | update selectors or mark obsolete |

## 10. Risks & mitigations
| Risk | Mitigation |
|---|---|
| Large diff conflicts with teammates' work | Repo idle since 2026-10-22; announce branch; small PRs per module; logic untouched |
| Rewrite proxy adds latency / Render cold starts on two services | Measure in Phase 1; fallback = Render custom-domain path routing or merging apps later |
| Old SW on installed phones keeps stale UI | New SW deletes v1 cache; same `sw.js` URL; update toast; one-time self-unregister SW on old dashboard origin |
| Splitting `inspect/form` breaks offline submission | Keep data/sync code untouched; move JSX only; Playwright offline test before/after |
| Teammates disagree with redesign of their module | Screenshots + PR review by owner before merging their page (Phase 5) |
| Client-side auth still weak | Out of scope; documented in known-issues; dashboard guard is UX only |
| Scope creep | Anything not in §6 goes to a follow-up list in this file |
| v2 DB changes (skips, disease results) touch shared schema | Isolated in M7; migration reviewed by team; UI ships first without them |

## 11. Follow-ups (not in this plan)
- Server-side auth / Supabase RLS review.
- Merge field map and twin analytics into one map (O2 stretch).
- Dark mode (O1).
- Consolidate duplicated `plantStatus.ts` logic.
- `frontend/manager-dashboard`.
