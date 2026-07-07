# Store listing copy — paste-ready

Assets in this directory: `screenshot-board.png`, `screenshot-detail.png` (1280×800,
both stores), `promo-tile.png` (440×280, CWS "small promo tile"). Icon comes from the
manifest. Regenerate with `bun extension/store/capture.mjs`.

## Both stores

- **Name**: tsbus DevTools
- **Category**: Developer Tools (CWS) / Web Development (AMO)
- **Homepage**: https://zandoh.github.io/tsbus/
- **Support**: https://github.com/zandoh/tsbus/issues
- **License (AMO)**: MIT

## Short description

> CWS limit 132 chars; also works as the AMO summary.

A departure board for tsbus: inspect events, listeners, and errors — then dispatch
and replay them, right inside DevTools.

## Detailed description

tsbus DevTools adds a panel to your browser's developer tools for apps built on
tsbus, the lightweight type-safe event bus (https://github.com/zandoh/tsbus).

WHAT YOU GET

• Live event log — every emit with its payload, handler count, and duration; nested
emits are indented so you can follow event chains
• Typo detector — events that matched zero listeners are flagged immediately
• Error visibility — handler failures appear inline with their messages; tsbus
isolates them, this panel makes sure you still see them
• Listener inspector — live view of every subscription: pattern, priority, once,
run count, and average duration
• Dispatch — emit any event with a JSON payload straight from the panel; click a
logged event to pre-fill the form
• Replay — select logged events and re-emit them in order
• Export / import — save an event log as JSON and attach it to a bug report;
teammates can load it back and replay it

SETUP

Instrument your bus with the bundled plugin (ships with the npm package) — when
pasting into the store form, keep the code lines but drop the backtick fences:

```
import { createEventBus } from "@zandoh/tsbus";
import { createDevtoolsPlugin } from "@zandoh/tsbus/devtools";

const devtools = createDevtoolsPlugin({ name: "app" });
const bus = devtools.connect(
  createEventBus({ plugins: [devtools.plugin] }),
);
```

The plugin is inert in production when the extension isn't installed, and safe
during server-side rendering.

PRIVACY

This extension collects nothing. All data stays inside your browser: the page
talks to the panel over the extension's internal message channel. No analytics,
no network requests, no storage.

## CWS privacy tab answers

- **Single purpose**: Developer tool: displays events emitted on a page's tsbus
  event bus in a DevTools panel and lets developers dispatch test events.
- **Host permission justification (`<all_urls>` content script)**: The content
  script is a passive message relay between the inspected page and the DevTools
  panel. Developers may run their apps on any origin (localhost ports, staging
  domains), so the relay must be available everywhere. It executes no page logic,
  reads no page content, and transmits nothing off-device.
- **Remote code**: No, all code is packaged.
- **Data usage**: Does not collect or transmit any user data.
