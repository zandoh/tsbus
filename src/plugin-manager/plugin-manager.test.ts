import { describe, expect, it, vi } from "vitest";
import { createPluginManager } from "./plugin-manager";
import type { Plugin } from "./plugin-manager.types";

interface TestEvents extends Record<string, unknown> {
  "test:event": { message: string };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("PluginManager", () => {
  describe("hook dispatch", () => {
    it("should call the hook on all plugins", async () => {
      const onBeforeEmitSpy1 = vi.fn();
      const onBeforeEmitSpy2 = vi.fn();

      const plugin1: Plugin<TestEvents> = { name: "plugin1", onBeforeEmit: onBeforeEmitSpy1 };
      const plugin2: Plugin<TestEvents> = { name: "plugin2", onBeforeEmit: onBeforeEmitSpy2 };

      const manager = createPluginManager([plugin1, plugin2]);
      await manager.beforeEmit("test:event", { message: "hello" });

      expect(onBeforeEmitSpy1).toHaveBeenCalledTimes(1);
      expect(onBeforeEmitSpy2).toHaveBeenCalledTimes(1);
    });

    it("should pass typed arguments through to hooks", async () => {
      const onAfterEmitSpy = vi.fn();
      const onErrorSpy = vi.fn();

      const plugin: Plugin<TestEvents> = {
        name: "plugin",
        onAfterEmit: onAfterEmitSpy,
        onError: onErrorSpy,
      };

      const manager = createPluginManager([plugin]);
      const listenerId = Symbol("test");
      const error = new Error("boom");

      await manager.afterEmit("test:event", { message: "hi" }, 12, 3);
      await manager.error("test:event", { message: "hi" }, error, listenerId);

      expect(onAfterEmitSpy).toHaveBeenCalledWith("test:event", { message: "hi" }, 12, 3);
      expect(onErrorSpy).toHaveBeenCalledWith("test:event", { message: "hi" }, error, listenerId);
    });

    it("should fire subscribe and unsubscribe without requiring an await", async () => {
      const onSubscribeSpy = vi.fn();
      const onUnsubscribeSpy = vi.fn();

      const plugin: Plugin<TestEvents> = {
        name: "plugin",
        onSubscribe: onSubscribeSpy,
        onUnsubscribe: onUnsubscribeSpy,
      };

      const manager = createPluginManager([plugin]);
      const listenerId = Symbol("test");
      manager.subscribe("test:event", listenerId);
      manager.unsubscribe("test:event", listenerId);

      await tick();
      expect(onSubscribeSpy).toHaveBeenCalledWith("test:event", listenerId);
      expect(onUnsubscribeSpy).toHaveBeenCalledWith("test:event", listenerId);
    });

    it("should handle async hooks", async () => {
      const asyncHook = vi.fn(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });

      const plugin: Plugin<TestEvents> = { name: "plugin", onBeforeEmit: asyncHook };

      const manager = createPluginManager([plugin]);
      await manager.beforeEmit("test:event", { message: "hi" });

      expect(asyncHook).toHaveBeenCalledTimes(1);
    });

    it("should catch and log errors thrown by sync hooks", async () => {
      const errorHook = vi.fn(() => {
        throw new Error("Plugin error");
      });
      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const plugin: Plugin<TestEvents> = { name: "plugin", onBeforeEmit: errorHook };

      const manager = createPluginManager([plugin]);
      await manager.beforeEmit("test:event", { message: "hi" });

      expect(consoleErrorSpy).toHaveBeenCalled();
      consoleErrorSpy.mockRestore();
    });

    it("should catch and log rejections from async hooks without rejecting the dispatch", async () => {
      const rejectingHook = vi.fn(async () => {
        throw new Error("Async plugin error");
      });
      const survivorHook = vi.fn();
      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const manager = createPluginManager<TestEvents>([
        { name: "rejecting", onBeforeEmit: rejectingHook },
        { name: "survivor", onBeforeEmit: survivorHook },
      ]);

      await expect(manager.beforeEmit("test:event", { message: "hi" })).resolves.toBeUndefined();
      expect(survivorHook).toHaveBeenCalledTimes(1);
      expect(consoleErrorSpy).toHaveBeenCalled();
      consoleErrorSpy.mockRestore();
    });

    it("should skip plugins that do not implement the hook", async () => {
      const onInitSpy = vi.fn();

      const plugin: Plugin<TestEvents> = {
        name: "plugin",
        onInit: onInitSpy,
        // No onSubscribe hook
      };

      const manager = createPluginManager([plugin]);
      manager.subscribe("test:event", Symbol("test"));

      await tick();
      expect(onInitSpy).not.toHaveBeenCalled();
    });

    it("should handle plugins without any hooks", async () => {
      const plugin: Plugin<TestEvents> = { name: "plugin" };

      const manager = createPluginManager([plugin]);
      manager.init();
      await manager.beforeEmit("test:event", { message: "hi" });

      // Should not throw
    });

    it("should execute a hook across plugins in parallel", async () => {
      const slowHook1 = vi.fn(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      const slowHook2 = vi.fn(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });

      const plugin1: Plugin<TestEvents> = { name: "plugin1", onBeforeEmit: slowHook1 };
      const plugin2: Plugin<TestEvents> = { name: "plugin2", onBeforeEmit: slowHook2 };

      const manager = createPluginManager([plugin1, plugin2]);
      const start = Date.now();
      await manager.beforeEmit("test:event", { message: "hi" });
      const duration = Date.now() - start;

      // If executed in parallel, total duration should be ~50ms, not ~100ms
      expect(duration).toBeLessThan(100);
      expect(slowHook1).toHaveBeenCalledTimes(1);
      expect(slowHook2).toHaveBeenCalledTimes(1);
    });
  });

  describe("onPluginError", () => {
    it("should route a synchronous hook throw to onPluginError", async () => {
      const error = new Error("Plugin error");
      const errorHook = vi.fn(() => {
        throw error;
      });
      const onPluginError = vi.fn();

      const plugin: Plugin<TestEvents> = { name: "plugin", onBeforeEmit: errorHook };

      const manager = createPluginManager([plugin], onPluginError);
      await manager.beforeEmit("test:event", { message: "hi" });

      expect(onPluginError).toHaveBeenCalledWith("plugin", "onBeforeEmit", error);
    });

    it("should route an async hook rejection to onPluginError", async () => {
      const error = new Error("Async plugin error");
      const rejectingHook = vi.fn(async () => {
        throw error;
      });
      const onPluginError = vi.fn();

      const plugin: Plugin<TestEvents> = { name: "plugin", onAfterEmit: rejectingHook };

      const manager = createPluginManager([plugin], onPluginError);
      await manager.afterEmit("test:event", { message: "hi" }, 12, 3);

      expect(onPluginError).toHaveBeenCalledWith("plugin", "onAfterEmit", error);
    });

    it("should log to console.error when onPluginError is not provided", async () => {
      const errorHook = vi.fn(() => {
        throw new Error("Plugin error");
      });
      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const plugin: Plugin<TestEvents> = { name: "plugin", onBeforeEmit: errorHook };

      const manager = createPluginManager([plugin]);
      await manager.beforeEmit("test:event", { message: "hi" });

      expect(consoleErrorSpy).toHaveBeenCalled();
      consoleErrorSpy.mockRestore();
    });

    it("should not break dispatch when onPluginError itself throws", async () => {
      const errorHook = vi.fn(() => {
        throw new Error("Plugin error");
      });
      const survivorHook = vi.fn();
      const onPluginError = vi.fn(() => {
        throw new Error("Reporter error");
      });

      const manager = createPluginManager<TestEvents>(
        [
          { name: "erroring", onBeforeEmit: errorHook },
          { name: "survivor", onBeforeEmit: survivorHook },
        ],
        onPluginError,
      );

      await expect(manager.beforeEmit("test:event", { message: "hi" })).resolves.toBeUndefined();
      expect(survivorHook).toHaveBeenCalledTimes(1);
      expect(onPluginError).toHaveBeenCalledTimes(1);
    });
  });
});
