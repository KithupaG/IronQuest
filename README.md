# Iron Quest — Strength & Caloric Deficit Tracker

A full-stack personal progression dashboard for tracking strength training PRs and a caloric deficit cut. Built with React + TypeScript + Tailwind CSS on the front end, Express on the back end, and PostgreSQL for persistence.

## Features

### Accounts & Read-only Sharing
- Sign up or log in with a username and password (sessions stored in Postgres, passwords hashed with scrypt).
- The homepage lists all registered users with strength and deficit summaries; anyone can view a user's stats read-only.
- Only the logged-in account owner can modify their own lifts and caloric deficit plan.
- The seeded default account is `Kithupa` / `Kithupa` with the existing 12 lifts and caloric deficit plan assigned to it.

### Lifts (Strength Goals)
- Track baseline, current, and target weight/reps for each lift, including bodyweight exercises (`BW +Xkg`).
- Progress is calculated with an Epley-style effective load score so both weight and rep increases move the bar.
- Quick `+/-` steppers for weight and reps, plus full edit/add/delete modals.
- PR history sparklines, XP/rank badges, category filters (Push / Pull / Legs), search, and celebration bursts on milestones.

### Caloric Deficit
- Configure a goal time period (start and end dates) and a daily calorie cap; the app computes and displays each individual day in the window.
- Mark each day as **Hit** (stayed at or under your daily cap) or **Missed**.
- Hit days advance the progress slider by `1 / total days`; missed days are recorded without changing the slider, so progress never drops when you miss a day.
- Summary stats for total days, days hit, days missed, and days remaining to reach 100%.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, lucide-react |
| Backend | Node.js, Express, `pg`, `dotenv`, `cors` |
| Database | PostgreSQL 16 |
| Dev tooling | `concurrently`, `tsc --noEmit` |

## Project Structure

```text
.
├── src/
│   ├── App.tsx             # App shell, auth state, header, homepage navigation
│   ├── UsersHome.tsx       # Homepage list of registered users
│   ├── AuthModal.tsx       # Login / signup form
│   ├── StatsDashboard.tsx  # Strength dashboard (editable for owner, read-only for others)
│   ├── CalorieTracker.tsx  # Caloric deficit view (period setup, day grid, progress slider)
│   ├── api.ts              # Typed fetch client for /api
│   ├── types.ts            # Goal, HistoryEntry, CaloriePlan, User types
│   └── main.tsx / index.css
├── server/
│   ├── index.js            # Express app, REST routes, static dist serving
│   ├── db.js               # PostgreSQL pool (reads DATABASE_URL)
│   ├── auth.js             # Password hashing, sessions, default user, auth middleware
│   ├── init.js             # Migrations, seeding, goal normalization & queries
│   ├── calories.js         # Calorie plan validation, queries & upserts
│   ├── migrate.js / seed.js
│   └── seed-data.js        # 12 baseline lifts
├── db/schema.sql           # users, sessions, goals, goal_history, calorie_plans, calorie_days
├── docker-compose.yml      # Postgres + app services
├── .dockerfile             # App image build (multi-stage)
├── .dockerignore           # Docker build context exclusions
├── .github/workflows/ci.yaml # CI: typecheck, build, GHCR image push
├── .env.example            # Configuration template (no secrets)
└── index.html
```

## Getting Started

### Prerequisites
- Node.js 20+ and npm
- Docker (for the local Postgres container), or an existing PostgreSQL instance

### 1. Configure environment

```bash
cp .env.example .env
```

Edit `.env` with your own database credentials:

```dotenv
DATABASE_URL=postgres://YOUR_USER:YOUR_PASSWORD@localhost:5432/YOUR_DATABASE
POSTGRES_USER=YOUR_USER
POSTGRES_PASSWORD=YOUR_PASSWORD
POSTGRES_DB=YOUR_DATABASE
PORT=4000
```

`.env` is gitignored — never commit it. `.env.example` contains placeholders only.

### 2. Start PostgreSQL

```bash
docker compose up -d db
```

The API also calls `migrate()` on startup (applies `db/schema.sql` idempotently) and seeds the 12 baseline lifts if the `goals` table is empty.

### 2b. Run with Docker Compose (app + db)

```bash
docker compose up -d --build
```

This builds the app image and starts both services. Compose waits for a healthy Postgres before starting the app. Set `DATABASE_URL` to use the Compose DB host `db` (not `localhost`), e.g. `postgres://YOUR_USER:YOUR_PASSWORD@db:5432/YOUR_DATABASE`. The app is exposed on `${PORT:-4000}` and serves the built SPA + `/api` together.

### 3. Install dependencies and run

```bash
npm install
npm run dev
```

- Web UI: http://localhost:5173
- API: http://localhost:4000 (Vite proxies `/api` to it)

For a production-style single-server run:

```bash
npm run build
npm start
```

Then open http://localhost:4000 (Express serves `dist/` and `/api` together).

## Configuration

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Postgres connection string used by `server/db.js` |
| `POSTGRES_USER` | Docker | Username for the local Postgres container |
| `POSTGRES_PASSWORD` | Docker | Password for the local Postgres container |
| `POSTGRES_DB` | Docker | Database name for the local Postgres container |
| `PORT` | No | API listen port (default `4000`) |
| `VITE_API_URL` | No | Override the frontend API base URL (default `/api`) |
| `API_PROXY_TARGET` | No | Override the Vite dev proxy target (default `http://localhost:4000`) |

## API Reference

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Verify API + database connectivity |
| `POST` | `/api/auth/signup` | Create an account (returns `token` and `user`) |
| `POST` | `/api/auth/login` | Log in (returns `token` and `user`) |
| `POST` | `/api/auth/logout` | Invalidate the current session token |
| `GET` | `/api/auth/me` | Get the authenticated user |
| `GET` | `/api/users` | List registered users with stats summaries (public) |
| `GET` | `/api/users/:username/stats` | View a user's goals and deficit plan (public, read-only) |
| `GET` | `/api/goals` | List the logged-in user's goals with PR history |
| `GET` | `/api/goals/:id` | Fetch one of the logged-in user's goals |
| `POST` | `/api/goals` | Create/upsert a goal for the logged-in user |
| `PUT` | `/api/goals/:id` | Update one of the logged-in user's goals |
| `DELETE` | `/api/goals/:id` | Delete one of the logged-in user's goals and its history |
| `POST` | `/api/reset` | Restore the logged-in user's 12 baseline lifts |
| `GET` | `/api/calorie-plan` | Fetch the logged-in user's deficit plan |
| `PUT` | `/api/calorie-plan` | Save the logged-in user's period, cap, and day statuses |
| `DELETE` | `/api/calorie-plan` | Delete the logged-in user's deficit plan |

Authenticated requests send `Authorization: Bearer <token>`.

## npm Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Run API and Vite dev server concurrently |
| `npm run dev:server` | API server with `--watch` |
| `npm run dev:web` | Vite dev server |
| `npm run build` | Type-check via Vite build and produce `dist/` |
| `npm start` | Serve built SPA + API on `PORT` |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run db:migrate` | Apply `db/schema.sql` |
| `npm run db:seed` | Seed baseline lifts if none exist |

## CI/CD & Deployment

- `.github/workflows/ci.yaml` runs on pushes to `main`: `npm ci`, `npm run typecheck`, `npm run build`, then builds and pushes a container image to GHCR.
- On the homelab host, a small Python watcher polls `main` (or GHCR tags) and runs `docker compose pull && docker compose up -d` when a new image is available; no Kubernetes/GitOps controller is needed for this single Compose stack.
- Point Compose's `app.image` at the GHCR image so `docker compose pull` fetches CI-built images.

## Notes

- `strength_goals_progression_tracker.tsx` at the project root is a legacy standalone single-file export; the running app is `src/App.tsx`.
- The "Reset All Strength Progress" action only resets the 12 lifts and their PR history; it does not affect the caloric deficit plan.
