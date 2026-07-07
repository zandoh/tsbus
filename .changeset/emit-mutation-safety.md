---
"@zandoh/tsbus": patch
---

Fix `emit()` dropping deliveries or hanging when a handler subscribes or
unsubscribes listeners mid-emit. Each emit now runs the listeners present when
it started: listeners added from inside a handler fire on the next emit, and
listeners removed before the loop reaches them do not fire.
