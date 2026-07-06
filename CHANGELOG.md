# tsbus

## 0.1.0

### Minor Changes

- Add `onError` callback to `EventBusConfig` for observing handler errors — handler errors never propagate out of `emit()` and were previously dropped silently. Plugin lifecycle hooks now run in parallel across plugins with thrown/rejected hooks isolated from the emit, and `onUnsubscribe` also fires when a `once` listener expires after running. Listener stats (`executionCount`, `avgDuration`) now count only successful runs.

## 0.0.1

### Patch Changes

- wire up to npm registry
