chrome.action.onClicked.addListener(async (tab) => {
  if (tab.id == null) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "senja-show" });
  } catch {
    await chrome.action.setBadgeText({ tabId: tab.id, text: "—" });
    await chrome.action.setTitle({
      tabId: tab.id,
      title: "Floaty: muat ulang tab video terlebih dahulu",
    });
  }
});

// While a PiP window is open, the Windows helper reports global shortcuts through this connection.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "senja-pip" || port.sender?.id !== chrome.runtime.id) return;
  let native;
  try {
    native = chrome.runtime.connectNative("app.pipsenja.fullscreen");
  } catch {
    port.disconnect();
    return;
  }
  native.onMessage.addListener((message) => port.postMessage(message));
  native.onDisconnect.addListener(() => {
    void chrome.runtime.lastError;
    port.disconnect();
  });
  port.onDisconnect.addListener(() => native.disconnect());
  native.postMessage({ action: "listen" });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || typeof message?.type !== "string") return;
  const action = {
    "senja-fullscreen": "toggle",
    "senja-clean-frame": "clean",
    "senja-minimize": "minimize",
    "senja-wake": "wake",
    "senja-aspect": "aspect",
    "senja-resize": "resize",
    "senja-drag": "drag",
    "senja-grow": "grow",
    "senja-corner": "corner",
    "senja-opacity": "opacity",
  }[message.type];
  if (action && typeof action === "string") {
    const request = { action };
    if (action === "aspect" || action === "resize") {
      const { width, height } = message;
      if (![width, height].every((size) => Number.isInteger(size) && size > 0 && size <= 16384)) {
        sendResponse({ ok: false });
        return;
      }
      Object.assign(request, { width, height });
    }
    if (action === "drag") {
      const { x, y } = message;
      if (![x, y].every((point) => Number.isInteger(point) && Math.abs(point) <= 199999)) {
        sendResponse({ ok: false });
        return;
      }
      Object.assign(request, { x, y });
    }
    if (action === "corner") {
      const { corner } = message;
      if (![0, 1, 2, 3].includes(corner)) {
        sendResponse({ ok: false });
        return;
      }
      Object.assign(request, { corner });
    }
    if (action === "opacity") {
      const { percent, through } = message;
      if (!Number.isInteger(percent) || percent < 20 || percent > 100) {
        sendResponse({ ok: false });
        return;
      }
      Object.assign(request, { percent, through: through ? 1 : 0 });
    }
    if (action === "grow") {
      // Key order matters: the helper matches this exact JSON shape.
      const { x, y, edge, width, height } = message;
      if (![x, y].every((point) => Number.isInteger(point) && Math.abs(point) <= 199999) ||
          !Number.isInteger(edge) || edge < 1 || edge > 15 ||
          ![width, height].every((size) => Number.isInteger(size) && size > 0 && size <= 16384)) {
        sendResponse({ ok: false });
        return;
      }
      Object.assign(request, { x, y, edge, width, height });
    }
    try {
      chrome.runtime.sendNativeMessage("app.pipsenja.fullscreen", request, (result) => {
        const error = chrome.runtime.lastError;
        sendResponse({ ok: !error && result?.ok === true,
          reason: error ? "host-unavailable" : result?.ok === true ? undefined : "helper-unavailable" });
      });
    } catch {
      sendResponse({ ok: false, reason: "host-unavailable" });
    }
    return true;
  }
  if (message.type === "senja-options") {
    if (message.section === "riwayat") chrome.tabs.create({ url: chrome.runtime.getURL("options.html#riwayat") }).catch(() => {});
    else chrome.runtime.openOptionsPage().catch(() => {});
    return;
  }
  if (!sender.tab) return;
  // An embedded player asks the top page of its own tab to open the PiP window.
  if (message.type === "senja-frame-open" && sender.frameId !== 0) {
    chrome.tabs.sendMessage(sender.tab.id, { type: "senja-bridge-open", token: message.token, state: message.state },
      { frameId: 0 }).then((reply) => sendResponse({ ok: reply?.ok === true }), () => sendResponse({ ok: false }));
    return true;
  }
  if (message.type === "senja-open-embedded") {
    chrome.tabs.sendMessage(sender.tab.id, { type: "senja-open-embedded" }).catch(() => {});
  }
  if (message.type === "senja-clear") {
    chrome.action.setBadgeText({ tabId: sender.tab.id, text: "" }).catch(() => {});
    chrome.action.setTitle({ tabId: sender.tab.id, title: "Floaty" }).catch(() => {});
  }
  if (message.type === "senja-return") {
    chrome.tabs.update(sender.tab.id, { active: true }).catch(() => {});
    chrome.windows.update(sender.tab.windowId, { focused: true }).catch(() => {});
  }
});
