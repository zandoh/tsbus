import { defineConfig, devices } from "@playwright/test";

// E2E for the browser extension. The panel UI runs in both engines with
// a stubbed chrome API; the full extension (content script + background
// router) is smoke-tested in Chromium, the only engine Playwright can
// load MV3 extensions into.
export default defineConfig({
  testDir: "extension/e2e",
  timeout: 30_000,
  reporter: process.env.CI ? "github" : "list",
  projects: [
    {
      name: "panel-chromium",
      testMatch: "**/panel.e2e.mjs",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "panel-firefox",
      testMatch: "**/panel.e2e.mjs",
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "extension-chromium",
      testMatch: "**/extension.e2e.mjs",
    },
  ],
});
