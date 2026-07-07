// Generates store listing assets: two 1280x800 panel screenshots and a
// 440x280 CWS promo tile. Run: bun extension/store/capture.mjs
// (requires playwright browsers: bunx playwright install chromium)

import { chromium } from "playwright";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { serveRepo } from "../e2e/serve.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..");

const server = await serveRepo(repoRoot);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

await page.addInitScript(() => {
  window.__panelListeners = [];
  window.chrome = {
    runtime: {
      connect: () => ({
        postMessage: () => {},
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

const BUS = "bus-1-demo";
const T0 = Date.parse("2026-07-06T09:41:00");

await page.evaluate(
  ([busId, t0]) => {
    const feed = window.__feed;
    feed({ kind: "hello", busId, name: "app", time: t0 });
    feed({ kind: "capabilities", busId, dispatch: true });
    feed({
      kind: "listeners",
      busId,
      listeners: [
        {
          pattern: "user:*",
          priority: 10,
          once: false,
          addedAt: t0,
          executionCount: 14,
          avgDuration: 0.4,
        },
        {
          pattern: "user:login",
          priority: 0,
          once: false,
          addedAt: t0,
          executionCount: 6,
          avgDuration: 1.2,
        },
        {
          pattern: "order:checkout",
          priority: 5,
          once: false,
          addedAt: t0,
          executionCount: 4,
          avgDuration: 32.5,
        },
        {
          pattern: "order:shipped",
          priority: 0,
          once: false,
          addedAt: t0,
          executionCount: 4,
          avgDuration: 0.8,
        },
        {
          pattern: "app:init",
          priority: 0,
          once: true,
          addedAt: t0,
          executionCount: 1,
          avgDuration: 0.2,
        },
      ],
    });
    const events = [
      { event: "app:init", payload: {}, ms: 0.3, n: 1 },
      { event: "user:login", payload: { id: "42", email: "rosa@transit.dev" }, ms: 1.4, n: 2 },
      { event: "order:checkout", payload: { orderId: "A-1043", total: 62.5 }, ms: 34.1, n: 1 },
      { event: "order:shipped", payload: { orderId: "A-1043" }, ms: 0.9, n: 1, depth: 1 },
      { event: "user:profile:update", payload: { id: "42", theme: "amber" }, ms: 0.6, n: 1 },
      { event: "cart:chekcout", payload: { total: 19.99 }, ms: 0, n: 0 },
      { event: "user:login", payload: { id: "7", email: "marco@transit.dev" }, ms: 1.1, n: 2 },
    ];
    events.forEach((e, i) => {
      feed({
        kind: "event",
        busId,
        seq: i + 1,
        time: t0 + i * 3500,
        event: e.event,
        payload: e.payload,
        durationMs: e.ms,
        handlerCount: e.n,
        depth: e.depth ?? 0,
      });
    });
    feed({
      kind: "error",
      busId,
      time: t0 + 26000,
      event: "payment:capture",
      error: { name: "Error", message: "gateway timeout after 3 retries" },
    });
  },
  [BUS, T0],
);

// Shot 1: the busy board.
await page.screenshot({ path: join(here, "screenshot-board.png") });

// Shot 2: row detail open, dispatch form pre-filled.
await page.locator("#log-body tr").nth(2).click();
await page.screenshot({ path: join(here, "screenshot-detail.png") });

// Promo tile 440x280.
const tile = await browser.newPage({ viewport: { width: 440, height: 280 } });
await tile.setContent(`
  <body style="margin:0;display:flex;flex-direction:column;background:#ffb100;font-family:system-ui">
    <div style="background:#101014;color:#fff;padding:14px 22px;font-weight:800;font-size:30px;letter-spacing:.04em">
      🚌 tsbus <span style="color:#ffb100">DevTools</span>
    </div>
    <div style="flex:1;display:flex;align-items:center;padding:0 22px;color:#191a1e;font-size:19px;font-weight:600;line-height:1.45">
      A departure board for your events:<br/>inspect &middot; dispatch &middot; replay
    </div>
    <div style="background:#101014;color:#ffb100;padding:10px 22px;font-family:ui-monospace,monospace;font-size:13px">
      09:41:07&nbsp;&nbsp;user:login&nbsp;&nbsp;2 handlers&nbsp;&nbsp;OK
    </div>
  </body>`);
await tile.screenshot({ path: join(here, "promo-tile.png") });

await browser.close();
await server.close();
console.log("wrote screenshot-board.png, screenshot-detail.png, promo-tile.png");
