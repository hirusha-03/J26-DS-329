# V3 plan: all modules on the phone

Status: active, 2027-01-01. Branch `issue/hirusha/v3-phone-modules` (from `feat/overview-common`).

## Decision
- M1–M4 all usable on the phone, in one installed app (PWA).
- KPI overview stays desktop-first.
- **No full redesign.** Keep current look, pages and routes. Add phone access, fix phone layout only.
- Earlier clean-sheet V3 draft and mockups stay on `issue/hirusha/ui-redesign` for reference.

## Rules
- Existing logic unchanged: data, auth, sync, model calls, GPS, OCR. Additive only; no page or route removed.
- Teammates' modules: phone access and layout only. Logic changes go through the owner.
- Few words: 1–2 word labels, icon + word, one main action per screen.

## How
One address, one install. Field app at `/`, dashboard app at `/analytics`, proxied by the field app (`DASHBOARD_ORIGIN`). Module pages are reused, not rebuilt.

| Module | Phone use | Page | Needs |
|---|---|---|---|
| M1 Disease | photo → result → action | `/analytics/disease-detection` | main API |
| M2 Twin | map, health, hotspots, near me | `/digital-twin`, `/near-me`; analytics at `/analytics/digital-twin` | Supabase |
| M3 Vine | marker photo → length | `/analytics/growth-forecast` | main API; SAM2 trace needs a suitable server |
| M4 Advisory | ask, Sinhala/English | `/analytics/advisory` | advisory API (:8001) |
| KPIs | desktop-first | `/analytics/overview` | Supabase |

## Phases
| # | Work | Done when |
|---|---|---|
| P1 | PWA base: one address, service worker, icons, offline page, update prompt, offline sign-in (from `ui-redesign` M0, M1, M1.8) | builds + PWA + smoke tests pass |
| P2 | Phone entry: module tiles on Home; Disease / Measure / Ask on the plant page, links carry `?plant=` (Disease shows it; Measure and Ask prefill to agree with M3, M4 owners) | every module ≤ 2 taps from Home |
| P3 | Phone layout of M1–M4 pages at 360–430 px: no sideways scroll, 44 px targets, camera first | checked at 375 px + real phone |
| P4 | Hosting: both apps + main API; API login; photo shrink under host limit; advisory separately | phone test over HTTPS |
| P5 | M1 on the device (ONNX in browser), for offline checks | same results as the server on the test photos |
| P6 | Save results per plant (gaps below) | team agreed |

## PWA (every phase)
- Install: manifest, PNG + maskable icons, iOS tags.
- Offline: inspections queue and sync as today. M1, M3, M4 need signal and must say so. M1 offline comes with P5.
- Updates: "New version — Reload" prompt, never mid-inspection.
- Layout: safe areas, no zoom lock, 44 px targets.
- Test on a real Android and iPhone install before merge to Develop.

## Gaps (team / DB agreement)
| # | Need | Owner |
|---|---|---|
| G1 | Save disease results per plant | M1 |
| G2 | Save vine lengths per plant | M3 |
| G3 | Advisory history (optional) | M4 |
| G4 | Login on main + advisory APIs | all |
| G5 | SAM2 hardcoded WSL paths | M3 |
| G6 | Field-app data-loss bugs: form reset on refocus, failed photo marked synced | field app |
