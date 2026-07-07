import { describe, expect, it, vi } from "vitest";
import type { Plugin } from "../plugin-manager/plugin-manager.types";
import { createEventBus } from "./eventbus";

interface TestEvents extends Record<string, unknown> {
  "test:event": { message: string };
  "test:number": { value: number };
  "user:login": { id: string };
  "user:logout": { id: string };
}

describe("EventBus", () => {
  describe("basic subscription", () => {
    it("should subscribe and emit events", async () => {
      const bus = createEventBus<TestEvents>();
      let received: TestEvents["test:event"] | null = null;

      const handler = (payload: TestEvents["test:event"]) => {
        received = payload;
      };
      bus.on("test:event", handler);

      await bus.emit("test:event", { message: "hello" });

      expect(received).toEqual({ message: "hello" });
    });

    it("should handle multiple handlers for same event", async () => {
      const bus = createEventBus<TestEvents>();
      const received: string[] = [];

      const handler1 = () => {
        received.push("handler1");
      };
      const handler2 = () => {
        received.push("handler2");
      };

      bus.on("test:event", handler1);
      bus.on("test:event", handler2);

      await bus.emit("test:event", { message: "test" });

      expect(received).toEqual(["handler1", "handler2"]);
    });

    it("should unsubscribe correctly", async () => {
      const bus = createEventBus<TestEvents>();
      let count = 0;

      const handler = () => {
        count++;
      };
      const unsubscribe = bus.on("test:event", handler);

      await bus.emit("test:event", { message: "test" });
      expect(count).toBe(1);

      unsubscribe();

      await bus.emit("test:event", { message: "test" });
      expect(count).toBe(1); // Should still be 1
    });
  });

  describe("wildcard patterns", () => {
    it("should match wildcard patterns", async () => {
      const bus = createEventBus<TestEvents>();
      const received: string[] = [];

      const wildcardHandler = () => {
        received.push("wildcard");
      };
      bus.onPattern("user:*", wildcardHandler);

      await bus.emit("user:login", { id: "123" });
      await bus.emit("user:logout", { id: "123" });

      expect(received).toEqual(["wildcard", "wildcard"]);
    });

    it("should match global wildcard", async () => {
      const bus = createEventBus<TestEvents>();
      let count = 0;

      const globalHandler = () => {
        count++;
      };
      bus.onPattern("*", globalHandler);

      await bus.emit("test:event", { message: "test" });
      await bus.emit("user:login", { id: "123" });
      await bus.emit("user:logout", { id: "123" });

      expect(count).toBe(3);
    });
  });

  describe("priority", () => {
    it("should execute handlers in priority order", async () => {
      const bus = createEventBus<TestEvents>();
      const order: number[] = [];

      const handler1 = () => {
        order.push(1);
      };
      const handler10 = () => {
        order.push(10);
      };
      const handler5 = () => {
        order.push(5);
      };

      bus.on("test:event", handler1, { priority: 1 });
      bus.on("test:event", handler10, { priority: 10 });
      bus.on("test:event", handler5, { priority: 5 });

      await bus.emit("test:event", { message: "test" });

      expect(order).toEqual([10, 5, 1]);
    });

    it("should interleave exact and pattern listeners by priority during emit", async () => {
      const bus = createEventBus<TestEvents>();
      const order: string[] = [];

      bus.on(
        "user:login",
        () => {
          order.push("exact:5");
        },
        { priority: 5 },
      );
      bus.onPattern(
        "user:*",
        () => {
          order.push("pattern:10");
        },
        { priority: 10 },
      );
      bus.onPattern(
        "*",
        () => {
          order.push("global:1");
        },
        { priority: 1 },
      );

      await bus.emit("user:login", { id: "123" });

      expect(order).toEqual(["pattern:10", "exact:5", "global:1"]);
    });
  });

  describe("once listener", () => {
    it("should execute once listener only once", async () => {
      const bus = createEventBus<TestEvents>();
      let count = 0;

      const onceHandler = () => {
        count++;
      };
      bus.once("test:event", onceHandler);

      await bus.emit("test:event", { message: "test1" });
      await bus.emit("test:event", { message: "test2" });

      expect(count).toBe(1);
    });

    it("should run every listener when multiple once-listeners share an event", async () => {
      // Regression: removal used to splice the live listener array
      // mid-iteration, skipping the listener after each expired one
      const bus = createEventBus<TestEvents>();
      const ran: string[] = [];

      bus.once("test:event", () => {
        ran.push("first");
      });
      bus.once("test:event", () => {
        ran.push("second");
      });
      bus.on("test:event", () => {
        ran.push("third");
      });

      await bus.emit("test:event", { message: "test" });
      expect(ran).toEqual(["first", "second", "third"]);

      await bus.emit("test:event", { message: "test" });
      expect(ran).toEqual(["first", "second", "third", "third"]);
    });

    it("should run listeners after an async once-listener", async () => {
      // Regression: same splice-mid-iteration bug on the async continuation
      const bus = createEventBus<TestEvents>();
      const ran: string[] = [];

      bus.on(
        "test:event",
        async () => {
          ran.push("async once");
        },
        { once: true, priority: 1 },
      );
      bus.on("test:event", () => {
        ran.push("after");
      });

      await bus.emit("test:event", { message: "test" });

      expect(ran).toEqual(["async once", "after"]);
    });

    it("should fire a once pattern listener only once across matching events", async () => {
      const bus = createEventBus<TestEvents>();
      let count = 0;

      bus.onPattern(
        "user:*",
        () => {
          count++;
        },
        { once: true },
      );

      await bus.emit("user:login", { id: "123" });
      await bus.emit("user:logout", { id: "123" });

      expect(count).toBe(1);
    });
  });

  describe("offAll", () => {
    it("should remove all listeners for an event", async () => {
      const bus = createEventBus<TestEvents>();
      let count = 0;

      const incrementHandler = () => {
        count++;
      };

      bus.on("test:event", incrementHandler);
      bus.on("test:event", incrementHandler);

      await bus.emit("test:event", { message: "test" });
      expect(count).toBe(2);

      bus.offAll("test:event");

      await bus.emit("test:event", { message: "test" });
      expect(count).toBe(2); // Should still be 2
    });

    it("should remove all listeners when no event specified", async () => {
      const bus = createEventBus<TestEvents>();
      let count = 0;

      const incrementHandler = () => {
        count++;
      };

      bus.on("test:event", incrementHandler);
      bus.on("user:login", incrementHandler);

      bus.offAll();

      await bus.emit("test:event", { message: "test" });
      await bus.emit("user:login", { id: "123" });

      expect(count).toBe(0);
    });
  });

  describe("getListeners", () => {
    it("should return all listeners", () => {
      const bus = createEventBus<TestEvents>();

      const noopHandler = () => {};
      bus.on("test:event", noopHandler);
      bus.on("user:login", noopHandler, { priority: 5 });

      const listeners = bus.getListeners();

      expect(listeners.size).toBe(2);
      expect(listeners.has("test:event")).toBe(true);
      expect(listeners.has("user:login")).toBe(true);

      const userListeners = listeners.get("user:login");
      expect(userListeners).toBeDefined();
      expect(userListeners?.[0]?.priority).toBe(5);
    });

    it("should return listeners for specific event", () => {
      const bus = createEventBus<TestEvents>();

      const noopHandler = () => {};
      bus.on("test:event", noopHandler);
      bus.on("user:login", noopHandler);
      bus.onPattern("user:*", noopHandler);

      const listeners = bus.getListeners("user:login");

      expect(listeners.size).toBe(2); // 'user:login' and 'user:*'
      expect(listeners.has("user:login")).toBe(true);
      expect(listeners.has("user:*")).toBe(true);
      expect(listeners.has("test:event")).toBe(false);
    });
  });

  describe("async handlers", () => {
    it("should handle async handlers", async () => {
      const bus = createEventBus<TestEvents>();
      let received: TestEvents["test:event"] | null = null;

      const asyncHandler = async (payload: TestEvents["test:event"]) => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        received = payload;
      };
      bus.on("test:event", asyncHandler);

      await bus.emit("test:event", { message: "async test" });

      expect(received).toEqual({ message: "async test" });
    });

    it("should handle sync handlers", async () => {
      const bus = createEventBus<TestEvents>();
      let executed = false;

      const syncHandler = () => {
        executed = true;
      };
      bus.on("test:event", syncHandler);

      await bus.emit("test:event", { message: "void test" });

      expect(executed).toBe(true);
    });
  });

  describe("sequential execution", () => {
    it("should execute handlers sequentially in FIFO order", async () => {
      const bus = createEventBus<TestEvents>();
      const order: number[] = [];

      const handler1 = async () => {
        await new Promise((resolve) => setTimeout(resolve, 30));
        order.push(1);
      };
      const handler2 = async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        order.push(2);
      };
      const handler3 = async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        order.push(3);
      };

      bus.on("test:event", handler1);
      bus.on("test:event", handler2);
      bus.on("test:event", handler3);

      await bus.emit("test:event", { message: "test" });

      // Handlers execute sequentially in FIFO order (priority 0 by default)
      expect(order).toEqual([1, 2, 3]);
    });

    it("should respect priority order", async () => {
      const bus = createEventBus<TestEvents>();
      const order: number[] = [];

      const handler1 = () => {
        order.push(1);
      };
      const handler10 = () => {
        order.push(10);
      };
      const handler5 = () => {
        order.push(5);
      };

      bus.on("test:event", handler1, { priority: 1 });
      bus.on("test:event", handler10, { priority: 10 });
      bus.on("test:event", handler5, { priority: 5 });

      await bus.emit("test:event", { message: "test" });

      expect(order).toEqual([10, 5, 1]);
    });
  });

  describe("error handling", () => {
    it("should continue executing remaining handlers after error", async () => {
      const bus = createEventBus<TestEvents>();

      const errorHandler = vi.fn(() => {
        throw new Error("Handler error");
      });
      const successHandler = vi.fn();

      bus.on("test:event", errorHandler);
      bus.on("test:event", successHandler);

      await bus.emit("test:event", { message: "test" });

      expect(errorHandler).toHaveBeenCalled();
      expect(successHandler).toHaveBeenCalled();
    });

    it("should not mark errored once-listeners for removal", async () => {
      const bus = createEventBus<TestEvents>();

      const errorHandler = vi.fn(() => {
        throw new Error("Handler error");
      });
      bus.once("test:event", errorHandler);

      await bus.emit("test:event", { message: "test" });

      // The once-listener threw, so it should NOT have been removed
      // Emit again — the handler should fire again
      await bus.emit("test:event", { message: "test2" });
      expect(errorHandler).toHaveBeenCalledTimes(2);
    });

    it("should resolve emit even when an async handler rejects with no plugins", async () => {
      const bus = createEventBus<TestEvents>();

      bus.on("test:event", async () => {
        throw new Error("async failure");
      });

      await expect(bus.emit("test:event", { message: "test" })).resolves.toBeUndefined();
    });

    it("should report handler errors to the config onError callback", async () => {
      const onError = vi.fn();
      const bus = createEventBus<TestEvents>({ onError });

      const syncError = new Error("sync failure");
      const asyncError = new Error("async failure");
      bus.on("test:event", () => {
        throw syncError;
      });
      bus.on("test:event", async () => {
        throw asyncError;
      });

      await bus.emit("test:event", { message: "test" });

      expect(onError).toHaveBeenCalledTimes(2);
      expect(onError).toHaveBeenCalledWith(
        "test:event",
        { message: "test" },
        syncError,
        expect.any(Symbol),
      );
      expect(onError).toHaveBeenCalledWith(
        "test:event",
        { message: "test" },
        asyncError,
        expect.any(Symbol),
      );
    });

    it("should call both the config onError callback and the plugin onError hook", async () => {
      const configOnError = vi.fn();
      const pluginOnError = vi.fn();
      const plugin: Plugin<TestEvents> = { name: "test", onError: pluginOnError };

      const bus = createEventBus<TestEvents>({ onError: configOnError, plugins: [plugin] });
      bus.on("test:event", () => {
        throw new Error("failure");
      });

      await bus.emit("test:event", { message: "test" });

      expect(configOnError).toHaveBeenCalledTimes(1);
      expect(pluginOnError).toHaveBeenCalledTimes(1);
    });

    it("should route plugin hook errors to the config onPluginError callback", async () => {
      const onPluginError = vi.fn();
      const hookError = new Error("hook failure");
      const plugin: Plugin<TestEvents> = {
        name: "test",
        onBeforeEmit: () => {
          throw hookError;
        },
      };

      const bus = createEventBus<TestEvents>({ plugins: [plugin], onPluginError });

      await expect(bus.emit("test:event", { message: "test" })).resolves.toBeUndefined();
      expect(onPluginError).toHaveBeenCalledWith("test", "onBeforeEmit", hookError);
    });

    it("should keep emitting when the onError callback itself throws", async () => {
      const onError = vi.fn(() => {
        throw new Error("reporter failure");
      });
      const bus = createEventBus<TestEvents>({ onError });
      const successHandler = vi.fn();

      bus.on("test:event", () => {
        throw new Error("handler failure");
      });
      bus.on("test:event", successHandler);

      await expect(bus.emit("test:event", { message: "test" })).resolves.toBeUndefined();
      expect(successHandler).toHaveBeenCalled();
    });
  });

  describe("trackStats", () => {
    it("should track avgDuration without plugins", async () => {
      const bus = createEventBus<TestEvents>({ trackStats: true });

      bus.on("test:event", async () => {
        await new Promise((resolve) => setTimeout(resolve, 15));
      });

      await bus.emit("test:event", { message: "test" });

      const info = bus.getListeners("test:event").get("test:event")?.[0];
      expect(info?.executionCount).toBe(1);
      expect(info?.avgDuration).toBeGreaterThan(0);
    });

    it("records sub-millisecond handler durations when trackStats is enabled", async () => {
      const bus = createEventBus<TestEvents>({ trackStats: true });
      bus.on("test:event", () => {
        // A little synchronous work so the handler takes measurable (sub-ms) time.
        let acc = 0;
        for (let i = 0; i < 10_000; i++) acc += i;
        if (acc < 0) throw new Error("unreachable");
      });

      await bus.emit("test:event", { message: "test" });

      const listeners = bus.getListeners("test:event");
      const infos = [...listeners.values()].flat();
      expect(infos).toHaveLength(1);
      expect(infos[0]!.avgDuration).toBeGreaterThan(0);
    });

    it("should always track executionCount but report avgDuration 0 when disabled", async () => {
      const bus = createEventBus<TestEvents>();

      bus.on("test:event", () => {});

      await bus.emit("test:event", { message: "test" });
      await bus.emit("test:event", { message: "test" });

      const info = bus.getListeners("test:event").get("test:event")?.[0];
      expect(info?.executionCount).toBe(2);
      expect(info?.avgDuration).toBe(0);
    });

    it("should not count failed runs in execution stats", async () => {
      const bus = createEventBus<TestEvents>({ trackStats: true });
      let shouldFail = true;

      bus.on("test:event", () => {
        if (shouldFail) throw new Error("failure");
      });

      await bus.emit("test:event", { message: "test" });
      shouldFail = false;
      await bus.emit("test:event", { message: "test" });

      const info = bus.getListeners("test:event").get("test:event")?.[0];
      expect(info?.executionCount).toBe(1);
    });
  });

  describe("plugins", () => {
    it("should call onInit when EventBus is created", async () => {
      const onInit = vi.fn();
      const plugin: Plugin<TestEvents> = { name: "test", onInit };

      createEventBus<TestEvents>({ plugins: [plugin] });

      // onInit fires asynchronously, give it a tick
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(onInit).toHaveBeenCalledOnce();
    });

    it("should call onSubscribe when a listener is added", async () => {
      const onSubscribe = vi.fn();
      const plugin: Plugin<TestEvents> = { name: "test", onSubscribe };

      const bus = createEventBus<TestEvents>({ plugins: [plugin] });
      bus.on("test:event", () => {});

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(onSubscribe).toHaveBeenCalledOnce();
      expect(onSubscribe).toHaveBeenCalledWith("test:event", expect.any(Symbol));
    });

    it("should call onUnsubscribe when a listener is removed via unsubscribe", async () => {
      const onUnsubscribe = vi.fn();
      const plugin: Plugin<TestEvents> = { name: "test", onUnsubscribe };

      const bus = createEventBus<TestEvents>({ plugins: [plugin] });
      const unsub = bus.on("test:event", () => {});
      unsub();

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(onUnsubscribe).toHaveBeenCalledOnce();
      expect(onUnsubscribe).toHaveBeenCalledWith("test:event", expect.any(Symbol));
    });

    it("should call onUnsubscribe when a listener is removed via off", async () => {
      const onUnsubscribe = vi.fn();
      const plugin: Plugin<TestEvents> = { name: "test", onUnsubscribe };

      const bus = createEventBus<TestEvents>({ plugins: [plugin] });
      bus.on("test:event", () => {});

      const listeners = bus.getListeners("test:event");
      const listenerId = listeners.get("test:event")?.[0]?.id;
      expect(listenerId).toBeDefined();

      bus.off(listenerId!);

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(onUnsubscribe).toHaveBeenCalledOnce();
    });

    it("should call onUnsubscribe for each listener removed via offAll", async () => {
      const onUnsubscribe = vi.fn();
      const plugin: Plugin<TestEvents> = { name: "test", onUnsubscribe };

      const bus = createEventBus<TestEvents>({ plugins: [plugin] });
      bus.on("test:event", () => {});
      bus.on("test:event", () => {});

      bus.offAll("test:event");

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(onUnsubscribe).toHaveBeenCalledTimes(2);
    });

    it("should call onUnsubscribe when a once-listener expires", async () => {
      const onUnsubscribe = vi.fn();
      const plugin: Plugin<TestEvents> = { name: "test", onUnsubscribe };

      const bus = createEventBus<TestEvents>({ plugins: [plugin] });
      bus.once("test:event", () => {});

      await bus.emit("test:event", { message: "test" });

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(onUnsubscribe).toHaveBeenCalledOnce();
      expect(onUnsubscribe).toHaveBeenCalledWith("test:event", expect.any(Symbol));
    });

    it("should call onUnsubscribe only once when unsubscribe is called twice", async () => {
      const onUnsubscribe = vi.fn();
      const plugin: Plugin<TestEvents> = { name: "test", onUnsubscribe };

      const bus = createEventBus<TestEvents>({ plugins: [plugin] });
      const unsub = bus.on("test:event", () => {});
      unsub();
      unsub();

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(onUnsubscribe).toHaveBeenCalledOnce();
    });

    it("should call onBeforeEmit and onAfterEmit around emission", async () => {
      const order: string[] = [];
      const plugin: Plugin<TestEvents> = {
        name: "test",
        onBeforeEmit: () => {
          order.push("before");
        },
        onAfterEmit: () => {
          order.push("after");
        },
      };

      const bus = createEventBus<TestEvents>({ plugins: [plugin] });
      bus.on("test:event", () => {
        order.push("handler");
      });

      await bus.emit("test:event", { message: "test" });

      expect(order).toEqual(["before", "handler", "after"]);
    });

    it("should pass correct arguments to onAfterEmit", async () => {
      const onAfterEmit = vi.fn();
      const plugin: Plugin<TestEvents> = { name: "test", onAfterEmit };

      const bus = createEventBus<TestEvents>({ plugins: [plugin] });
      bus.on("test:event", () => {});
      bus.on("test:event", () => {});

      await bus.emit("test:event", { message: "test" });

      expect(onAfterEmit).toHaveBeenCalledWith(
        "test:event",
        { message: "test" },
        expect.any(Number),
        2,
      );
    });

    it("should call onError when a handler throws", async () => {
      const onError = vi.fn();
      const plugin: Plugin<TestEvents> = { name: "test", onError };

      const bus = createEventBus<TestEvents>({ plugins: [plugin] });
      const thrownError = new Error("handler failed");
      bus.on("test:event", () => {
        throw thrownError;
      });

      await bus.emit("test:event", { message: "test" });

      expect(onError).toHaveBeenCalledWith(
        "test:event",
        { message: "test" },
        thrownError,
        expect.any(Symbol),
      );
    });

    it("should call onError after onAfterEmit", async () => {
      const order: string[] = [];
      const plugin: Plugin<TestEvents> = {
        name: "test",
        onAfterEmit: () => {
          order.push("after");
        },
        onError: () => {
          order.push("error");
        },
      };

      const bus = createEventBus<TestEvents>({ plugins: [plugin] });
      bus.on("test:event", () => {
        throw new Error("failure");
      });

      await bus.emit("test:event", { message: "test" });

      expect(order).toEqual(["after", "error"]);
    });

    it("should call onError when an async handler rejects", async () => {
      const onError = vi.fn();
      const plugin: Plugin<TestEvents> = { name: "test", onError };

      const bus = createEventBus<TestEvents>({ plugins: [plugin] });
      const thrownError = new Error("async handler failed");
      bus.on("test:event", async () => {
        throw thrownError;
      });

      await bus.emit("test:event", { message: "test" });

      expect(onError).toHaveBeenCalledWith(
        "test:event",
        { message: "test" },
        thrownError,
        expect.any(Symbol),
      );
    });

    it("should work with no plugins configured", async () => {
      const bus = createEventBus<TestEvents>();
      let received = false;

      bus.on("test:event", () => {
        received = true;
      });

      await bus.emit("test:event", { message: "test" });

      expect(received).toBe(true);
    });
  });

  describe("mutation during emit", () => {
    it("does not skip a delivery when a handler unsubscribes an earlier sibling", async () => {
      const bus = createEventBus<TestEvents>();
      const order: string[] = [];
      const unsubA = bus.on("test:event", () => {
        order.push("A");
      });
      bus.on("test:event", () => {
        order.push("B");
        unsubA(); // remove already-run A
      });
      bus.on("test:event", () => {
        order.push("C");
      });

      await bus.emit("test:event", { message: "x" });

      expect(order).toEqual(["A", "B", "C"]); // C must not be dropped
    });

    it("does not fire a listener unsubscribed before the loop reaches it", async () => {
      const bus = createEventBus<TestEvents>();
      const order: string[] = [];
      let unsubC = () => {};
      bus.on("test:event", () => {
        order.push("A");
        unsubC();
      });
      bus.on("test:event", () => {
        order.push("B");
      });
      unsubC = bus.on("test:event", () => {
        order.push("C");
      });

      await bus.emit("test:event", { message: "x" });

      expect(order).toEqual(["A", "B"]); // C removed before it ran
    });

    it("does not run a listener added during the emit, and does not loop", async () => {
      const bus = createEventBus<TestEvents>();
      const order: string[] = [];
      let added = false;
      bus.on("test:event", () => {
        order.push("A");
        if (!added) {
          added = true;
          bus.on(
            "test:event",
            () => {
              order.push("NEW");
            },
            { priority: 100 },
          );
        }
      });
      bus.on("test:event", () => {
        order.push("B");
      });

      await bus.emit("test:event", { message: "x" });
      expect(order).toEqual(["A", "B"]); // NEW did not run this emit

      await bus.emit("test:event", { message: "y" });
      expect(order).toContain("NEW"); // NEW runs on the next emit
    });

    it("does not skip a delivery when an async handler unsubscribes an earlier sibling", async () => {
      const bus = createEventBus<TestEvents>();
      const order: string[] = [];
      const unsubA = bus.on("test:event", async () => {
        order.push("A");
      });
      bus.on("test:event", () => {
        order.push("B");
        unsubA();
      });
      bus.on("test:event", () => {
        order.push("C");
      });

      await bus.emit("test:event", { message: "x" });

      expect(order).toEqual(["A", "B", "C"]); // C must not be dropped
    });

    it("stops not-yet-run listeners from firing when a handler calls offAll", async () => {
      const bus = createEventBus<TestEvents>();
      const order: string[] = [];
      bus.on("test:event", () => {
        order.push("A");
        bus.offAll("test:event");
      });
      bus.on("test:event", () => {
        order.push("B");
      });
      bus.on("test:event", () => {
        order.push("C");
      });

      await expect(bus.emit("test:event", { message: "x" })).resolves.toBeUndefined();

      expect(order).toEqual(["A"]); // B and C must not fire
    });
  });
});
