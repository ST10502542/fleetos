# CLAUDE.md
<!-- Software Factory rulebook. Keep 100-300 lines. Every time an agent makes a surprising mistake, add the rule that would have prevented it. -->

## Product
FleetOS: a live logistics control centre for a single South African container haulier (Durban port to Gauteng corridor). A dispatcher creates deliveries, watches trucks move on a map, handles delays/exceptions, downloads PDF job sheets and sees simulated email/WhatsApp notifications. Portfolio demo, no login, fictional seeded data.

## Stack
- Next.js 16.4 App Router + React 19 + TypeScript 5, Tailwind 4 + shadcn/ui (base-nova, @base-ui/react), dark control-centre theme
- SQLite via better-sqlite3 ^12 (never 13) + drizzle-orm; DB at ./data/fleetos.db
- Map: maplibre-gl + @vis.gl/react-maplibre, OpenFreeMap dark style (no key; keep attribution)
- Simulation: lazy server-side tick (src/server/services/simulation.ts) driven by request time; injectable `now`
- PDF: pdfkit (Node runtime, on demand, never stored). Notifications: simulated outbox table, nothing sent
- Tests: vitest (unit, in-memory SQLite), Playwright (e2e on port 3100, ./data/e2e.db)
- Patterns copied from ../atlas-ai: db/index.ts, env.ts, errors.ts, defineAction/useRunAction, configs

## Commands
dev: npm run dev
build: npm run build
typecheck: npm run typecheck
lint: npm run lint
test: npm test   (e2e: npm run test:e2e)
migrate: npm run db:migrate   (seed: npm run db:seed; both: npm run setup)
first run: npm install && npm run setup && npm run dev

## Architecture rules
- Business logic lives in services. API routes stay thin.
- Backend dirs: src/server/**, src/app/api/**, scripts/**, drizzle/**, tests/unit/**   Frontend dirs: src/app/** (not api), src/components/**, src/hooks/**, src/lib/**   Tests: tests/unit (vitest), tests/e2e (playwright)
- Reuse existing helpers before writing new ones.
- Single-tenant demo (no auth, no tenancy by design; see spec OQ-8).
- Time-dependent code takes `now: number` (UTC ms) as a parameter; only entry points read `clock.now()`.
- Store timestamps in UTC; convert at the edge.

## Do not
- Do not create, read, or commit .env, *.key, *.pem, or secrets.json. Use .env.example with placeholder values.
- Do not add paid services, paid API keys, or anything that needs a credit card. Free, open-source only.
- Do not add a dependency that isn't in the approved spec.
- Do not log secrets, tokens, or raw payment/PII payloads.
- Do not commit directly to main. Do not push or merge: the human does that.
- Do not expose raw errors or stack traces to clients.

## Lessons learned (append-only)
<!-- - YYYY-MM-DD: <rule> (why: <what went wrong>) -->
- 2026-10-09: Every write (server action, simulation tick) runs in `db.transaction(..., { behavior: "immediate" })`. (why: deferred transactions failed with SQLITE_BUSY when dev + e2e processes shared a DB file)
- 2026-10-09: Services that open their own transaction take an optional trailing `target: Db = db` so tests can run them against an in-memory DB. (why: global-db-bound services like getLiveSnapshot couldn't be tested in isolation)
- 2026-10-09: DTOs carry the raw enum (`status`, `type`, `channel`) next to every `...Label`; the frontend never keys logic or icons on label strings. (why: icons keyed on labels broke silently on rewording)
- 2026-10-09: Frontend imports runtime constants only from `src/server/dto.ts` (plus types and action functions); never from `src/server/domain/*`.
- 2026-10-09: Never use `router.refresh()` / `history.replaceState` to update client state; poll or refetch into state, and expose fresh data via a read-only server action. (why: remounts lost form state and caused flaky e2e in atlas-ai)
- 2026-10-09: e2e runs against a production server (`build && setup && next start`, build BEFORE time-relative seed), `workers: 1`, `expect.timeout` 10s, no retries; stage per-test rows in tests/e2e/stage.ts and delete them. (why: `next dev` on-demand compile on Windows made the suite flaky)
- 2026-10-09: Check layouts at 360, 768, 1024 and 1440 before handoff, not only mobile and desktop. (why: 1024 broke the KPI strip and nav twice)
- 2026-10-09: maplibre-gl v6 under Turbopack needs an explicit `workerUrl`; pin `maplibre-gl` exactly since that path is internal. pdfkit stays in `serverExternalPackages`.
- 2026-10-09: Tailwind 4: never combine `outline-none` with `focus-visible:outline-2`; don't use `transition-all` on focusable controls.
- 2026-10-09: Never define a component inside another component's render; hoist it. (why: it remounted uncontrolled inputs on every render)
- 2026-10-09: On Windows, write files with non-ASCII via the Write/Edit tools or explicit UTF-8, never shell heredocs or default-encoding scripts. (why: cp1252 corrupted "·"; heredocs with backticks/apostrophes failed)
- 2026-10-09: Parse PDF streams with `/stream\n([\s\S]*?)\nendstream/` (LF only; tests/pdf-text.ts). (why: `\r?` swallowed a trailing 0x0D deflate byte, so ~1 in 7 e2e runs flaked)
- 2026-10-09: Two `next build`s can't share `.next`: only one agent builds/runs e2e at a time; reviewers serve the existing build instead of rebuilding.

## Deeper docs
- docs/architecture.md
