# tsbus DevTools extension

A DevTools panel for [tsbus](https://github.com/zandoh/tsbus): a live departure
board of every event on your buses, plus listener inspection, dispatch, and replay.
Targets Chromium (Chrome, Edge, Brave, …) and Firefox.

## Install (development builds)

Build both browser bundles first:

```bash
bun run ext:build   # -> dist-extension/chromium and dist-extension/firefox
```

**Chromium**: open `chrome://extensions`, enable **Developer mode**, **Load
unpacked** → select `dist-extension/chromium` (or this `extension/` directory —
they are identical). Open DevTools on any page — a **tsbus** panel appears.

**Firefox**: open `about:debugging#/runtime/this-firefox`, **Load Temporary
Add-on…** → select `dist-extension/firefox/manifest.json`. Requires Firefox 140+.

Release zips for both browsers are attached to `ext-v*` GitHub releases.

## Instrument your app

```ts
import { createEventBus } from "@zandoh/tsbus";
import { createDevtoolsPlugin } from "@zandoh/tsbus/devtools";

const devtools = createDevtoolsPlugin({ name: "app" });
const bus = devtools.connect(createEventBus<AppEvents>({ plugins: [devtools.plugin] }));
```

`connect()` is optional — without it the panel can watch events but not dispatch onto
the bus. The plugin is inert outside the browser (SSR-safe) and when the extension
is not installed, and it measures emit durations itself, so `trackStats` is not
required for timings.

## What the panel shows

- **Event log** — time, event, payload, handler count, duration; nested emits are
  indented; events that matched **zero listeners** are flagged (typo detector)
- **Errors** — handler failures appear inline in red with the error message
- **Listeners** — live snapshot per bus: pattern, priority, `once`, run count, and
  average duration (`trackStats: true` enables the averages)
- **Dispatch** — emit any event with a JSON payload from the panel; clicking a
  logged row pre-fills the form
- **Replay** — check rows and replay them in order onto the bus
- **Export / import** — save the log as JSON (attach it to a bug report) and load
  it back later
- Panels opened late catch up automatically from the plugin's replay buffer

## Development notes

Message path: page (`@zandoh/tsbus/devtools` plugin, `window.postMessage`) →
`content-script.js` → `background.js` (per-tab router) → `panel.js`, and the same
path in reverse for `sync` and `dispatch`. All files are plain JS; `build.mjs`
only assembles per-browser bundles (Firefox needs an event page instead of a
service worker, plus a gecko id).

CI runs `web-ext lint` against the Firefox bundle and a Playwright E2E suite:
the panel UI is exercised in both Chromium and Firefox with a stubbed `chrome`
API, and the real extension (content script → background router) is smoke-tested
in Chromium against an instrumented fixture page. Run locally with:

```bash
bun run ext:e2e
```

Releases: push an `ext-v*` tag (or run the "Extension release" workflow) to get
store-ready zips attached to a GitHub release. Chrome Web Store and AMO upload
steps are stubbed in `.github/workflows/extension-release.yml`, ready to enable
once store accounts and API secrets exist.
