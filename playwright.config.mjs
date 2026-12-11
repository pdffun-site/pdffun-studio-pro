import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  timeout: 45_000,
  fullyParallel: true,
  workers: 3,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:3417",
    launchOptions: { executablePath: process.env.PDFFUN_CHROMIUM || undefined },
  },
  webServer: {
    command: "node scripts/serve-test.mjs",
    url: "http://127.0.0.1:3417",
  },
});
