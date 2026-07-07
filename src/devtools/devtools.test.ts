import { beforeEach, describe, expect, it } from "vitest";
import { createEventBus } from "../eventbus/eventbus";
import { createDevtoolsPlugin, sanitizePayload } from "./devtools";
import type { DevtoolsMessage, DevtoolsTransport, PanelMessage } from "./devtools.types";

interface TestEvents extends Record<string, unknown> {
  "user:login": { id: string };
  "user:logout": { id: string };
  "app:init": Record<string, never>;
}

function createFakeTransport() {
  const sent: DevtoolsMessage[] = [];
  const listeners = new Set<(message: PanelMessage) => void>();
  const transport: DevtoolsTransport = {
    send: (message) => {
      sent.push(message);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const fromPanel = (message: PanelMessage): void => {
    for (const listener of listeners) listener(message);
  };
  return { transport, sent, fromPanel, listeners };
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

const ofKind = <K extends DevtoolsMessage["kind"]>(
  sent: DevtoolsMessage[],
  kind: K,
): Extract<DevtoolsMessage, { kind: K }>[] =>
  sent.filter((m): m is Extract<DevtoolsMessage, { kind: K }> => m.kind === kind);

describe("createDevtoolsPlugin", () => {
  let fake: ReturnType<typeof createFakeTransport>;

  beforeEach(() => {
    fake = createFakeTransport();
  });

  it("announces the bus on init", async () => {
    const devtools = createDevtoolsPlugin<TestEvents>({
      name: "test-bus",
      transport: fake.transport,
    });
    createEventBus<TestEvents>({ plugins: [devtools.plugin] });
    await flush();

    const hellos = ofKind(fake.sent, "hello");
    expect(hellos).toHaveLength(1);
    expect(hellos[0]?.name).toBe("test-bus");
    expect(hellos[0]?.busId).toMatch(/^bus-\d+/);
  });

  it("reports emitted events with payload, handler count, and duration", async () => {
    const devtools = createDevtoolsPlugin<TestEvents>({ transport: fake.transport });
    const bus = createEventBus<TestEvents>({ plugins: [devtools.plugin] });
    bus.on("user:login", () => undefined);

    await bus.emit("user:login", { id: "42" });
    await flush();

    const events = ofKind(fake.sent, "event");
    expect(events).toHaveLength(1);
    expect(events[0]?.event).toBe("user:login");
    expect(events[0]?.payload).toEqual({ id: "42" });
    expect(events[0]?.handlerCount).toBe(1);
    expect(events[0]?.durationMs).toBeGreaterThanOrEqual(0);
    expect(events[0]?.seq).toBe(1);
  });

  it("measures duration itself even without trackStats", async () => {
    const devtools = createDevtoolsPlugin<TestEvents>({ transport: fake.transport });
    const bus = createEventBus<TestEvents>({ plugins: [devtools.plugin] });
    bus.on("user:login", async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
    });

    await bus.emit("user:login", { id: "42" });
    await flush();

    const [event] = ofKind(fake.sent, "event");
    expect(event?.durationMs).toBeGreaterThanOrEqual(15);
  });

  it("reports events emitted with no listeners (handlerCount 0)", async () => {
    const devtools = createDevtoolsPlugin<TestEvents>({ transport: fake.transport });
    const bus = createEventBus<TestEvents>({ plugins: [devtools.plugin] });

    await bus.emit("app:init", {});
    await flush();

    const [event] = ofKind(fake.sent, "event");
    expect(event?.handlerCount).toBe(0);
  });

  it("reports handler errors without breaking the emit", async () => {
    const devtools = createDevtoolsPlugin<TestEvents>({ transport: fake.transport });
    const bus = createEventBus<TestEvents>({ plugins: [devtools.plugin] });
    const order: string[] = [];
    bus.on("user:login", () => {
      throw new Error("cord snapped");
    });
    bus.on("user:login", () => {
      order.push("second");
    });

    await bus.emit("user:login", { id: "42" });
    await flush();

    expect(order).toEqual(["second"]);
    const errors = ofKind(fake.sent, "error");
    expect(errors).toHaveLength(1);
    expect(errors[0]?.error.message).toBe("cord snapped");
    expect(errors[0]?.event).toBe("user:login");
  });

  it("dispatches events from the panel after connect", async () => {
    const devtools = createDevtoolsPlugin<TestEvents>({ transport: fake.transport });
    const bus = devtools.connect(createEventBus<TestEvents>({ plugins: [devtools.plugin] }));
    const received: unknown[] = [];
    bus.on("user:login", (payload) => {
      received.push(payload);
    });
    await flush();

    const busId = ofKind(fake.sent, "hello")[0]?.busId ?? "";
    expect(busId).not.toBe("");
    fake.fromPanel({ kind: "dispatch", busId, event: "user:login", payload: { id: "panel" } });
    await flush();

    expect(received).toEqual([{ id: "panel" }]);
  });

  it("ignores dispatches addressed to another bus", async () => {
    const devtools = createDevtoolsPlugin<TestEvents>({ transport: fake.transport });
    const bus = devtools.connect(createEventBus<TestEvents>({ plugins: [devtools.plugin] }));
    const received: unknown[] = [];
    bus.on("user:login", (payload) => {
      received.push(payload);
    });
    await flush();

    fake.fromPanel({ kind: "dispatch", busId: "bus-999-zzz", event: "user:login", payload: {} });
    await flush();

    expect(received).toEqual([]);
  });

  it("replays buffered events on sync so late-opened panels catch up", async () => {
    const devtools = createDevtoolsPlugin<TestEvents>({ transport: fake.transport });
    const bus = createEventBus<TestEvents>({ plugins: [devtools.plugin] });
    await bus.emit("app:init", {});
    await bus.emit("user:login", { id: "1" });
    await flush();
    fake.sent.length = 0;

    fake.fromPanel({ kind: "sync" });
    await flush();

    expect(ofKind(fake.sent, "hello")).toHaveLength(1);
    const buffered = ofKind(fake.sent, "event");
    expect(buffered).toHaveLength(2);
    expect(buffered.every((e) => e.buffered)).toBe(true);
    expect(buffered.map((e) => e.event)).toEqual(["app:init", "user:login"]);
  });

  it("caps the replay buffer at maxBufferedEvents", async () => {
    const devtools = createDevtoolsPlugin<TestEvents>({
      transport: fake.transport,
      maxBufferedEvents: 2,
    });
    const bus = createEventBus<TestEvents>({ plugins: [devtools.plugin] });
    await bus.emit("app:init", {});
    await bus.emit("user:login", { id: "1" });
    await bus.emit("user:logout", { id: "1" });
    await flush();
    fake.sent.length = 0;

    fake.fromPanel({ kind: "sync" });
    await flush();

    expect(ofKind(fake.sent, "event").map((e) => e.event)).toEqual(["user:login", "user:logout"]);
  });

  it("sends listener snapshots after connect as listeners come and go", async () => {
    const devtools = createDevtoolsPlugin<TestEvents>({ transport: fake.transport });
    const bus = devtools.connect(createEventBus<TestEvents>({ plugins: [devtools.plugin] }));

    const unsubscribe = bus.on("user:login", () => undefined, { priority: 7 });
    await flush();

    const snapshots = ofKind(fake.sent, "listeners");
    const latest = snapshots.at(-1);
    expect(latest?.listeners).toHaveLength(1);
    expect(latest?.listeners[0]).toMatchObject({ pattern: "user:login", priority: 7, once: false });

    unsubscribe();
    await flush();

    const after = ofKind(fake.sent, "listeners");
    expect(after.at(-1)?.listeners).toHaveLength(0);
  });

  it("reports subscribe and unsubscribe activity, including once expiry", async () => {
    const devtools = createDevtoolsPlugin<TestEvents>({ transport: fake.transport });
    const bus = createEventBus<TestEvents>({ plugins: [devtools.plugin] });

    bus.once("app:init", () => undefined);
    await bus.emit("app:init", {});
    await flush();

    expect(ofKind(fake.sent, "subscribe")).toHaveLength(1);
    expect(ofKind(fake.sent, "unsubscribe")).toHaveLength(1);
  });

  it("tags nested emits with their depth", async () => {
    const devtools = createDevtoolsPlugin<TestEvents>({ transport: fake.transport });
    const bus = createEventBus<TestEvents>({ plugins: [devtools.plugin] });
    bus.on("user:login", async () => {
      await bus.emit("user:logout", { id: "1" });
    });

    await bus.emit("user:login", { id: "1" });
    await flush();

    const events = ofKind(fake.sent, "event");
    const logout = events.find((e) => e.event === "user:logout");
    const login = events.find((e) => e.event === "user:login");
    expect(logout?.depth).toBe(1);
    expect(login?.depth).toBe(0);
  });

  it("attributes duration to the right emit for concurrent same-event emits", async () => {
    const devtools = createDevtoolsPlugin<TestEvents>({ transport: fake.transport });
    const bus = createEventBus<TestEvents>({ plugins: [devtools.plugin] });

    bus.on("user:login", async (p) => {
      await new Promise((resolve) => setTimeout(resolve, p.id === "first" ? 40 : 90));
    });

    // "first" starts, and while it is still in flight "second" starts too.
    // "first" then resolves before "second" — the exact scenario an
    // event-name-only LIFO scan gets wrong: at the moment "first" resolves,
    // "second" (pushed later, still pending) sits on top of the pending
    // stack, so a name-only scan would hand "first" the later start time
    // that belongs to "second", shrinking its reported duration.
    const first = bus.emit("user:login", { id: "first" });
    await new Promise((resolve) => setTimeout(resolve, 15));
    const second = bus.emit("user:login", { id: "second" });
    await Promise.all([first, second]);
    await flush();

    const events = ofKind(fake.sent, "event").filter((e) => e.event === "user:login");
    expect(events).toHaveLength(2);
    const byId = (id: string) => events.find((e) => (e.payload as { id?: string }).id === id)!;
    // "first" ran for ~40ms from its own start. If it were wrongly matched to
    // "second"'s later start (pushed ~15ms in), its reported duration would
    // collapse to ~25ms. Assert it reflects its true ~40ms lifetime.
    expect(byId("first").durationMs).toBeGreaterThanOrEqual(32);
  });

  it("is inert in non-browser environments without a transport", async () => {
    const devtools = createDevtoolsPlugin<TestEvents>();
    const bus = devtools.connect(createEventBus<TestEvents>({ plugins: [devtools.plugin] }));
    bus.on("user:login", () => undefined);

    await expect(bus.emit("user:login", { id: "42" })).resolves.toBeUndefined();
    devtools.disconnect();
  });

  it("stops listening to the panel after disconnect", async () => {
    const devtools = createDevtoolsPlugin<TestEvents>({ transport: fake.transport });
    devtools.connect(createEventBus<TestEvents>({ plugins: [devtools.plugin] }));
    await flush();

    expect(fake.listeners.size).toBe(1);
    devtools.disconnect();
    expect(fake.listeners.size).toBe(0);
  });
});

describe("sanitizePayload", () => {
  it("passes through JSON-safe values and truncates long strings", () => {
    expect(sanitizePayload({ a: 1, b: [true, null] })).toEqual({ a: 1, b: [true, null] });
    const long = "x".repeat(600);
    expect((sanitizePayload(long) as string).length).toBe(501);
  });

  it("survives circular references", () => {
    const obj: Record<string, unknown> = { name: "loop" };
    obj.self = obj;
    expect(sanitizePayload(obj)).toEqual({ name: "loop", self: "[circular]" });
  });

  it("serializes exotic values", () => {
    const result = sanitizePayload({
      fn: () => undefined,
      big: 10n,
      sym: Symbol("s"),
      date: new Date("2026-01-01T00:00:00Z"),
      map: new Map([["k", "v"]]),
      set: new Set([1]),
      err: new TypeError("bad"),
    }) as Record<string, unknown>;

    expect(result.fn).toContain("[function");
    expect(result.big).toBe("10n");
    expect(result.sym).toBe("Symbol(s)");
    expect(result.date).toBe("2026-01-01T00:00:00.000Z");
    expect(result.map).toEqual({ "[Map]": [["k", "v"]] });
    expect(result.set).toEqual({ "[Set]": [1] });
    expect(result.err).toEqual({ name: "TypeError", message: "bad" });
  });

  it("caps depth and collection sizes", () => {
    const deep = { a: { b: { c: { d: { e: { f: 1 } } } } } };
    const result = sanitizePayload(deep) as Record<string, never>;
    expect(JSON.stringify(result)).toContain("{…}");

    const wide = sanitizePayload(Array.from({ length: 60 }, (_, i) => i)) as unknown[];
    expect(wide).toHaveLength(51);
    expect(wide[50]).toBe("[+10 more]");
  });
});
