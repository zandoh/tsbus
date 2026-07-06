// tsbus playground: user code is compiled into a Blob module with the
// "@zandoh/tsbus" import rewritten to the local bundle, then dynamically
// imported. Console output is mirrored onto the departure board panel.

const PRESETS = {
  quickstart: `import { createEventBus } from "@zandoh/tsbus";

const bus = createEventBus();

bus.on("user:login", (payload) => {
  console.log("Welcome aboard,", payload.email);
});

bus.once("app:init", () => {
  console.log("Engine started (this listener rides only once)");
});

await bus.emit("app:init", {});
await bus.emit("app:init", {}); // once-listener already got off
await bus.emit("user:login", { id: "42", email: "rosa@transit.dev" });
`,

  wildcards: `import { createEventBus } from "@zandoh/tsbus";

const bus = createEventBus();

// "user:*" matches every event that starts with "user:" —
// including nested ones like user:profile:update.
bus.onPattern("user:*", (payload) => {
  console.log("user route:", JSON.stringify(payload));
});

// A bare "*" flags down every bus on the network.
bus.onPattern("*", () => {
  console.log("  …seen by the network-wide inspector");
});

await bus.emit("user:login", { id: "1" });
await bus.emit("user:profile:update", { id: "1", name: "Rosa" });
await bus.emit("cart:checkout", { total: 9.5 }); // only "*" sees this
`,

  priority: `import { createEventBus } from "@zandoh/tsbus";

const bus = createEventBus();

// Handlers run sequentially: higher priority boards first,
// FIFO within the same priority.
bus.on("door:open", () => console.log("3. regular passenger (priority 0)"));
bus.on("door:open", () => console.log("1. express pass (priority 10)"), { priority: 10 });
bus.on("door:open", () => console.log("2. senior boarding (priority 5)"), { priority: 5 });
bus.on("door:open", () => console.log("4. also priority 0 — FIFO keeps order"));

await bus.emit("door:open", {});
`,

  plugin: `import { createEventBus } from "@zandoh/tsbus";

// A plugin observes the bus lifecycle without touching handlers.
const departureBoard = {
  name: "departure-board",
  onBeforeEmit: (event) => console.log(\`🚌 \${String(event)} — now boarding\`),
  onAfterEmit: (event, _payload, duration, handlerCount) =>
    console.log(
      \`🏁 \${String(event)} — departed with \${handlerCount} passenger(s) in \${duration.toFixed(1)}ms\`,
    ),
  onError: (event, _payload, error) =>
    console.error(\`⚠️ \${String(event)} — service disruption:\`, error.message),
};

// trackStats gives onAfterEmit a real duration reading
const bus = createEventBus({ plugins: [departureBoard], trackStats: true });

bus.on("route:66", async () => {
  await new Promise((r) => setTimeout(r, 40)); // scenic detour
  console.log("   passenger enjoyed the ride");
});

await bus.emit("route:66", { destination: "Chicago" });
`,

  errors: `import { createEventBus } from "@zandoh/tsbus";

const bus = createEventBus({
  onError: (event, _payload, error, listenerId) => {
    console.warn(\`caught: "\${event}" handler failed — \${error.message}\`);
  },
});

bus.on("stop:request", () => {
  throw new Error("cord snapped");
});

bus.on("stop:request", () => {
  console.log("second handler still runs — the bus doesn't crash");
});

// emit() never rejects because of a handler:
await bus.emit("stop:request", {});
console.log("trip completed ✔");
`,
};

const editor = document.getElementById("editor");
const consoleEl = document.getElementById("console");
const presetSelect = document.getElementById("preset");
const runBtn = document.getElementById("run");
const resetBtn = document.getElementById("reset");

const TSBUS_URL = new URL("./tsbus.js", import.meta.url).href;

function write(kind, args) {
  const div = document.createElement("div");
  div.className = `log-${kind}`;
  div.textContent = args
    .map((a) => {
      if (typeof a === "string") return a;
      if (a instanceof Error) return `${a.name}: ${a.message}`;
      try {
        return JSON.stringify(a);
      } catch {
        return String(a);
      }
    })
    .join(" ");
  consoleEl.appendChild(div);
  consoleEl.scrollTop = consoleEl.scrollHeight;
}

// Mirror console output to the board while preserving devtools logging.
for (const kind of ["log", "info", "warn", "error"]) {
  const original = console[kind].bind(console);
  console[kind] = (...args) => {
    original(...args);
    write(kind === "log" ? "log" : kind, args);
  };
}

window.addEventListener("unhandledrejection", (e) => {
  write("error", [`Unhandled rejection: ${e.reason?.message ?? e.reason}`]);
});

function loadPreset(name) {
  editor.value = PRESETS[name] ?? PRESETS.quickstart;
}

async function run() {
  consoleEl.textContent = "";
  write("sys", ["— departing… —"]);

  const code = editor.value.replaceAll(/from\s+["']@zandoh\/tsbus["']/g, `from "${TSBUS_URL}"`);
  const blob = new Blob([code], { type: "text/javascript" });
  const url = URL.createObjectURL(blob);
  try {
    await import(url);
    write("sys", ["— end of the line. —"]);
  } catch (error) {
    write("error", [error]);
  } finally {
    URL.revokeObjectURL(url);
  }
}

presetSelect.addEventListener("change", () => {
  loadPreset(presetSelect.value);
});
runBtn.addEventListener("click", run);
resetBtn.addEventListener("click", () => {
  loadPreset(presetSelect.value);
  consoleEl.textContent = "";
  write("sys", ["— board idle. Press Depart to run. —"]);
});

// Deep link: /playground.html#plugin selects the plugin route.
const hash = location.hash.slice(1);
if (hash && PRESETS[hash]) presetSelect.value = hash;
loadPreset(presetSelect.value);
