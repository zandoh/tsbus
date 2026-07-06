// tsbus devtools panel: renders the event stream, listener snapshots,
// and a dispatch/replay console for buses instrumented with
// @zandoh/tsbus/devtools on the inspected page.

const buses = new Map(); // busId -> { name, dispatch, listeners: [] }
const log = []; // { id, busId, time, event, payload, durationMs, handlerCount, depth, kind, tags }
let logIdCounter = 0;
let paused = false;

const els = {
  busFilter: document.getElementById("bus-filter"),
  textFilter: document.getElementById("text-filter"),
  pause: document.getElementById("pause"),
  clear: document.getElementById("clear"),
  exportBtn: document.getElementById("export"),
  importBtn: document.getElementById("import"),
  importFile: document.getElementById("import-file"),
  replay: document.getElementById("replay"),
  logBody: document.getElementById("log-body"),
  empty: document.getElementById("empty"),
  checkAll: document.getElementById("check-all"),
  detail: document.getElementById("detail"),
  detailTitle: document.getElementById("detail-title"),
  detailJson: document.getElementById("detail-json"),
  detailClose: document.getElementById("detail-close"),
  busesList: document.getElementById("buses"),
  listenersBody: document.getElementById("listeners-body"),
  dispatchForm: document.getElementById("dispatch-form"),
  dispatchEvent: document.getElementById("dispatch-event"),
  dispatchPayload: document.getElementById("dispatch-payload"),
  dispatchStatus: document.getElementById("dispatch-status"),
};

/* ---------- connection ---------- */

const port = chrome.runtime.connect({ name: "tsbus-panel" });
port.postMessage({ kind: "panel-init", tabId: chrome.devtools.inspectedWindow.tabId });
port.postMessage({ kind: "sync" });

port.onMessage.addListener((message) => {
  if (!message || !message.kind) return;

  if (message.kind === "hello") {
    const existing = buses.get(message.busId);
    buses.set(message.busId, {
      name: message.name,
      dispatch: existing?.dispatch ?? false,
      listeners: existing?.listeners ?? [],
    });
    renderBuses();
    return;
  }

  if (message.kind === "capabilities") {
    const bus = buses.get(message.busId);
    if (bus) bus.dispatch = message.dispatch;
    else
      buses.set(message.busId, { name: message.busId, dispatch: message.dispatch, listeners: [] });
    renderBuses();
    return;
  }

  if (message.kind === "listeners") {
    const bus = buses.get(message.busId);
    if (bus) bus.listeners = message.listeners;
    renderListeners();
    return;
  }

  if (paused) return;

  if (message.kind === "event") {
    appendEntry({
      kind: "event",
      busId: message.busId,
      time: message.time,
      event: message.event,
      payload: message.payload,
      durationMs: message.durationMs,
      handlerCount: message.handlerCount,
      depth: message.depth,
      tags: message.buffered ? ["buffered"] : [],
    });
    return;
  }

  if (message.kind === "error") {
    appendEntry({
      kind: "error",
      busId: message.busId,
      time: message.time,
      event: message.event,
      payload: message.error,
      tags: ["error"],
    });
  }
});

/* ---------- log rendering ---------- */

function appendEntry(entry) {
  entry.id = ++logIdCounter;
  log.push(entry);
  if (matchesFilters(entry)) {
    els.logBody.appendChild(renderRow(entry));
    els.empty.hidden = true;
    autoScroll();
  }
}

function matchesFilters(entry) {
  const busId = els.busFilter.value;
  if (busId && entry.busId !== busId) return false;
  const text = els.textFilter.value.trim().toLowerCase();
  if (text && !entry.event.toLowerCase().includes(text)) return false;
  return true;
}

function formatTime(ms) {
  const d = new Date(ms);
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

function payloadPreview(payload) {
  try {
    const text = JSON.stringify(payload);
    return text.length > 120 ? `${text.slice(0, 120)}…` : text;
  } catch {
    return String(payload);
  }
}

function renderRow(entry) {
  const tr = document.createElement("tr");
  tr.className = entry.kind === "error" ? "event-row error-row" : "event-row";
  tr.dataset.id = String(entry.id);

  const check = document.createElement("td");
  if (entry.kind === "event") {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.className = "row-check";
    box.addEventListener("click", (e) => e.stopPropagation());
    box.addEventListener("change", updateReplayButton);
    check.appendChild(box);
  }
  tr.appendChild(check);

  const time = document.createElement("td");
  time.className = "col-time";
  time.textContent = formatTime(entry.time);
  tr.appendChild(time);

  const event = document.createElement("td");
  event.className = "event-cell";
  if (entry.depth > 0) {
    const pad = document.createElement("span");
    pad.className = "depth-pad";
    pad.textContent = `${"›".repeat(entry.depth)} `;
    event.appendChild(pad);
  }
  event.appendChild(
    document.createTextNode(entry.kind === "error" ? `⚠ ${entry.event}` : entry.event),
  );
  tr.appendChild(event);

  const payload = document.createElement("td");
  payload.className = "payload-cell";
  payload.textContent =
    entry.kind === "error" ? entry.payload.message : payloadPreview(entry.payload);
  tr.appendChild(payload);

  const handlers = document.createElement("td");
  handlers.className = "col-num";
  handlers.textContent = entry.kind === "event" ? String(entry.handlerCount) : "";
  tr.appendChild(handlers);

  const duration = document.createElement("td");
  duration.className = "col-num";
  duration.textContent = entry.kind === "event" ? entry.durationMs.toFixed(1) : "";
  tr.appendChild(duration);

  const status = document.createElement("td");
  for (const tag of statusTags(entry)) {
    const span = document.createElement("span");
    span.className = `tag tag-${tag.type}`;
    span.textContent = tag.label;
    status.appendChild(span);
    status.appendChild(document.createTextNode(" "));
  }
  tr.appendChild(status);

  tr.addEventListener("click", () => showDetail(entry, tr));
  return tr;
}

function statusTags(entry) {
  const tags = [];
  if (entry.kind === "error") {
    tags.push({ type: "error", label: "ERROR" });
  } else if (entry.handlerCount === 0) {
    tags.push({ type: "none", label: "NO LISTENERS" });
  } else {
    tags.push({ type: "ok", label: "OK" });
  }
  if (entry.tags.includes("buffered")) tags.push({ type: "buffered", label: "BUFFERED" });
  if (entry.tags.includes("imported")) tags.push({ type: "imported", label: "IMPORTED" });
  return tags;
}

function rerenderLog() {
  els.logBody.textContent = "";
  const visible = log.filter(matchesFilters);
  for (const entry of visible) els.logBody.appendChild(renderRow(entry));
  els.empty.hidden = log.length > 0;
  updateReplayButton();
}

function autoScroll() {
  const wrap = els.logBody.closest(".table-wrap");
  wrap.scrollTop = wrap.scrollHeight;
}

/* ---------- detail drawer ---------- */

function showDetail(entry, tr) {
  for (const row of els.logBody.querySelectorAll("tr.selected")) row.classList.remove("selected");
  tr.classList.add("selected");
  const busName = buses.get(entry.busId)?.name ?? entry.busId;
  els.detailTitle.textContent = `${entry.event} — ${busName} — ${formatTime(entry.time)}`;
  els.detailJson.textContent = JSON.stringify(entry.payload, null, 2);
  els.detail.hidden = false;
  if (entry.kind === "event") {
    els.dispatchEvent.value = entry.event;
    els.dispatchPayload.value = JSON.stringify(entry.payload, null, 2);
  }
}

els.detailClose.addEventListener("click", () => {
  els.detail.hidden = true;
  for (const row of els.logBody.querySelectorAll("tr.selected")) row.classList.remove("selected");
});

/* ---------- sidebar ---------- */

function renderBuses() {
  els.busesList.textContent = "";
  const previous = els.busFilter.value;
  els.busFilter.textContent = "";
  const all = document.createElement("option");
  all.value = "";
  all.textContent = "All buses";
  els.busFilter.appendChild(all);

  for (const [busId, bus] of buses) {
    const li = document.createElement("li");
    const dot = document.createElement("span");
    dot.className = bus.dispatch ? "bus-dot" : "bus-dot watch-only";
    dot.textContent = "●";
    dot.title = bus.dispatch ? "connected — dispatch enabled" : "watch-only (connect() not called)";
    li.appendChild(dot);
    li.appendChild(document.createTextNode(` ${bus.name} `));
    const id = document.createElement("span");
    id.className = "bus-id";
    id.textContent = busId;
    li.appendChild(id);
    els.busesList.appendChild(li);

    const option = document.createElement("option");
    option.value = busId;
    option.textContent = bus.name;
    els.busFilter.appendChild(option);
  }
  els.busFilter.value = [...buses.keys()].includes(previous) ? previous : "";
  renderListeners();
}

function renderListeners() {
  els.listenersBody.textContent = "";
  const busId = els.busFilter.value;
  const shown = busId ? [busId] : [...buses.keys()];
  for (const id of shown) {
    const bus = buses.get(id);
    if (!bus) continue;
    for (const listener of bus.listeners) {
      const tr = document.createElement("tr");
      const pattern = document.createElement("td");
      pattern.textContent = listener.pattern;
      if (listener.once) {
        const mark = document.createElement("span");
        mark.className = "once-mark";
        mark.textContent = " ¹";
        mark.title = "once listener";
        pattern.appendChild(mark);
      }
      tr.appendChild(pattern);
      for (const value of [
        String(listener.priority),
        String(listener.executionCount),
        listener.avgDuration ? listener.avgDuration.toFixed(1) : "—",
      ]) {
        const td = document.createElement("td");
        td.className = "col-num";
        td.textContent = value;
        tr.appendChild(td);
      }
      els.listenersBody.appendChild(tr);
    }
  }
}

/* ---------- toolbar actions ---------- */

els.busFilter.addEventListener("change", () => {
  rerenderLog();
  renderListeners();
});
els.textFilter.addEventListener("input", rerenderLog);

els.pause.addEventListener("click", () => {
  paused = !paused;
  els.pause.textContent = paused ? "▶ Resume" : "⏸ Pause";
  els.pause.classList.toggle("active", paused);
});

els.clear.addEventListener("click", () => {
  log.length = 0;
  els.detail.hidden = true;
  rerenderLog();
});

els.checkAll.addEventListener("change", () => {
  for (const box of els.logBody.querySelectorAll(".row-check")) {
    box.checked = els.checkAll.checked;
  }
  updateReplayButton();
});

/* ---------- export / import ---------- */

els.exportBtn.addEventListener("click", () => {
  const payload = {
    exportedAt: new Date().toISOString(),
    buses: Object.fromEntries([...buses].map(([id, b]) => [id, b.name])),
    log,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `tsbus-log-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});

els.importBtn.addEventListener("click", () => els.importFile.click());
els.importFile.addEventListener("change", async () => {
  const file = els.importFile.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    for (const entry of data.log ?? []) {
      if (!entry.event) continue;
      appendEntry({ ...entry, tags: [...(entry.tags ?? []), "imported"] });
    }
  } catch (error) {
    els.dispatchStatus.textContent = `import failed: ${error.message}`;
    els.dispatchStatus.classList.add("err");
  }
  els.importFile.value = "";
});

/* ---------- dispatch & replay ---------- */

function firstDispatchableBus() {
  const selected = els.busFilter.value;
  if (selected && buses.get(selected)?.dispatch) return selected;
  for (const [id, bus] of buses) if (bus.dispatch) return id;
  return null;
}

function setDispatchStatus(text, isError) {
  els.dispatchStatus.textContent = text;
  els.dispatchStatus.classList.toggle("err", Boolean(isError));
}

els.dispatchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const busId = firstDispatchableBus();
  if (!busId) {
    setDispatchStatus("no connected bus — call devtools.connect(bus)", true);
    return;
  }
  let payload;
  try {
    payload = els.dispatchPayload.value.trim() ? JSON.parse(els.dispatchPayload.value) : {};
  } catch (error) {
    setDispatchStatus(`payload is not valid JSON: ${error.message}`, true);
    return;
  }
  port.postMessage({ kind: "dispatch", busId, event: els.dispatchEvent.value.trim(), payload });
  setDispatchStatus(`dispatched to ${buses.get(busId).name}`, false);
});

function checkedEntries() {
  const ids = new Set(
    [...els.logBody.querySelectorAll(".row-check:checked")].map((box) =>
      Number(box.closest("tr").dataset.id),
    ),
  );
  return log.filter((entry) => ids.has(entry.id));
}

function updateReplayButton() {
  const count = checkedEntries().length;
  els.replay.textContent = `▶ Replay (${count})`;
  els.replay.disabled = count === 0;
}

els.replay.addEventListener("click", async () => {
  const entries = checkedEntries();
  els.replay.disabled = true;
  for (const entry of entries) {
    const busId = buses.get(entry.busId)?.dispatch ? entry.busId : firstDispatchableBus();
    if (!busId) {
      setDispatchStatus("no connected bus to replay onto", true);
      break;
    }
    port.postMessage({ kind: "dispatch", busId, event: entry.event, payload: entry.payload });
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  setDispatchStatus(`replayed ${entries.length} event(s)`, false);
  updateReplayButton();
});
