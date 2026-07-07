import type { Listener } from "../listener-store/listener-store";
import { createListenerStore } from "../listener-store/listener-store";
import type {
  ListenerHandler,
  ListenerMap,
  SubscribeOptions,
} from "../listener-store/listener-store.types";
import { createPatternMatcher } from "../pattern-matcher/pattern-matcher";
import { type PluginManager, createPluginManager } from "../plugin-manager/plugin-manager";
import type { EventBus, EventBusConfig, EventMap } from "./eventbus.types";

/** Cached resolved promise — avoids allocation on the sync fast path */
const RESOLVED: Promise<void> = Promise.resolve();

/**
 * High-resolution clock for stats: sub-millisecond via performance.now(),
 * falling back to Date.now() where performance is unavailable. Only called on
 * the timing path, which is gated behind trackStats.
 */
const now = (): number => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** A handler failure captured during the emit loop, reported to plugins afterwards */
interface EmitError {
  error: unknown;
  listenerId: symbol;
}

/** A thenable handed off from the sync loop to the async continuation */
interface Handoff {
  pending: PromiseLike<void>;
  listener: Listener;
  startTime: number;
  nextIndex: number;
}

export function createEventBus<TEventMap extends EventMap = EventMap>(
  config?: EventBusConfig<TEventMap>,
): EventBus<TEventMap> {
  const patternMatcher = createPatternMatcher();
  const listenerStore = createListenerStore(patternMatcher);
  const trackStats = config?.trackStats ?? false;
  const reportError = config?.onError;

  // Null plugin manager — only create when plugins are configured
  const hasPlugins = (config?.plugins?.length ?? 0) > 0;
  let pluginManager: PluginManager<TEventMap> | undefined;
  if (hasPlugins) {
    pluginManager = createPluginManager<TEventMap>(config!.plugins!, config?.onPluginError);
    pluginManager.init();
  }

  const subscribe = (
    pattern: string,
    handler: ListenerHandler<unknown>,
    options: SubscribeOptions = {},
  ): (() => void) => {
    const listenerId = listenerStore.add(pattern, handler, options);

    if (hasPlugins) {
      pluginManager!.subscribe(pattern, listenerId);
    }

    return (): void => {
      // Guard against double-unsubscribe notifying plugins twice
      if (listenerStore.remove(pattern, listenerId) && hasPlugins) {
        pluginManager!.unsubscribe(pattern, listenerId);
      }
    };
  };

  const on = <K extends keyof TEventMap>(
    event: K,
    handler: ListenerHandler<TEventMap[K]>,
    options?: SubscribeOptions,
  ): (() => void) => {
    return subscribe(String(event), handler as ListenerHandler<unknown>, options);
  };

  const onPattern = (
    pattern: string,
    handler: ListenerHandler<unknown>,
    options?: SubscribeOptions,
  ): (() => void) => {
    return subscribe(pattern, handler, options);
  };

  const once = <K extends keyof TEventMap>(
    event: K,
    handler: ListenerHandler<TEventMap[K]>,
    options?: Omit<SubscribeOptions, "once">,
  ): (() => void) => {
    return subscribe(String(event), handler as ListenerHandler<unknown>, {
      ...options,
      once: true,
    });
  };

  // ——— The emit loop: one implementation shared by every path ———

  /**
   * Emits currently iterating the store's live listener arrays. Expired
   * once-listeners are swept only when this reaches zero, so removal never
   * splices an array out from under a running loop (including re-entrant
   * emits from inside a handler).
   */
  let emitDepth = 0;

  // Local bindings shave a property lookup per listener on the hot path
  const recordRun = listenerStore.recordRun;
  const getMatching = listenerStore.getMatching;

  /**
   * A handler threw or rejected: report and move on. The run is not recorded,
   * so errored once-listeners stay armed and stats count successful runs only.
   */
  const settleFailure = (
    event: string,
    payload: unknown,
    listener: Listener,
    error: unknown,
    errors: EmitError[] | undefined,
  ): void => {
    if (reportError) {
      try {
        reportError(event, payload, error, listener.id);
      } catch {
        // Error reporting must never break the emit loop
      }
    }
    errors?.push({ error, listenerId: listener.id });
  };

  /**
   * Run listeners[startIndex..] synchronously until one returns a thenable.
   * Returns a handoff for the async continuation, or null when all done.
   */
  const runFrom = (
    event: string,
    payload: unknown,
    listeners: readonly Listener[],
    startIndex: number,
    errors: EmitError[] | undefined,
  ): Handoff | null => {
    for (let i = startIndex; i < listeners.length; i++) {
      const listener = listeners[i]!;
      // Unsubscribed mid-emit: it is still in this emit's snapshot; skip it.
      if (listener.removed) continue;
      // Expired once-listener awaiting sweep (e.g. a re-entrant emit ran it)
      if (listener.once && listener.executionCount > 0) continue;
      const startTime = trackStats ? now() : 0;
      try {
        const result = listener.handler(payload);
        // Thenable detection — hand off to the async continuation
        if (result && typeof (result as PromiseLike<void>).then === "function") {
          return { pending: result as PromiseLike<void>, listener, startTime, nextIndex: i + 1 };
        }
        recordRun(listener, trackStats ? now() - startTime : 0);
      } catch (error) {
        settleFailure(event, payload, listener, error, errors);
      }
    }
    return null;
  };

  /** Async continuation: await each pending handler, then resume the sync loop */
  const finishAsync = async (
    event: string,
    payload: unknown,
    listeners: readonly Listener[],
    firstHandoff: Handoff,
    errors: EmitError[] | undefined,
  ): Promise<void> => {
    let handoff: Handoff | null = firstHandoff;
    while (handoff) {
      try {
        // eslint-disable-next-line no-await-in-loop -- sequential execution preserves listener ordering guarantees
        await handoff.pending;
        recordRun(handoff.listener, trackStats ? now() - handoff.startTime : 0);
      } catch (error) {
        settleFailure(event, payload, handoff.listener, error, errors);
      }
      handoff = runFrom(event, payload, listeners, handoff.nextIndex, errors);
    }
  };

  /** Sweep expired once-listeners once no emit is mid-iteration */
  const sweepIfIdle = (): void => {
    if (emitDepth > 0) return;
    const removed = listenerStore.sweepExpired();
    if (removed && hasPlugins) {
      for (const [pattern, listenerId] of removed) {
        pluginManager!.unsubscribe(pattern, listenerId);
      }
    }
  };

  /**
   * Run every matching listener with full emit semantics (ordering, once,
   * error policy, stats). Returns null when all handlers were synchronous —
   * the caller can then skip promise allocation entirely.
   */
  const runListeners = (
    event: string,
    payload: unknown,
    listeners: readonly Listener[],
    errors: EmitError[] | undefined,
  ): Promise<void> | null => {
    // Snapshot the matching set: handlers may add or remove listeners mid-emit,
    // and getMatching often hands back the store's live array. Iterating a copy
    // means this emit runs exactly the listeners present when it started —
    // added listeners fire next emit, and index-shifting splices can't skip or
    // re-run handlers.
    const view = listeners.length > 0 ? listeners.slice() : listeners;
    emitDepth++;
    const handoff = runFrom(event, payload, view, 0, errors);
    if (!handoff) {
      emitDepth--;
      sweepIfIdle();
      return null;
    }
    return finishAsync(event, payload, view, handoff, errors).then(() => {
      emitDepth--;
      sweepIfIdle();
    });
  };

  /** Slow path: emit wrapped in the plugin lifecycle */
  const emitWithPlugins = async <K extends keyof TEventMap>(
    event: K,
    payload: TEventMap[K],
  ): Promise<void> => {
    const eventStr = String(event);
    await pluginManager!.beforeEmit(event, payload);

    const startTime = trackStats ? now() : 0;
    const matchingListeners = getMatching(eventStr);
    const errors: EmitError[] = [];

    const pending = runListeners(eventStr, payload, matchingListeners, errors);
    if (pending) await pending;

    const duration = trackStats ? now() - startTime : 0;
    await pluginManager!.afterEmit(event, payload, duration, matchingListeners.length);

    for (const { error, listenerId } of errors) {
      // eslint-disable-next-line no-await-in-loop -- errors are reported to plugins sequentially so handlers can take corrective action in order
      await pluginManager!.error(event, payload, error, listenerId);
    }
  };

  /**
   * Sync-first emit. Returns a cached RESOLVED promise when all handlers are sync
   * and no plugins are configured — zero allocation on the hot path.
   */
  const emit = <K extends keyof TEventMap>(event: K, payload: TEventMap[K]): Promise<void> => {
    // Slow path: delegate to async emitWithPlugins
    if (hasPlugins) {
      return emitWithPlugins(event, payload);
    }

    // Fast path: no plugins — same loop, no error collection
    const eventStr = String(event);
    const matchingListeners = getMatching(eventStr);
    return runListeners(eventStr, payload, matchingListeners, undefined) ?? RESOLVED;
  };

  const off = (listenerId: symbol): void => {
    const pattern = listenerStore.removeById(listenerId);
    if (pattern && hasPlugins) {
      pluginManager!.unsubscribe(pattern, listenerId);
    }
  };

  const offAll = <K extends keyof TEventMap>(event?: K): void => {
    const removed = listenerStore.removeAll(event ? String(event) : undefined);
    if (hasPlugins) {
      for (const [pattern, listenerId] of removed) {
        pluginManager!.unsubscribe(pattern, listenerId);
      }
    }
  };

  const getListeners = (event?: string): ListenerMap => {
    return listenerStore.getAll(event);
  };

  const bus: EventBus<TEventMap> = {
    on,
    onPattern,
    once,
    emit,
    off,
    offAll,
    getListeners,
  };

  return bus;
}
