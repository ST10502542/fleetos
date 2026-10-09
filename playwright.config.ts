import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.E2E_PORT ?? "3100";

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1, // specs share one e2e DB and the global KPI counts; staged data (tests/e2e/stage.ts) is removed per test
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  use: { baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npm run setup && npm run dev -- --port ${PORT}`,
    url: `http://localhost:${PORT}/`,
    timeout: 180000,
    reuseExistingServer: false,
    env: { DATABASE_URL: "./data/e2e.db" },
  },
});
