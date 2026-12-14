# FleetOS

FleetOS is a live logistics control centre for a South African container haulier running the Durban port to Gauteng corridor. A dispatcher creates deliveries, assigns a driver and a truck, and watches the trucks move on a map. The app raises delays and exceptions such as breakdowns, traffic and customs holds, produces a PDF job sheet for each delivery, and shows an outbox of the email and WhatsApp-style messages the system would send.

Portfolio project. The haulier and all data are fictional.

![FleetOS control centre](docs/screenshots/home.png)

## Live demo

https://ldi-fleetos.onrender.com

The demo runs on a free Render instance, so the first load can take up to a minute while the instance wakes. The demo data resets each time it wakes.

There is no login. The demo is shared, so other visitors may change the same data you are looking at.

## Stack

- Next.js 16 (App Router), React 19, TypeScript 5
- Tailwind CSS 4 and shadcn/ui components (built on Base UI), dark theme
- SQLite through better-sqlite3 and Drizzle ORM, with Drizzle migrations
- MapLibre GL with `@vis.gl/react-maplibre`, using the OpenFreeMap dark style (no API key)
- pdfkit for job sheets, generated on request and not stored
- Zod for input validation
- Vitest for unit tests, Playwright for end-to-end tests

## Run it locally

You need Node.js and npm. `package.json` types target Node 24, and the scripts use `node --env-file-if-exists`, which needs Node 22.9 or newer. The repo's `allowScripts` block in `package.json` approves the native build packages for npm 11.

```bash
npm install
npm run setup     # applies migrations and seeds the demo data into ./data/fleetos.db
npm run dev       # http://localhost:3000
```

Other commands:

| Command | What it does |
|---|---|
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run typecheck` | `next typegen`, then `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run db:generate` | Generate a Drizzle migration after a schema change |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Reset the database to the seeded demo data |

Configuration is one optional variable, read from the environment or from `.env.local`:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Path to the SQLite file. Default `./data/fleetos.db` |

The map loads its tiles from `tiles.openfreemap.org` in the browser, so the map needs internet access. The rest of the app does not.

## How it works

- **Lifecycle.** A delivery moves through five statuses in one direction: scheduled, assigned, in transit, arrived, delivered. Creating a delivery with a driver and a truck starts it as assigned. Without them it starts as scheduled and can be assigned later. Assigned deliveries dispatch when their departure time passes, or when the dispatcher dispatches them. Arrived deliveries can be marked delivered by hand or complete on their own after an unload dwell.
- **No double booking.** Partial unique indexes on the delivery table allow only one active delivery per driver and per vehicle. A second one hits the constraint and the app returns a validation message. A second partial unique index allows only one open exception per delivery.
- **Simulation.** There is no background worker. Each read of the dashboard, deliveries list, outbox or a delivery runs a tick up to the current request time, inside one immediate-mode SQLite transaction. The tick catches up trips event by event, so an idle server still shows correct positions. Trips are compressed to roughly 7 to 10 minutes of driving. A keep-alive step tops the fleet up so at least five trucks are moving, which can create new generated deliveries. Time is passed in as a parameter, not read inside the logic.
- **Exceptions.** Each minute of a trip, a seeded random check can raise a breakdown, a traffic incident or a customs hold. A collection can also fail. Breakdowns, customs holds and failed collections stop the truck until the dispatcher resolves them. Traffic slows it down and clears on arrival. At most two stopping exceptions are open at once.
- **Outbox.** Each lifecycle step and exception writes email and WhatsApp-style rows for the customer and the driver to an `outbox_message` table, plus a timeline event. The outbox page lists the newest 200 and filters by channel, recipient and delivery reference. Each message has a dedupe key, so a repeated tick does not write it twice.
- **Map and locations.** Nine seeded locations (a port, depots and sites, including Durban Container Terminal) sit along an approximate N3 corridor. A route is built through the truck's depot, the pickup and the destination, and the truck position is interpolated along it. Positions are stored per delivery.
- **Idempotent create.** The new-delivery form sends a UUID create token. The token is unique in the database, so a double submit returns the existing delivery instead of creating a second one. Timeline events use the same dedupe approach.
- **Seed data.** `src/server/seed/` builds a deterministic demo for a given time: 8 customers, 14 drivers, 14 trucks (one in maintenance), and a mix of delivered, scheduled, assigned and moving deliveries, including one with an open breakdown. Seeding wipes everything first.
- **Code layout.** Business logic is in `src/server/services`, with rules in `src/server/domain`. Server actions and the two API route groups (`/api/deliveries`, `/api/live`) stay thin. The frontend reads DTOs from `src/server/dto.ts` and polls for live updates.

## Tests

```bash
npm test               # unit tests (Vitest, in-memory SQLite)
npx playwright install chromium   # once, for the end-to-end tests
npm run test:e2e       # Playwright
```

The end-to-end run builds the app, sets up its own database at `./data/e2e.db`, and starts a production server on port 3100 (override with `E2E_PORT`). It runs with one worker and no retries. Unit tests are in `tests/unit` and end-to-end specs are in `tests/e2e`.

## Limitations

- **No authentication.** There are no accounts, roles or tenants. Anyone who can reach the app can change data. Do not expose it to a network you do not trust.
- **Single process, SQLite.** State lives in one SQLite file and the simulation runs inside the web process. Run one instance. It is not built for horizontal scaling.
- **Simulated movement.** Trucks are not real. Positions come from a compressed, seeded simulation along an approximate route, not from GPS or a routing service. The route is a rough line, not real roads.
- **Messages are not sent.** The email and WhatsApp messages are rows in the outbox table. The server code has no email, SMS or WhatsApp integration and makes no outbound network calls for notifications. The timeline wording ("Email sent to ...") describes the simulated message.
- **Fictional data.** Customers, drivers, registrations, container numbers and contact details are made up. Email addresses use `example.com` and phone numbers are placeholders.
- **Map needs internet.** The base map tiles come from OpenFreeMap, with no fallback beyond a "tiles unavailable" notice.
- **Free-tier demo.** The hosted demo sleeps when idle and resets its data when it wakes.

## License

All rights reserved, view only. See [LICENSE](LICENSE).
