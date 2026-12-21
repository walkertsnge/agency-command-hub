import { defineConfig, devices } from "@playwright/test";

// Load local env for test helpers (Node 24 built-in; files are optional and git-ignored).
for (const file of [".env.local", ".dev.vars"]) {
  try {
    process.loadEnvFile(file);
  } catch {}
}

const PORT = Number(process.env.E2E_PORT ?? 3000);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  globalSetup: "./tests/e2e/global-setup.ts",
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    // First, on the still-empty database: every page with no data (M6).
    { name: "empty", testMatch: /m6-empty-states\.spec\.ts/, use: { ...devices["Desktop Chrome"] } },
    { name: "desktop", testIgnore: /m6-empty-states/, dependencies: ["empty"], use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", testIgnore: /m6-empty-states/, dependencies: ["empty"], use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
  ],
  // Reuses a server you already started (`npm run dev` or `npm run preview`); otherwise starts `next dev`.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npm run dev", url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
