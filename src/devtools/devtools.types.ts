import type { EventBus, EventMap } from "../eventbus/eventbus.types";
import type { Plugin } from "../plugin-manager/plugin-manager.types";

/**
 * A serialized snapshot of one registered listener, safe to send over
 * postMessage (symbols and functions stripped).
 */
export interface DevtoolsListenerSnapshot {
  pattern: string;
  priority: number;
  once: boolean;
  addedAt: number;
  executionCount: number;
  avgDuration: number;
}

/** Messages sent from the instrumented page to the devtools panel */
export type DevtoolsMessage =
  | { kind: "hello"; busId: string; name: string; time: number }
  | {
      kind: "event";
      busId: string;
      seq: number;
      time: number;
      event: string;
      payload: unknown;
      durationMs: number;
      handlerCount: number;
      depth: number;
      buffered?: boolean;
    }
  | {
      kind: "error";
      busId: string;
      time: number;
      event: string;
      error: { name: string; message: string };
    }
  | { kind: "subscribe"; busId: string; event: string; time: number }
  | { kind: "unsubscribe"; busId: string; event: string; time: number }
  | { kind: "listeners"; busId: string; listeners: DevtoolsListenerSnapshot[] }
  | { kind: "capabilities"; busId: string; dispatch: boolean };

/** Messages sent from the devtools panel to the instrumented page */
export type PanelMessage =
  | { kind: "sync" }
  | { kind: "dispatch"; busId: string; event: string; payload: unknown };

/**
 * Transport between the page and the devtools panel.
 * The default browser transport uses window.postMessage; tests and
 * custom integrations can inject their own.
 */
export interface DevtoolsTransport {
  /** Deliver a message to the panel */
  send(message: DevtoolsMessage): void;
  /** Listen for panel messages; returns an unsubscribe function */
  subscribe(listener: (message: PanelMessage) => void): () => void;
}

export interface DevtoolsOptions {
  /** Display name for this bus in the panel (default: "bus") */
  name?: string;
  /**
   * How many event entries to keep for panels that open after the
   * events happened (default: 300)
   */
  maxBufferedEvents?: number;
  /** Custom transport; defaults to window.postMessage, no-op outside browsers */
  transport?: DevtoolsTransport;
}

/**
 * Handle returned by createDevtoolsPlugin.
 * Pass `plugin` to createEventBus, then call `connect(bus)` to enable
 * dispatch from the panel and live listener snapshots.
 */
export interface Devtools<TEventMap extends EventMap = EventMap> {
  plugin: Plugin<TEventMap>;
  /** Bind the bus; enables panel dispatch + listener snapshots. Returns the bus for chaining. */
  connect(bus: EventBus<TEventMap>): EventBus<TEventMap>;
  /** Stop listening to panel messages */
  disconnect(): void;
}
