---
"@zandoh/tsbus": patch
---

DevTools: correlate each emit's start and end by payload identity, so concurrent
emits of the same event report accurate durations and nesting depth in the panel
instead of occasionally swapping them.
