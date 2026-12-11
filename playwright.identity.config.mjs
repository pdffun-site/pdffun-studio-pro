import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/identity-browser",
  use: {
    ...devices["Desktop Chrome"],
    serviceWorkers: "block",
    ignoreHTTPSErrors: true,
    launchOptions: { executablePath: process.env.PDFFUN_CHROMIUM || undefined },
  },
});
