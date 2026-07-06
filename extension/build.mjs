// Assembles per-browser extension bundles into dist-extension/.
// Chromium ships the manifest as-is; Firefox swaps the service worker
// for an event page and adds the required gecko id.

import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, "..", "dist-extension");

const FILES = [
  "background.js",
  "content-script.js",
  "devtools.html",
  "devtools.js",
  "panel.html",
  "panel.css",
  "panel.js",
  "icons",
];

const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));

function emit(browser, transform) {
  const dir = join(out, browser);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const file of FILES) {
    cpSync(join(root, file), join(dir, file), { recursive: true });
  }
  const result = transform(structuredClone(manifest));
  writeFileSync(join(dir, "manifest.json"), `${JSON.stringify(result, null, 2)}\n`);
  console.log(`built dist-extension/${browser} (v${result.version})`);
}

emit("chromium", (m) => m);

emit("firefox", (m) => {
  m.background = { scripts: ["background.js"] };
  delete m.minimum_chrome_version;
  m.browser_specific_settings = {
    gecko: {
      id: "tsbus-devtools@zandoh.dev",
      strict_min_version: "140.0",
      data_collection_permissions: { required: ["none"] },
    },
  };
  return m;
});
