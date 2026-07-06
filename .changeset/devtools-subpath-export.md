---
"@zandoh/tsbus": minor
---

Add `@zandoh/tsbus/devtools`: a `createDevtoolsPlugin()` factory that instruments a bus for the tsbus DevTools browser extension — streams events, errors, and listener snapshots to the panel, supports dispatch and replay from the panel via `connect(bus)`, measures emit durations independently of `trackStats`, and is inert outside the browser or when no panel is listening.
