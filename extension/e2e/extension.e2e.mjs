// Real-extension smoke test (Chromium only): loads the built extension,
// opens a page instrumented with @zandoh/tsbus/devtools, and asserts
// the content script relayed the page's events into the background
// router.

import { expect, test } from "@playwright/test";
import { chromium } from "playwright";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { serveRepo } from "./serve.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const extensionDir = join(repoRoot, "dist-extension", "chromium");

test("content script relays instrumented page events to the background router", async () => {
  const server = await serveRepo(repoRoot);
  const context = await chromium.launchPersistentContext(
    mkdtempSync(join(tmpdir(), "tsbus-e2e-")),
    {
      channel: "chromium",
      args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
    },
  );

  try {
    let [worker] = context.serviceWorkers();
    worker ??= await context.waitForEvent("serviceworker");

    const page = await context.newPage();
    await page.goto(`${server.url}/extension/e2e/fixtures/instrumented.html`);
    await page.waitForFunction(() => window.__fixtureDone === true);

    await expect
      .poll(async () => worker.evaluate(() => globalThis.__tsbusStats), { timeout: 10_000 })
      .toMatchObject({ contentConnections: 1 });
    const stats = await worker.evaluate(() => globalThis.__tsbusStats);
    // The fixture produces at least: hello, 2 subscribes, 3 events, 1 error.
    expect(stats.messagesFromPages).toBeGreaterThanOrEqual(7);
  } finally {
    await context.close();
    await server.close();
  }
});
