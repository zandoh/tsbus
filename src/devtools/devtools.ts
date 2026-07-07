import type { EventBus, EventMap } from "../eventbus/eventbus.types";
import type { Plugin } from "../plugin-manager/plugin-manager.types";
import type {
  Devtools,
  DevtoolsListenerSnapshot,
  DevtoolsMessage,
  DevtoolsOptions,
  DevtoolsTransport,
  PanelMessage,
} from "./devtools.types";

const PAGE_SOURCE = "tsbus-devtools-page";
const PANEL_SOURCE = "tsbus-devtools-panel";

const MAX_DEPTH = 4;
const MAX_ENTRIES = 50;
const MAX_STRING = 500;

let busCounter = 0;

const now = (): number => (typeof performance !== "undefined" ? performance.now() : Date.now());

/**
 * Make an arbitrary payload safe to postMessage and render: strips
 * functions/symbols, breaks cycles, and truncates long strings and
 * large collections.
 */
export function sanitizePayload(
  value: unknown,
  depth: number = MAX_DEPTH,
  seen: WeakSet<object> = new WeakSet(),
): unknown {
  if (value === null || typeof value === "boolean" || typeof value === "number") {
    return value;
  }
  if (typeof value === "string") {
    return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  }
  if (typeof value === "bigint") return `${value}n`;
  if (typeof value === "undefined") return "[undefined]";
  if (typeof value === "function") return `[function ${value.name || "anonymous"}]`;
  if (typeof value === "symbol") return value.toString();

  const obj = value as object;
  if (seen.has(obj)) return "[circular]";
  if (depth <= 0) return Array.isArray(obj) ? "[…]" : "{…}";
  seen.add(obj);

  if (obj instanceof Error) {
    return { name: obj.name, message: obj.message };
  }
  if (obj instanceof Date) return obj.toISOString();
  if (obj instanceof Map) {
    return {
      "[Map]": [...obj.entries()]
        .slice(0, MAX_ENTRIES)
        .map(([k, v]) => [
          sanitizePayload(k, depth - 1, seen),
          sanitizePayload(v, depth - 1, seen),
        ]),
    };
  }
  if (obj instanceof Set) {
    return {
      "[Set]": [...obj.values()]
        .slice(0, MAX_ENTRIES)
        .map((v) => sanitizePayload(v, depth - 1, seen)),
    };
  }
  if (Array.isArray(obj)) {
    const out = obj.slice(0, MAX_ENTRIES).map((v) => sanitizePayload(v, depth - 1, seen));
    if (obj.length > MAX_ENTRIES) out.push(`[+${obj.length - MAX_ENTRIES} more]`);
    return out;
  }

  const out: Record<string, unknown> = {};
  const keys = Object.keys(obj);
  for (const key of keys.slice(0, MAX_ENTRIES)) {
    out[key] = sanitizePayload((obj as Record<string, unknown>)[key], depth - 1, seen);
  }
  if (keys.length > MAX_ENTRIES) out["[truncated]"] = `+${keys.length - MAX_ENTRIES} more keys`;
  return out;
}

/** window.postMessage transport; inert outside browser environments */
function createBrowserTransport(): DevtoolsTransport {
  if (typeof window === "undefined") {
    return { send: () => undefined, subscribe: () => () => undefined };
  }
  return {
    send(message) {
      window.postMessage({ source: PAGE_SOURCE, message }, "*");
    },
    subscribe(listener) {
      const handle = (e: MessageEvent): void => {
        const data = e.data as { source?: string; message?: PanelMessage } | null;
        if (e.source === window && data && data.source === PANEL_SOURCE && data.message) {
          listener(data.message);
        }
      };
      window.addEventListener("message", handle);
      return () => window.removeEventListener("message", handle);
    },
  };
}

/**
 * Creates a devtools instrumentation plugin for the tsbus browser
 * extension (or any custom DevtoolsTransport).
 *
 * @example
 * ```ts
 * const devtools = createDevtoolsPlugin<AppEvents>({ name: "app" });
 * const bus = devtools.connect(
 *   createEventBus<AppEvents>({ plugins: [devtools.plugin] }),
 * );
 * ```
 */
export function createDevtoolsPlugin<TEventMap extends EventMap = EventMap>(
  options?: DevtoolsOptions,
): Devtools<TEventMap> {
  const transport = options?.transport ?? createBrowserTransport();
  const maxBuffered = options?.maxBufferedEvents ?? 300;
  busCounter += 1;
  const busId = `bus-${busCounter}-${Date.now().toString(36)}`;
  const name = options?.name ?? `bus ${busCounter}`;

  let bus: EventBus<TEventMap> | undefined;
  let seq = 0;
  let unsubscribeTransport: (() => void) | undefined;
  let snapshotScheduled = false;

  const pending: { event: string; payload: unknown; start: number }[] = [];
  const buffer: Extract<DevtoolsMessage, { kind: "event" }>[] = [];

  const snapshotListeners = (): DevtoolsListenerSnapshot[] => {
    if (!bus) return [];
    const listeners: DevtoolsListenerSnapshot[] = [];
    for (const [pattern, infos] of bus.getListeners()) {
      for (const info of infos) {
        listeners.push({
          pattern,
          priority: info.priority,
          once: info.once,
          addedAt: info.addedAt,
          executionCount: info.executionCount,
          avgDuration: info.avgDuration,
        });
      }
    }
    return listeners;
  };

  const sendSnapshot = (): void => {
    if (!bus || snapshotScheduled) return;
    snapshotScheduled = true;
    queueMicrotask(() => {
      snapshotScheduled = false;
      transport.send({ kind: "listeners", busId, listeners: snapshotListeners() });
    });
  };

  const sendHello = (): void => {
    transport.send({ kind: "hello", busId, name, time: Date.now() });
    if (bus) {
      transport.send({ kind: "capabilities", busId, dispatch: true });
      sendSnapshot();
    }
  };

  const handlePanelMessage = (message: PanelMessage): void => {
    if (message.kind === "sync") {
      sendHello();
      for (const entry of buffer) {
        transport.send({ ...entry, buffered: true });
      }
      return;
    }
    if (message.kind === "dispatch" && message.busId === busId && bus) {
      void bus.emit(
        message.event as keyof TEventMap,
        message.payload as TEventMap[keyof TEventMap],
      );
    }
  };

  const plugin: Plugin<TEventMap> = {
    name: "tsbus-devtools",

    onInit: () => {
      unsubscribeTransport ??= transport.subscribe(handlePanelMessage);
      sendHello();
    },

    onSubscribe: (event) => {
      transport.send({ kind: "subscribe", busId, event: String(event), time: Date.now() });
      sendSnapshot();
    },

    onUnsubscribe: (event) => {
      transport.send({ kind: "unsubscribe", busId, event: String(event), time: Date.now() });
      sendSnapshot();
    },

    onBeforeEmit: (event, payload) => {
      pending.push({ event: String(event), payload, start: now() });
    },

    onAfterEmit: (event, payload, _duration, handlerCount) => {
      const eventStr = String(event);
      // Correlate with this emit's onBeforeEmit. The bus passes the same payload
      // reference to both hooks, so match on (event, payload identity): this
      // pairs concurrent emits of the same event correctly, where an event-name
      // scan alone could swap their start times. Fall back to the most recent
      // same-event entry if no identity match is found.
      let depth = 0;
      let start = now();
      let matchIndex = -1;
      let fallbackIndex = -1;
      for (let i = pending.length - 1; i >= 0; i -= 1) {
        const candidate = pending[i];
        if (candidate?.event !== eventStr) continue;
        if (fallbackIndex === -1) fallbackIndex = i;
        if (candidate.payload === payload) {
          matchIndex = i;
          break;
        }
      }
      const index = matchIndex !== -1 ? matchIndex : fallbackIndex;
      if (index !== -1) {
        const candidate = pending[index]!;
        depth = index;
        start = candidate.start;
        pending.splice(index, 1);
      }
      seq += 1;
      const entry: Extract<DevtoolsMessage, { kind: "event" }> = {
        kind: "event",
        busId,
        seq,
        time: Date.now(),
        event: eventStr,
        payload: sanitizePayload(payload),
        durationMs: Math.round((now() - start) * 100) / 100,
        handlerCount,
        depth,
      };
      buffer.push(entry);
      if (buffer.length > maxBuffered) buffer.shift();
      transport.send(entry);
      sendSnapshot();
    },

    onError: (event, _payload, error) => {
      const err =
        error instanceof Error
          ? { name: error.name, message: error.message }
          : { name: "Error", message: String(error) };
      transport.send({ kind: "error", busId, time: Date.now(), event: String(event), error: err });
    },
  };

  return {
    plugin,

    connect(target) {
      bus = target;
      unsubscribeTransport ??= transport.subscribe(handlePanelMessage);
      transport.send({ kind: "capabilities", busId, dispatch: true });
      sendSnapshot();
      return target;
    },

    disconnect() {
      unsubscribeTransport?.();
      unsubscribeTransport = undefined;
      bus = undefined;
    },
  };
}
