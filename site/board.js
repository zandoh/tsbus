// The hero departure board — powered by tsbus itself.
// A real bus instance emits "transit:departure" events on a schedule;
// a listener renders each one as a row on the board.

import { createEventBus } from "./tsbus.js";

const SCHEDULE = [
  { route: "A", event: "user:login", status: "ON TIME" },
  { route: "A", event: "user:*", status: "ON TIME" },
  { route: "B", event: "cart:checkout", status: "EXPRESS" },
  { route: "B", event: "order:shipped", status: "ON TIME" },
  { route: "C", event: "plugin:onAfterEmit", status: "ON TIME" },
  { route: "D", event: "stats:tracked", status: "ON TIME" },
  { route: "A", event: "app:init", status: "BOARDING" },
  { route: "B", event: "payment:failed", status: "RE-ROUTED" },
];

const body = document.getElementById("board-body");
const MAX_ROWS = 6;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const bus = createEventBus({
  onError: (event, _payload, error) => console.error(`board: ${event} failed`, error),
});

bus.on("transit:departure", ({ route, event, status }) => {
  const now = new Date();
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

  const tr = document.createElement("tr");
  tr.className = "arriving";
  for (const cell of [time, route, event, status]) {
    const td = document.createElement("td");
    td.textContent = cell;
    tr.appendChild(td);
  }
  body.prepend(tr);
  setTimeout(() => tr.classList.remove("arriving"), 900);

  while (body.rows.length > MAX_ROWS) {
    body.deleteRow(body.rows.length - 1);
  }
});

let i = 0;
async function depart() {
  await bus.emit("transit:departure", SCHEDULE[i % SCHEDULE.length]);
  i += 1;
}

if (reducedMotion) {
  // Static board: render the schedule once, no interval.
  for (let n = 0; n < MAX_ROWS; n += 1) depart();
} else {
  depart();
  depart();
  setInterval(depart, 2600);
}
