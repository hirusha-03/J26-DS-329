# Unified Platform Plan — one hostable Vanilla Monitor

Branch: `issue/hirusha/unified-platform` (created 2026-12-14 from `issue/hirusha/ui-redesign` @ bb020a2,
because it builds on the redesign's M1 "one address" work; rebase onto `Develop` once the redesign PR merges).
Owner: Hirusha · Status: **PLAN — not started** · Related: `frontend/docs/UI_REDESIGN_PLAN.md`

---

## 0. Goal

Run **every module of J26-DS-329 as one product** that the plantation can actually use every day,
not a set of demos that only work on one laptop:

- one web address and one installable PWA (field app + four research modules);
- every backend feature live in production: disease detection **with** Grad-CAM, ArUco measuring,
  **SAM2 vine tracing**, digital twin, **advisory (RAG + LLM)**;
- the same setup runs locally with one command;
- data that matters is stored centrally (not only on one phone or laptop);
- deploys are repeatable, secrets are handled properly, failures are visible.

### Rules carried over from the redesign
- **L0 — preserve logic:** module behaviour and outputs stay the same; this plan changes *where and
  how* things run, plus clearly listed additions. Teammates' modules change only with their agreement.
- **PWA always in scope:** install, offline behaviour, service-worker updates and phone use are part
  of every milestone (see §7).

---

## 1. Current state (audit 2026-12-14, local run + code)

| Part | Code | Runs today | Production today | Gap |
|---|---|---|---|---|
| Field app (PWA) | `frontend/monitor` (Next 16) | ✅ `npm run dev:monitor` :3000 | Render web service | — |
| Research dashboard | `frontend/dashboard` (Next 16, basePath `/analytics`) | ✅ :3001, proxied at :3000/analytics | Render web service (proxied after M1) | — |
| Core API | `backend/app` (FastAPI): plants, inspections, submissions, gps, mortality, **disease (ONNX)**, twin, vine measure (ArUco, OpenCV) | ✅ :8000, `/health` DB ok | Docker image → GHCR → Render (`deploy.yml`) | no auth on endpoints |
| Grad-CAM explanations | `backend` + `requirements-explain.txt` (torch CPU) | ⚠️ only with `.venv-explain` + `M1_EXPLAIN_ENABLED=true` | image build arg `WITH_EXPLANATIONS` (off) | not deployed |
| **SAM2 vine tracing** | `backend/app/routers/vine_tracing.py` → subprocess `guided_vine_tracer_v8.py` | ❌ 503 "installation incomplete" | ❌ | paths hard-coded to WSL `/mnt/f/vanilla-sam2/...` (lines 14–17); torch + SAM2 + checkpoint not in any image |
| **Advisory (RAG)** | `backend/ml/advisory/src/api.py` (separate FastAPI: `/health`, `/ask`, `/demo-cache`), BGE-M3 + FAISS + OpenRouter | ❌ "API not reachable" | ❌ | no venvs, no knowledge PDF, no FAISS index/cache, no `OPENROUTER_API_KEY`; frontend expects `NEXT_PUBLIC_ADVISORY_API_URL` (default :8001) |
| Database / auth / files | Supabase (Postgres, Auth, Storage `inspection-photos`) | ✅ | ✅ | migration `2026-10-21_health_hotspots.sql` not applied; RLS not in repo |
| Disease model weights | `backend/scripts/fetch_model.py` (release download at image build) | ✅ | ✅ | — |
| Growth measurements | `VineWorkspace` | ✅ | ✅ | **stored only on the device that took them** (localStorage) |
| Disease results | dashboard | ✅ | ✅ | **not stored** (dashboard never writes to the DB) |

Memory/compute reality (why "just deploy it" fails): core API ≈ 300–500 MB; torch CPU + SAM2-tiny ≈
1.5–2.5 GB while tracing; BGE-M3 embedder ≈ 2.5–3.5 GB resident; Next apps ≈ 200–300 MB each.
Render's free/starter instances (512 MB) cannot hold the ML parts.

---

## 2. Target architecture

```
                        https://vanilla.<domain>   (one origin, HTTPS, one PWA)
                                   │
                         ┌─────────┴─────────┐
                         │  Reverse proxy     │  Caddy: TLS, gzip, routing, size limits
                         └─┬───────┬───────┬──┘
             /  (field app)│       │/api/* │/advisory/*
     /analytics/* (dashboard)      │       │
          ┌────────────────┴──┐ ┌──┴─────┐ ┌┴──────────────┐
          │ web: monitor +     │ │ api    │ │ advisory      │
          │ dashboard (Next)   │ │FastAPI │ │ FastAPI       │
          └────────────────────┘ │ core + │ │ BGE-M3+FAISS  │──► OpenRouter (LLM)
                                 │ ONNX + │ └───────────────┘
                                 │ ArUco  │
                                 └──┬─────┘
                        jobs (HTTP) │
                                 ┌──┴──────────────┐
                                 │ ml-worker        │ torch CPU: SAM2 tracing, Grad-CAM
                                 └─────────────────┘
                  all services ──► Supabase (Postgres, Auth, Storage)
```

### 2.1 Decisions to take (recommendations in bold)
| # | Question | Options | Recommendation |
|---|---|---|---|
| H1 | Where to host | (a) one VM + Docker Compose · (b) Render, several paid services · (c) split: web on Render/Vercel, ML on a VM/serverless | **(a) one VM** (e.g. 4 vCPU / 8 GB, ~US$15–50/month by provider): the ML parts need RAM, one machine keeps one origin and one deploy |
| H2 | Advisory: separate service or merged into the core API? | separate container · router inside `backend/app` | **separate container** (different heavy deps, can restart/scale alone); same repo, same proxy, path `/advisory` |
| H3 | SAM2 + Grad-CAM: inside core API or worker? | in-process · subprocess in API image · **ml-worker container** | **ml-worker** with torch CPU; core API calls it over HTTP; core image stays small and fast to boot |
| H4 | Long tasks (SAM2 ≈ 10–60 s on CPU) | synchronous request · job + poll | **job + poll** (`POST /api/vine/trace` → `202 {job_id}` → `GET /api/jobs/{id}`), keeps the existing response shape inside the job result (L0) |
| H5 | LLM provider | OpenRouter (current) · other | keep **OpenRouter** (`OPENROUTER_API_KEY`, `ADVISORY_LLM_MODEL`); key stored only on the server |
| H6 | Knowledge-base PDF + FAISS index location | in git · in image · Supabase Storage (private) · VM volume | **Supabase Storage private bucket** (`advisory-kb`), pulled by a one-off build job into a **volume**; never in git or public images |
| H7 | Domain | provider subdomain · own domain | own subdomain with HTTPS (needed for PWA install + service worker) |
| H8 | GPU? | none · on demand | **none** to start (CPU tiny SAM2); revisit if tracing time hurts field use |

---

## 3. Unification work by area

### 3.1 One origin, one entry point
- Reverse proxy (Caddy) routes: `/` → monitor, `/analytics/*` → dashboard, `/api/*` → core API,
  `/advisory/*` → advisory API (path prefix stripped), `/healthz` aggregate.
- Frontends call **relative** URLs (`/api/...`, `/advisory/...`) via existing env vars
  (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_ADVISORY_API_URL`) → no CORS in production; CORS kept for local dev.
- The monitor's `/analytics` rewrite (M1) stays for Render/local; behind Caddy the proxy routes directly.
- Upload limits at the proxy match the API's (disease photos ≤ 10 MB, vine photos).

### 3.2 Core API (`backend/app`)
- Container as today (`backend/Dockerfile`), Python 3.11, ONNX model fetched at build.
- **Auth:** verify the Supabase JWT on every non-health route (FastAPI dependency); allowlist check
  same as the apps (`supervisor_accounts`). Today the API has none — required before going public.
- Config from env only; add `ML_WORKER_URL`, `JOB_TIMEOUT_S`.
- `/health` reports DB, model version, worker reachability.

### 3.3 ml-worker (SAM2 + Grad-CAM)
- New image `backend/ml-worker` (or Dockerfile target): torch CPU, `sam2`, OpenCV,
  `guided_vine_tracer_v8.py` from `backend/ml/growth_forecasting/scripts/`, checkpoint
  `sam2.1_hiera_tiny.pt` baked in (or volume), explanation deps from `requirements-explain.txt`.
- `vine_tracing.py`: paths from env (`SAM2_PYTHON`, `SAM2_SCRIPT`, `SAM2_CHECKPOINT`), **current WSL
  paths stay as defaults** so the module owner's local setup keeps working (L0).
- Job API (H4); one job at a time per worker (CPU), queue in memory first; Redis only if needed.
- Grad-CAM: enable `M1_EXPLAIN_ENABLED` via the worker (same `/api/disease/explain` contract).

### 3.4 Advisory API
- Image from `backend/ml/advisory` with `requirements-features.txt`; BGE-M3 weights downloaded at
  **build** (respects `HF_HUB_OFFLINE=1` at runtime); FAISS index + caches on a volume.
- One-off job `advisory-build`: pull PDF from private storage → `build_index.py` → `features.py`.
  Re-run when the knowledge base changes. Committed classifier files reused (no retrain).
- Secrets: `OPENROUTER_API_KEY`, `ADVISORY_LLM_MODEL` from the server's env/secret store.
- Served at `/advisory` (H2); `/health` reports index loaded + LLM reachable.
- Rate limit `/ask` per user (LLM cost control); require the same Supabase JWT.

### 3.5 Data that must be central (product gaps, needs module owners)
| Data | Today | Unified target | Owner |
|---|---|---|---|
| Disease checks (class, scores, action, model version, photo ref, plant) | not stored | table `disease_checks` + photo in Storage | M1 Hirusha (also redesign M7.2) |
| Vine measurements (length, route, calibration, photo) | localStorage on one device | table `vine_measurements` + photo in Storage; offline queue like inspections | M3 owner |
| Advisory Q&A (question, answer, sources, feedback) | not stored | optional `advisory_queries` for quality review | M4 owner |
| Hotspots | migration not applied | apply `2026-10-21_health_hotspots.sql` | M2 owner |
| Skip reasons (redesign v2) | — | redesign M7.1 | field app |
- All new tables: RLS on, migrations in `backend/migrations/`, applied with the Supabase CLI in CI.

### 3.6 Configuration and secrets
- One `.env.example` per service + a root `deploy/.env.example` listing everything; real values only
  on the host / CI secrets. Inventory: Supabase URL + anon key (public), service-role key (server
  only, if needed for jobs), OpenRouter key, model release token (if private), domain, CORS list.
- `NEXT_PUBLIC_*` values are baked at web build time → build per environment.

### 3.7 Local development = production shape
- `deploy/docker-compose.yml` with profiles: `core` (web + api), `ml` (+ ml-worker),
  `advisory` (+ advisory). `docker compose --profile all up` runs everything on a laptop.
- Keep the fast path (`npm run dev:*`, `uvicorn --reload`) for daily coding; compose for
  integration checks and demos-that-are-not-demos.

### 3.8 CI/CD
- Build and push images to GHCR: `web`, `api`, `ml-worker`, `advisory` (extend `deploy.yml`).
- Deploy: SSH to the VM → `docker compose pull && up -d` (or Render deploy hooks if H1 = b).
- Migrations job before deploy; smoke tests after deploy (health of all services, one `/ask`,
  one tiny trace on a fixture image, one disease predict).
- Existing checks stay: lint/build, M1 CI, CodeQL, contrast, PWA tests.

### 3.9 Operations
- Health dashboard / uptime pings on `/healthz`; container logs shipped or at least rotated.
- Backups: Supabase (plan-dependent) + volume snapshot for advisory index.
- Cost guardrails: LLM spend alert, request size limits, worker concurrency 1.

---

## 4. PWA / mobile app (always in scope)
- One origin (§3.1) keeps the installed app inside its scope for every module.
- Service worker (redesign M1): API (`/api`, `/advisory`) stays **network-only**; field data keeps
  using the existing IndexedDB queue. Add offline-aware UI for online-only features:
  disease check / SAM2 / advisory show "needs a connection — saved to try later" instead of failing.
- Optional offline queue for **disease photos** and **vine photos** (take photo offline, run the
  model when back online) — new behaviour, needs module-owner OK.
- Long jobs (SAM2) must survive the phone screen locking: poll by `job_id`, resume on return.
- Test on real Android + iOS installs after each milestone (`npm run test:pwa` + manual).

---

## 5. Milestones

### U0 — Decisions & inventory
- [ ] U0.1 Decide H1–H8 with the team (owners of M2/M3/M4 sign off on their parts)
- [ ] U0.2 Secrets inventory + who holds the knowledge-base PDF and OpenRouter account
- [ ] U0.3 Pick host + domain; budget check

### U1 — Production-shaped local stack
- [ ] U1.1 `deploy/docker-compose.yml` (web, api, proxy) + Caddyfile; one origin locally (`https://vanilla.localhost`)
- [ ] U1.2 Web image (monitor + dashboard), API image (existing), health checks
- [ ] U1.3 Relative API URLs via env; CORS only for dev

### U2 — SAM2 + Grad-CAM worker
- [ ] U2.1 `vine_tracing.py` paths from env (WSL defaults kept)
- [ ] U2.2 ml-worker image (torch CPU, sam2, checkpoint, explain deps)
- [ ] U2.3 Job + poll endpoints; same result shape inside the job
- [ ] U2.4 Frontend: progress + resume while tracing (M3 owner review)

### U3 — Advisory service
- [ ] U3.1 Advisory image (BGE-M3 weights at build), volume for index/cache
- [ ] U3.2 `advisory-build` one-off job from private storage
- [ ] U3.3 Behind `/advisory`, JWT + rate limit, health
- [ ] U3.4 Frontend points to `/advisory` (M4 owner review)

### U4 — Security
- [ ] U4.1 JWT verification on API + advisory; allowlist
- [ ] U4.2 RLS policies reviewed/added in migrations
- [ ] U4.3 Secrets only in host/CI; `.env.example` complete

### U5 — Central data (with owners)
- [ ] U5.1 `disease_checks` (M1)
- [ ] U5.2 `vine_measurements` + offline queue (M3)
- [ ] U5.3 Apply hotspots migration (M2); optional `advisory_queries` (M4)

### U6 — Hosting & CI/CD
- [ ] U6.1 Provision host, DNS, HTTPS
- [ ] U6.2 GHCR images for all services; deploy job; migrations job
- [ ] U6.3 Post-deploy smoke tests

### U7 — Hardening
- [ ] U7.1 Load check (one round of inspections + 5 traces + 20 questions)
- [ ] U7.2 Monitoring, backups, cost alerts
- [ ] U7.3 Real-device PWA test (install, offline round, sync, update prompt)
- [ ] U7.4 Runbook in `docs/` (deploy, rollback, rebuild index, rotate keys)

---

## 6. Risks
| Risk | Mitigation |
|---|---|
| ML memory/CPU on one VM | separate containers with memory limits; worker concurrency 1; size VM from U7.1 numbers |
| SAM2 too slow on CPU for field use | job + poll UX; try tiny model first; GPU only if needed (H8) |
| LLM cost / key leak | key server-side only; per-user rate limit; spend alert |
| Knowledge-base licensing | private bucket; confirm usage rights with the M4 owner |
| Changing teammates' modules | L0; env-default pattern; owner review per milestone |
| Supabase anon key + no RLS | U4 before public launch |
| Vendor lock (Render vs VM) | compose file works on any Docker host |

## 7. Open questions for the team
1. Which host/budget is acceptable (H1, H7)?
2. Who owns the OpenRouter account and the knowledge-base PDF?
3. Should vine measurements and disease checks be shared across devices (U5)? (Recommended: yes.)
4. Is CPU-only SAM2 tracing time acceptable in the field (H8)?
