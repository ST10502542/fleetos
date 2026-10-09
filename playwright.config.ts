import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  use: { baseURL: "http://localhost:3100" },
  webServer: {
    command: "npm run setup && npm run dev -- --port 3100",
    url: "http://localhost:3100/",
    timeout: 180000,
    reuseExistingServer: false,
    env: { DATABASE_URL: "./data/e2e.db" },
  },
});
