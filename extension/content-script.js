// Relay between the inspected page and the extension background router.
// Page -> extension: window messages posted by @zandoh/tsbus/devtools.
// Extension -> page: panel messages (sync, dispatch) re-posted to window.

const PAGE_SOURCE = "tsbus-devtools-page";
const PANEL_SOURCE = "tsbus-devtools-panel";

let port = null;

function ensurePort() {
  if (port) return port;
  port = chrome.runtime.connect({ name: "tsbus-content" });
  port.onMessage.addListener((message) => {
    window.postMessage({ source: PANEL_SOURCE, message }, "*");
  });
  port.onDisconnect.addListener(() => {
    port = null;
  });
  return port;
}

window.addEventListener("message", (e) => {
  if (e.source !== window) return;
  const data = e.data;
  if (!data || data.source !== PAGE_SOURCE || !data.message) return;
  try {
    ensurePort().postMessage(data.message);
  } catch {
    port = null;
  }
});
