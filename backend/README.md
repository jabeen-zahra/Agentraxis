# Agentraxis Backend

Node.js + TypeScript + Express + Prisma + SQLite API implementing the scenario engine, the
deny-by-default/fail-closed policy engine, run execution with live SSE playback, the audit log,
and authentication for the Agentraxis frontend.

SQLite is used via `DATABASE_URL="file:./dev.db"` for local development. Because Prisma abstracts
the datasource, moving to Postgres for a later deploy is a one-line change: set `DATABASE_URL` to
a Postgres connection string, change the `provider` in `prisma/schema.prisma` from `sqlite` to
`postgresql`, and re-run `npx prisma migrate deploy`.

## Setup

```bash
cd backend
npm install
cp .env.example .env        # already present for local dev; edit JWT_SECRET before any real deploy
npx prisma migrate dev --name init
npm run seed
npm run dev                  # http://localhost:4000
```

## Endpoints

All routes are mounted under `/api`. Routes marked **auth** require the `agentraxis_session`
httpOnly cookie set by `/api/auth/login` or `/api/auth/signup`.

- `GET /health` — liveness check.
- `POST /api/auth/signup` `{ email, password, name }` → creates a user, sets session cookie.
- `POST /api/auth/login` `{ email, password }` → sets session cookie.
- `GET /api/auth/me` **auth** → current user.
- `POST /api/auth/logout` → clears session cookie.
- `GET /api/scenarios` — public, the 3 seeded scenarios.
- `GET /api/scenarios/:id` — public, one scenario.
- `POST /api/runs` **auth** `{ scenarioId, mode }` → starts a run; scenario executes server-side in
  the background (small delays between steps); returns immediately with `status: "running"`.
- `GET /api/runs` **auth** — list the caller's runs. Query filters: `scenarioId`, `mode`, `status`.
- `GET /api/runs/:id` **auth** — one run.
- `GET /api/runs/:id/steps` **auth** — persisted steps for a run, ordered.
- `GET /api/runs/:id/stream` **auth** — Server-Sent Events. Replays any already-persisted steps
  immediately, then streams new `step` events live as the run executes, followed by one `done`
  event when the run finishes (or immediately if the run had already completed).
- `GET /api/audit-events` **auth** — query filters: `scenarioId`, `mode`, `decision`, `search`.
- `GET /api/policies` **auth** — the seeded `PolicyRule` allow/deny rules the policy engine
  actually evaluates, grouped by scenario.
- `GET /api/dashboard/summary` **auth** — aggregate metrics for the caller's runs.
- `POST /api/admin/reset` **auth** — deletes the caller's runs/steps/audit events (scenarios and
  policy rules are never touched by this; re-run `npm run seed` to reset those too).

## Architecture notes

- `src/modules/policy-engine/index.ts` — `authorize()` is the single deny-by-default, fail-closed
  decision point. In `vulnerable` mode it performs no check (that's the product's point: the
  agent's own judgment is trusted and that's what fails). In `protected` mode it looks up matching
  `PolicyRule` rows; no match or any internal error → deny.
- `src/modules/runs/scenario-scripts.ts` — the 3 scenarios' scripted steps, ported from the
  frontend's original `SCENARIO_PACKETS` so this backend is the single source of truth.
- `src/modules/runs/run-events.ts` + `service.ts` — an in-process `EventEmitter` broadcasts each
  persisted step as it happens; the `/stream` SSE route subscribes to it. No external pub/sub
  needed at this scale.
