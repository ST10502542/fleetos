import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.E2E_PORT ?? "3100";

export default defineConfig({
  testDir: "tests/e2e",
  retries: 0,
  expect: { timeout: 10_000 }, // poll-driven assertions wait on a 2.5 s poll
  workers: 1, // specs share one e2e DB and the global KPI counts; staged data (tests/e2e/stage.ts) is removed per test
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  use: { baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npm run build && npm run setup && npx next start --port ${PORT}`,
    url: `http://localhost:${PORT}/`,
    timeout: 420000, // build + setup + start
    reuseExistingServer: false,
    env: { DATABASE_URL: "./data/e2e.db" },
  },
});
