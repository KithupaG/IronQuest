# IronQuest — Containerization & Deployment Brief

## 1. Stack & Runtime
- **Runtime:** Node.js (ESM, `"type": "module"`; top-level `await` in `server/*.js`). No `engines` field in `package.json`, but README specifies **Node 20+** (Node 20 LTS or 22 recommended). Uses built-in `node:crypto` (`scryptSync`), `node:fs`, `node:path`, `node:url`.
- **Languages/frameworks:** TypeScript + React 18 + Vite 5 + Tailwind CSS 3 (`src/`); JavaScript + Express 4 + `pg` 8 + `dotenv` 16 + `cors` 2 (`server/`).
- **Package manager/lockfile:** npm, `package-lock.json` (lockfileVersion 3) → use `npm ci`.
- **System/OS dependencies:** None native. Pure JS/TS; no build tools, ffmpeg, Chromium, or native addons required. External **PostgreSQL 16** server required (Compose pins `postgres:16-alpine`).

## 2. Architecture & Components
Single production process + one external database; no Redis, worker, queue, or cron.

| Component | Source | Role & communication |
| --- | --- | --- |
| Web/API server (single Node process) | `server/index.js`, `server/auth.js`, `server/init.js`, `server/calories.js`, `server/db.js` | Express serves REST API under `/api` **and** static built SPA from `dist/` (with SPA fallback for non-`/api` paths). Talks to Postgres via `pg` Pool (`max: 10`). |
| Frontend SPA (built into `dist/`) | `src/` | Browser calls relative `/api/*` using `fetch` with `Authorization: Bearer <token>`; token stored in `localStorage`. |
| PostgreSQL | `db/schema.sql`, `docker-compose.yml` | Stores `users`, `sessions`, `goals`, `goal_history`, `calorie_plans`, `calorie_days`. Auth sessions live in DB (no file sessions). |

Dev-only extra process: Vite dev server (`:5173`) proxies `/api` → `http://localhost:4000`.

## 3. Build & Run Commands (Production)
```bash
npm ci                 # clean install from lockfile
npm run typecheck      # tsc --noEmit (not part of `build`; useful in CI)
npm run build          # vite build -> dist/
npm start              # node server/index.js (entrypoint)
```
- `npm start` auto-runs `waitForDb()`, `migrate()`, and `ensureDefaultUser()` before `app.listen`.
- **Build-time variable:** `VITE_API_URL` (inlined by Vite via `import.meta.env`; leave unset so frontend uses same-origin `/api`). `API_PROXY_TARGET` is dev-only.
- **Runtime variables:** `DATABASE_URL`, `PORT`; `POSTGRES_USER`/`POSTGRES_PASSWORD`/`POSTGRES_DB` are consumed by `docker-compose.yml` interpolation for the DB container.
- Container layout assumption: `server/`, `db/`, `dist/` must sit together under the same WORKDIR (`__dirname/../db/schema.sql`, `__dirname/../dist`).

## 4. Networking & Ports
| Service | Port | Bind |
| --- | --- | --- |
| Express (API + static SPA) | `PORT`, default `4000` | `app.listen(PORT)` with no host → **`0.0.0.0`** (all interfaces) |
| Vite dev only | `5173` | localhost, proxies `/api` to `API_PROXY_TARGET \|\| http://localhost:4000` |
| Postgres (Compose `db`) | `5432` internal only | Not published to host; reachable on the Compose network as `db` |

- `docker-compose.yml` publishes the app as `${PORT:-4000}:4000` (host → container). No DB port is published to the host.
- Frontend uses relative `/api` → no hardcoded backend URL; reverse proxy on homelab IP/domain works cleanly.
- `app.use(cors())` allows all origins. No OAuth/callback/redirect URLs.
- Vite default `base: '/'` assumes app is mounted at domain root (subpath hosting would need `base` set).
- Startup log says `http://localhost:${PORT}` (cosmetic only).

## 5. Environment Variables (Names Only)
| Variable | Component | Required | Default | Secret |
| --- | --- | --- | --- | --- |
| `DATABASE_URL` | `server/db.js` (`dotenv/config`) | Yes (throws if missing) | — | Yes (embeds DB password) |
| `PORT` | `server/index.js` / Compose app | No | `4000` | No |
| `VITE_API_URL` | `src/api.ts` (build-time) | No | `/api` | No |
| `API_PROXY_TARGET` | `vite.config.ts` (dev only) | No | `http://localhost:4000` | No |
| `POSTGRES_USER` | `docker-compose.yml` (`db` service) | Yes (`:?` interpolation) | — | No |
| `POSTGRES_PASSWORD` | `docker-compose.yml` (`db` service) | Yes (`:?` interpolation) | — | **Yes** |
| `POSTGRES_DB` | `docker-compose.yml` (`db` service) | Yes (`:?` interpolation) | — | No |

`.env` contains `DATABASE_URL`, `PORT`, `POSTGRES_DB`, `POSTGRES_PASSWORD`, `POSTGRES_USER` (gitignored). In Compose, `DATABASE_URL` must point at host `db` (e.g. `postgres://USER:PASSWORD@db:5432/DB`), not `localhost`.

## 6. Persistent Data & Storage
- **No files written to disk by the app:** no uploads, no SQLite, no file sessions, no log files (logs go to stdout/stderr). `dist/` is reproducible build output; `db/schema.sql` is read at migration time.
- **All state is in PostgreSQL:** named volume `ironquest_pgdata` → `/var/lib/postgresql/data` (defined in `docker-compose.yml`). Auth sessions are DB rows, so DB persistence preserves logins.
- **External service:** PostgreSQL 16 (`postgres:16-alpine` in Compose; README states PG 16; `pg` 8 client). Startup polls `SELECT 1` up to 20×1s. Inside Compose, `DATABASE_URL` host must be `db`, **not** `localhost`.

## 7. Startup, Migrations & Health Checks
- Automatic on every start: `waitForDb()` → `migrate()` (idempotent `db/schema.sql`) → `ensureDefaultUser()` (creates the seeded default user documented in README, backfills unowned rows, seeds 12 baseline lifts if the user has none). Standalone scripts: `npm run db:migrate` (`server/migrate.js`), `npm run db:seed` (`server/seed.js`).
- **Health check:** `GET /api/health` → `SELECT 1` → `200 {"ok":true}`. Compose `app` healthcheck uses `wget -qO- http://localhost:${PORT:-4000}/api/health` (wget is available in `node:*-alpine`). Compose `db` healthcheck uses `pg_isready`.
- **Graceful shutdown:** None — no `SIGTERM`/`SIGINT` handlers, no `server.close()` or `pool.end()`. Node exits on Docker's `SIGTERM` (in-flight requests may be dropped); consider adding a signal handler. `start()` calls `process.exit(1)` on startup failure.

## 8. Existing Docker Files & Gotchas
- `docker-compose.yml`: defines `db` (`postgres:16-alpine`, `ironquest_pgdata`, `pg_isready` healthcheck, no host port mapping) and `app` (`build: .`, `image: ironquest:local`, depends on healthy `db`, publishes `${PORT:-4000}:4000`, healthcheck on `/api/health`). Good for local builds; for homelab pull-based deploys, switch `app` to the GHCR image (and remove/override `build`) so `docker compose pull && docker compose up -d` works.
- `.dockerfile`: present at repo root (not named `Dockerfile`). Compose and the GitHub Actions Docker build default to `Dockerfile` — either rename `.dockerfile` to `Dockerfile` or set `build.dockerfile` / workflow `file:` to `.dockerfile`.
- `.dockerignore`: present (`node_modules/`, `.git`, `.env`, `dist/`) — prevents secrets and bulky dirs from entering build context.
- **Dockerfile issues to fix before building:**
  - Builder stage copies only `package.json`/`package-lock.json` and runs `npm ci`, but never copies source (`src/`, `index.html`, `vite.config.ts`, `tsconfig*.json`, `tailwind.config.js`, `postcss.config.js`) and never runs `npm run build`; `COPY --from=builder /app/dist ./dist` will fail because `dist/` is never produced.
  - Stage 2 uses `COPY package.json package-lock.json` with no destination (`./` missing) — invalid Dockerfile syntax.
  - Stage 2 installs prod deps but the intended flow is: builder installs all deps + copies source + `npm run build`; runner installs prod deps only (`npm ci --omit=dev`) + copies `dist/`, `server/`, `db/`.
  - Builder uses `node:20-alpine`, runner uses `node:22-alpine` (inconsistent; pick one, e.g. Node 20 LTS to match README, or Node 22 to match CI).
- `npm start` is a proper production entrypoint (not a dev server), and static serving is conditional on `dist/` existing — if the build is skipped, the container starts API-only with a blank page.
- `server/db.js` loads `.env` from the working directory; supply env vars directly in Compose rather than baking `.env` into the image (`.dockerignore` already excludes `.env`).
- Default seeded account credentials are documented in README — rotate/remove them before exposing the app beyond a trusted LAN.

## 9. CI/CD & Homelab Deployment (Planned)
- **CI:** `.github/workflows/ci.yaml` runs on pushes to `main` (checkout, Node 22 setup, `npm ci`, `npm run typecheck`, `npm run build`), logs into GHCR with `GITHUB_TOKEN`, then builds/pushes the Docker image.
- **Registry/image:** target is GHCR (`ghcr.io/<owner>/ironquest` or equivalent). Ensure the workflow image tags and the Compose `image:` reference match exactly (lowercase), and set `packages: write` permission (already present).
- **Homelab deploy (no Kubernetes/GitOps):** run a small Python watcher script on the homelab host that polls `main` for new commits (or watches GHCR tags). On change, it runs `docker compose pull` then `docker compose up -d` (optionally `docker image prune`) in the app directory.
- **Why not GitOps:** GitOps controllers (Argo CD/Flux) are Kubernetes-oriented; this app is a single Compose stack, so a pull-based watcher is simpler and sufficient.
