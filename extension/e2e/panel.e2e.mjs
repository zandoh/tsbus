// Panel UI tests — run in Chromium and Firefox with a stubbed chrome
// API, feeding protocol messages and asserting the rendered board.

import { expect, test } from "@playwright/test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { serveRepo } from "./serve.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

let server;
test.beforeAll(async () => {
  server = await serveRepo(repoRoot);
});
test.afterAll(async () => {
  await server.close();
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.__sentToPage = [];
    window.__panelListeners = [];
    window.chrome = {
      runtime: {
        connect: () => ({
          postMessage: (m) => window.__sentToPage.push(m),
          onMessage: { addListener: (cb) => window.__panelListeners.push(cb) },
          onDisconnect: { addListener: () => {} },
        }),
      },
      devtools: { inspectedWindow: { tabId: 1 } },
    };
    window.__feed = (msg) => {
      for (const cb of window.__panelListeners) cb(msg);
    };
  });
  await page.goto(`${server.url}/extension/panel.html`);
});

const HELLO = { kind: "hello", busId: "bus-1-x", name: "e2e-app", time: 1750000000000 };
const CAPS = { kind: "capabilities", busId: "bus-1-x", dispatch: true };

test("connects, requests sync, and shows the empty state", async ({ page }) => {
  const sent = await page.evaluate(() => window.__sentToPage);
  expect(sent).toEqual([{ kind: "panel-init", tabId: 1 }, { kind: "sync" }]);
  await expect(page.locator("#empty")).toBeVisible();
});

test("renders events with OK, NO LISTENERS, and ERROR statuses", async ({ page }) => {
  await page.evaluate(
    ([hello]) => {
      window.__feed(hello);
      window.__feed({
        kind: "event",
        busId: "bus-1-x",
        seq: 1,
        time: 1750000000100,
        event: "user:login",
        payload: { id: "1" },
        durationMs: 1.5,
        handlerCount: 2,
        depth: 0,
      });
      window.__feed({
        kind: "event",
        busId: "bus-1-x",
        seq: 2,
        time: 1750000000200,
        event: "ghost:event",
        payload: {},
        durationMs: 0,
        handlerCount: 0,
        depth: 0,
      });
      window.__feed({
        kind: "error",
        busId: "bus-1-x",
        time: 1750000000300,
        event: "boom",
        error: { name: "Error", message: "kaboom" },
      });
    },
    [HELLO],
  );

  const rows = page.locator("#log-body tr");
  await expect(rows).toHaveCount(3);
  await expect(page.locator(".tag-ok")).toHaveCount(1);
  await expect(page.locator(".tag-none")).toHaveText("NO LISTENERS");
  await expect(page.locator("tr.error-row")).toContainText("kaboom");
  await expect(page.locator("#empty")).toBeHidden();
});

test("renders bus and listener snapshots in the sidebar", async ({ page }) => {
  await page.evaluate(
    ([hello, caps]) => {
      window.__feed(hello);
      window.__feed(caps);
      window.__feed({
        kind: "listeners",
        busId: "bus-1-x",
        listeners: [
          {
            pattern: "user:*",
            priority: 5,
            once: false,
            addedAt: 0,
            executionCount: 3,
            avgDuration: 1.25,
          },
          {
            pattern: "app:init",
            priority: 0,
            once: true,
            addedAt: 0,
            executionCount: 0,
            avgDuration: 0,
          },
        ],
      });
    },
    [HELLO, CAPS],
  );

  await expect(page.locator("#buses li")).toContainText("e2e-app");
  const listenerRows = page.locator("#listeners-body tr");
  await expect(listenerRows).toHaveCount(2);
  await expect(listenerRows.first()).toContainText("user:*");
  await expect(page.locator("#bus-filter option")).toHaveCount(2);
});

test("dispatches an event from the form", async ({ page }) => {
  await page.evaluate(
    ([hello, caps]) => {
      window.__feed(hello);
      window.__feed(caps);
    },
    [HELLO, CAPS],
  );

  await page.fill("#dispatch-event", "user:login");
  await page.fill("#dispatch-payload", '{"id":"from-panel"}');
  await page.click("#dispatch-btn");

  const sent = await page.evaluate(() => window.__sentToPage);
  expect(sent).toContainEqual({
    kind: "dispatch",
    busId: "bus-1-x",
    event: "user:login",
    payload: { id: "from-panel" },
  });
  await expect(page.locator("#dispatch-status")).toContainText("dispatched to e2e-app");
});

test("rejects invalid JSON payloads with a clear message", async ({ page }) => {
  await page.evaluate(
    ([hello, caps]) => {
      window.__feed(hello);
      window.__feed(caps);
    },
    [HELLO, CAPS],
  );

  await page.fill("#dispatch-event", "user:login");
  await page.fill("#dispatch-payload", "{nope");
  await page.click("#dispatch-btn");

  await expect(page.locator("#dispatch-status")).toContainText("not valid JSON");
});

test("replays checked events in order", async ({ page }) => {
  await page.evaluate(
    ([hello, caps]) => {
      window.__feed(hello);
      window.__feed(caps);
      for (const [seq, event] of [
        [1, "first:event"],
        [2, "second:event"],
      ]) {
        window.__feed({
          kind: "event",
          busId: "bus-1-x",
          seq,
          time: 1750000000000 + seq,
          event,
          payload: { seq },
          durationMs: 0,
          handlerCount: 1,
          depth: 0,
        });
      }
    },
    [HELLO, CAPS],
  );

  await page.locator("#check-all").check();
  await page.click("#replay");

  await expect(page.locator("#dispatch-status")).toContainText("replayed 2 event(s)");
  const dispatches = await page.evaluate(() =>
    window.__sentToPage.filter((m) => m.kind === "dispatch").map((m) => m.event),
  );
  expect(dispatches).toEqual(["first:event", "second:event"]);
});

test("filters the log by event name text", async ({ page }) => {
  await page.evaluate(
    ([hello]) => {
      window.__feed(hello);
      for (const event of ["user:login", "cart:checkout"]) {
        window.__feed({
          kind: "event",
          busId: "bus-1-x",
          seq: 1,
          time: 1750000000000,
          event,
          payload: {},
          durationMs: 0,
          handlerCount: 1,
          depth: 0,
        });
      }
    },
    [HELLO],
  );

  await expect(page.locator("#log-body tr")).toHaveCount(2);
  await page.fill("#text-filter", "cart");
  await expect(page.locator("#log-body tr")).toHaveCount(1);
  await expect(page.locator("#log-body")).toContainText("cart:checkout");
});
