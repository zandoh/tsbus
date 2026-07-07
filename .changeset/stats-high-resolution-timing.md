---
"@zandoh/tsbus": patch
---

Measure handler durations with `performance.now()` instead of `Date.now()` when
`trackStats` is enabled, so `avgDuration` in `getListeners()` reflects real
sub-millisecond timings instead of rounding fast handlers to `0`. Falls back to
`Date.now()` where `performance` is unavailable.
