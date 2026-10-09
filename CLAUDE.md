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

## Deeper docs
- docs/architecture.md
