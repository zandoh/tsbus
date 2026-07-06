// Routes messages per inspected tab: content scripts (pages running
// tsbus) on one side, devtools panels on the other.

const tabs = new Map(); // tabId -> { content: Set<Port>, panels: Set<Port> }

// Diagnostics counter, also used by the E2E smoke test.
const stats = { contentConnections: 0, messagesFromPages: 0 };
globalThis.__tsbusStats = stats;

function entry(tabId) {
  let e = tabs.get(tabId);
  if (!e) {
    e = { content: new Set(), panels: new Set() };
    tabs.set(tabId, e);
  }
  return e;
}

function cleanup(tabId) {
  const e = tabs.get(tabId);
  if (e && e.content.size === 0 && e.panels.size === 0) tabs.delete(tabId);
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name === "tsbus-content") {
    const tabId = port.sender?.tab?.id;
    if (tabId === undefined) return;
    const e = entry(tabId);
    e.content.add(port);
    stats.contentConnections += 1;
    port.onMessage.addListener((message) => {
      stats.messagesFromPages += 1;
      for (const panel of e.panels) panel.postMessage(message);
    });
    port.onDisconnect.addListener(() => {
      e.content.delete(port);
      cleanup(tabId);
    });
    return;
  }

  if (port.name === "tsbus-panel") {
    let tabId;
    port.onMessage.addListener((message) => {
      if (message && message.kind === "panel-init") {
        tabId = message.tabId;
        entry(tabId).panels.add(port);
        return;
      }
      if (tabId === undefined) return;
      for (const content of entry(tabId).content) content.postMessage(message);
    });
    port.onDisconnect.addListener(() => {
      if (tabId === undefined) return;
      entry(tabId).panels.delete(port);
      cleanup(tabId);
    });
  }
});
