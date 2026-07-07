---
"@zandoh/tsbus": minor
---

Add `onPluginError` to `createEventBus` config: a callback for plugin
lifecycle hook failures, mirroring `onError` for handler failures. Without it,
plugin hook errors continue to log to `console.error`.
