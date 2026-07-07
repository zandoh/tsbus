import type { EventMap } from "../eventbus/eventbus.types";
import { logger } from "../logger/logger";
import type { Plugin } from "./plugin-manager.types";

type HookName = Exclude<keyof Plugin, "name">;

/**
 * Typed dispatcher for plugin lifecycle hooks — one method per hook, so call
 * sites are compiler-checked instead of assembling untyped argument lists.
 *
 * Invariants owned here: for a given hook, all plugins run in parallel; a
 * hook that throws or rejects is logged and isolated — it never interrupts
 * other plugins or the emit loop. `init`, `subscribe`, and `unsubscribe` are
 * fire-and-forget because their call sites are synchronous.
 * @template TEventMap - The event map defining available events
 */
export interface PluginManager<TEventMap extends EventMap> {
  /** EventBus was created */
  init(): void;
  /** A listener was added */
  subscribe(pattern: string, listenerId: symbol): void;
  /** A listener left the store — manual removal or once-expiry */
  unsubscribe(pattern: string, listenerId: symbol): void;
  /** An emit is about to run its listeners */
  beforeEmit<K extends keyof TEventMap>(event: K, payload: TEventMap[K]): Promise<void>;
  /** All listeners for an emit have completed */
  afterEmit<K extends keyof TEventMap>(
    event: K,
    payload: TEventMap[K],
    duration: number,
    handlerCount: number,
  ): Promise<void>;
  /** A handler threw or rejected during an emit */
  error<K extends keyof TEventMap>(
    event: K,
    payload: TEventMap[K],
    error: unknown,
    listenerId: symbol,
  ): Promise<void>;
}

/**
 * Creates a plugin manager that safely dispatches lifecycle hooks
 * @template TEventMap - The event map defining available events
 * @param plugins - Array of plugins to manage
 * @returns PluginManager instance
 */
export function createPluginManager<TEventMap extends EventMap>(
  plugins: Plugin<TEventMap>[],
  onPluginError?: (pluginName: string, hookName: string, error: unknown) => void,
): PluginManager<TEventMap> {
  const reportHookError = (pluginName: string, hookName: HookName, error: unknown): void => {
    if (onPluginError) {
      try {
        onPluginError(pluginName, hookName, error);
      } catch {
        // A throwing error reporter must never break hook dispatch.
      }
      return;
    }
    logger.error(`Error in plugin "${pluginName}" hook "${hookName}":`, error);
  };

  /** Run one hook across all plugins in parallel, isolating throws and rejections */
  const dispatch = async (hookName: HookName, args: readonly unknown[]): Promise<void> => {
    let pending: Promise<void>[] | undefined;

    for (const plugin of plugins) {
      const hook = plugin[hookName];
      if (!hook) continue;
      try {
        const result = (hook as (...hookArgs: unknown[]) => void | Promise<void>)(...args);
        if (result && typeof result.then === "function") {
          (pending ??= []).push(
            result.then(undefined, (error: unknown) => {
              reportHookError(plugin.name, hookName, error);
            }),
          );
        }
      } catch (error) {
        reportHookError(plugin.name, hookName, error);
      }
    }

    if (pending) {
      await Promise.all(pending);
    }
  };

  return {
    init(): void {
      void dispatch("onInit", []);
    },

    subscribe(pattern: string, listenerId: symbol): void {
      void dispatch("onSubscribe", [pattern, listenerId]);
    },

    unsubscribe(pattern: string, listenerId: symbol): void {
      void dispatch("onUnsubscribe", [pattern, listenerId]);
    },

    beforeEmit<K extends keyof TEventMap>(event: K, payload: TEventMap[K]): Promise<void> {
      return dispatch("onBeforeEmit", [event, payload]);
    },

    afterEmit<K extends keyof TEventMap>(
      event: K,
      payload: TEventMap[K],
      duration: number,
      handlerCount: number,
    ): Promise<void> {
      return dispatch("onAfterEmit", [event, payload, duration, handlerCount]);
    },

    error<K extends keyof TEventMap>(
      event: K,
      payload: TEventMap[K],
      error: unknown,
      listenerId: symbol,
    ): Promise<void> {
      return dispatch("onError", [event, payload, error, listenerId]);
    },
  };
}
