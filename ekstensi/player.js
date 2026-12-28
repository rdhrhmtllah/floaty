(() => {
  const icons = {
    pip: '<path d="M20.5 10V7.5a3 3 0 0 0-3-3h-11a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3H10"/><rect x="13" y="13" width="8.5" height="6.5" rx="2" fill="currentColor" stroke="none"/>',
    back: '<path d="M9 7 4 12l5 5M4 12h11a5 5 0 0 1 5 5"/>',
    close: '<path d="m7 7 10 10M17 7 7 17"/>',
    minimize: '<path d="M6 12h12"/>',
    resize: '<path d="M21 9A12 12 0 0 1 9 21" stroke-width="2.4"/>',
    fullscreen: '<path d="M14 5h5v5M10 19H5v-5"/>',
    previousShort: '<path d="m6 14.5 6-6 6 6"/>',
    nextShort: '<path d="m6 9.5 6 6 6-6"/>',
    play: '<path d="M9 6.5v11l8.5-5.5z" fill="currentColor"/>',
    pause: '<path d="M8 6.5h2.6v11H8zM13.4 6.5H16v11h-2.6z" fill="currentColor" stroke-width="1.4"/>',
    volume: '<path d="M4 10v4h3.5L12 18V6L7.5 10zM15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10"/>',
    mute: '<path d="M4 10v4h3.5L12 18V6L7.5 10zM16 10l4 4M20 10l-4 4"/>',
    settings: '<path d="M4 8h8M18 8h2M4 16h2M12 16h8M12.4 8a2.6 2.6 0 1 0 5.2 0 2.6 2.6 0 1 0-5.2 0M6.4 16a2.6 2.6 0 1 0 5.2 0 2.6 2.6 0 1 0-5.2 0"/>',
    like: '<path d="M12 20s-7.5-4.7-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.3 12 20 12 20z"/>',
    save: '<path d="M7 4.5h10a1 1 0 0 1 1 1v14l-6-4-6 4v-14a1 1 0 0 1 1-1z"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    autoScroll: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M7 19.5h10"/>',
    nextEpisode: '<path d="M5 5v14l10-7z" fill="currentColor" stroke="none"/><path d="M18.5 5v14"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><path d="M12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6"/>',
    captions: '<rect x="3" y="5.5" width="18" height="13" rx="3.5"/><path d="M7 14.5h5M15 14.5h2M7 11h2M12 11h5"/>',
  };
  // Seek icons carry the step length (5, 10 or 15) inside the arrow.
  const seekDigits = {
    5: '<path d="M13 11h-2v2h1a1.5 1.5 0 0 1 0 3h-1" stroke-width="1"/>',
    10: '<path d="m9 12 1-1v5m3-4a1 1 0 0 1 2 0v3a1 1 0 0 1-2 0z" stroke-width="1"/>',
    15: '<path d="m9 12 1-1v5m6-5h-2v2h1a1.5 1.5 0 0 1 0 3h-1" stroke-width="1"/>',
  };
  for (const [step, digits] of Object.entries(seekDigits)) {
    icons["rewind" + step] = '<path d="M4 9a8 8 0 1 1-.1 6M4 4v5h5"/>' + digits;
    icons["forward" + step] = '<path d="M20 9a8 8 0 1 0 .1 6M20 4v5h-5"/>' + digits;
  }
  const selectedIcons = new WeakMap();
  const siteKey = senjaSiteKey(location.hostname);
  let settings = { ...SENJA_DEFAULTS };
  let site = {};
  let pendingSite = {};
  let rememberTimer;
  let settingTimer;
  let autoPipActive = false;
  let autoOpened = false;
  let lastVideo;
  let activePlayer;
  let opening = false;
  let nativeRetry;
  let badgeHost;
  let badge;
  let badgeTimer;
  let nextHoverCheck = 0;

  function element(doc, name, className, text) {
    const node = doc.createElement(name);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function setIcon(button, name) {
    if (selectedIcons.get(button) === name) return;
    selectedIcons.set(button, name);
    const doc = button.ownerDocument;
    const ns = "http://www.w3.org/2000/svg";
    const icon = doc.createElementNS(ns, "svg");
    for (const [key, value] of Object.entries({
      viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
      "stroke-width": "1.7", "stroke-linecap": "round", "stroke-linejoin": "round",
      "aria-hidden": "true",
    })) icon.setAttribute(key, value);
    // The input is an extension constant. Building the SVG avoids HTML sinks.
    for (const token of icons[name].matchAll(/<(path|rect)\s+([^>]+)\/>/g)) {
      const shape = doc.createElementNS(ns, token[1]);
      for (const attr of token[2].matchAll(/([\w-]+)="([^"]+)"/g)) {
        shape.setAttribute(attr[1], attr[2]);
      }
      icon.append(shape);
    }
    button.replaceChildren(icon);
  }

  function label(button, text) {
    button.title = text;
    button.setAttribute("aria-label", text);
  }

  function button(doc, text, icon, callback) {
    const node = element(doc, "button");
    node.type = "button";
    label(node, text);
    if (icon) setIcon(node, icon);
    node.addEventListener("click", callback);
    return node;
  }

  function sheet(root, css, realm = window) {
    const style = new realm.CSSStyleSheet();
    style.replaceSync(css);
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, style];
  }

  function send(type, extra) {
    try { chrome.runtime.sendMessage({ type, ...extra }).catch(() => {}); } catch {}
  }

  // Preferences: global settings live in storage.sync, per-site memory in storage.local.
  function loadPreferences() {
    try {
      chrome.storage.sync.get("settings").then(({ settings: raw }) => {
        settings = senjaNormalizeSettings(raw);
        updateAutoPip();
      }).catch(() => {});
      chrome.storage.local.get(["sites", "openPip"]).then(({ sites, openPip: open }) => {
        setOpenPip(open);
        site = { ...(sites?.[siteKey] || {}), ...pendingSite };
        updateAutoPip();
      }).catch(() => {});
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === "local" && changes.openPip) setOpenPip(changes.openPip.newValue);
        if (area === "sync" && changes.settings) {
          settings = senjaNormalizeSettings(changes.settings.newValue);
        } else if (area === "local" && changes.sites) {
          site = { ...(changes.sites.newValue?.[siteKey] || {}), ...pendingSite };
        } else return;
        updateAutoPip();
      });
    } catch {}
  }

  function remember(patch, delay = 0) {
    Object.assign(site, patch);
    Object.assign(pendingSite, patch);
    clearTimeout(rememberTimer);
    rememberTimer = setTimeout(() => {
      const next = pendingSite;
      pendingSite = {};
      try { senjaUpdateSite(siteKey, next).catch(() => {}); } catch {}
    }, delay);
  }

  function saveSetting(patch) {
    settings = senjaNormalizeSettings({ ...settings, ...patch });
    // Sliders change many times a second; storage.sync limits how often it can be written.
    clearTimeout(settingTimer);
    settingTimer = setTimeout(() => {
      try { chrome.storage.sync.set({ settings }).catch(() => {}); } catch {}
    }, 250);
    updateAutoPip();
  }

  // Auto-PiP: the browser calls this handler when the user leaves a tab that is playing media.
  function updateAutoPip() {
    if (window !== window.top || !navigator.mediaSession || !window.documentPictureInPicture) return;
    const wanted = settings.autoPip && senjaAutoPipForSite(siteKey, site);
    if (wanted === autoPipActive) return;
    let supported = true;
    try {
      autoPipActive = wanted;
      updatePipHandler();
    } catch {
      autoPipActive = false;
      supported = false;
    }
    try {
      chrome.storage.local.get("autoPipSupport").then(({ autoPipSupport }) => {
        if (autoPipSupport?.ok !== supported) {
          return chrome.storage.local.set({ autoPipSupport: { ok: supported, checked: Date.now() } });
        }
      }).catch(() => {});
    } catch {}
  }

  function playingVideo() {
    let best;
    let bestArea = 0;
    for (const video of document.querySelectorAll("video")) {
      if (video.paused || video.ended || video.readyState < 2 || refusesPip(video)) continue;
      const rect = video.getBoundingClientRect();
      if (rect.width < 120 || rect.height < 68) continue;
      if (rect.width * rect.height > bestArea) {
        best = video;
        bestArea = rect.width * rect.height;
      }
    }
    return best;
  }

  // The browser allows one PiP window. A tab that opens its own closes the one from another tab, so
  // every tab knows whether a window is open elsewhere. The entry is renewed while the window lives.
  const pipOwner = crypto.randomUUID();
  let openPip;
  let guardTimer;
  function claimPip() {
    setOpenPip({ owner: pipOwner, at: Date.now() });
    try { chrome.storage.local.set({ openPip }).catch(() => {}); } catch {}
  }
  function releasePip() {
    if (openPip?.owner === pipOwner) setOpenPip(undefined);
    try {
      chrome.storage.local.get("openPip").then(({ openPip: open }) => {
        if (open?.owner === pipOwner) return chrome.storage.local.remove("openPip");
      }).catch(() => {});
    } catch {}
  }

  // Dia (and the site itself) can start their own PiP for a playing video when the tab is left, which
  // closes ours. While our window is open anywhere, the videos of every tab and frame refuse that.
  // Without a renewed entry the guard ends by itself, so a crashed tab cannot leave it behind.
  const guarded = new Set();
  // The browser also runs this script inside the PiP window. That copy ends with the window, before it
  // could lift the guard, so only the page itself guards videos.
  const isPipWindow = () => matchMedia("(display-mode: picture-in-picture)").matches;
  const inPipWindow = isPipWindow();
  function setOpenPip(open) {
    openPip = open;
    clearTimeout(guardTimer);
    const left = open ? open.at + 15000 - Date.now() : 0;
    if (left <= 0) {
      for (const video of guarded) video.disablePictureInPicture = false;
      guarded.clear();
      try { updatePipHandler(); } catch {}
      return;
    }
    guardTimer = setTimeout(() => setOpenPip(undefined), left);
    for (const video of document.querySelectorAll("video")) guardVideo(video);
  }
  function guardVideo(video) {
    if (inPipWindow || !openPip || !("disablePictureInPicture" in video) || video.disablePictureInPicture) return;
    guarded.add(video);
    video.disablePictureInPicture = true;
    try { updatePipHandler(); } catch {}
  }
  // Dia ignores disablePictureInPicture on purpose. It asks the media session instead, and there a
  // handler of the page goes before the browser's own PiP. Ours does nothing while a window is open.
  let pipHandler = null;
  function blockPip() {
    try { chrome.storage.local.set({ pipBlocked: { at: Date.now() } }).catch(() => {}); } catch {}
  }
  function updatePipHandler() {
    if (!navigator.mediaSession) return;
    // Google Meet has its own handler for calls, which could not be put back afterwards.
    const guard = guarded.size > 0 && location.hostname !== "meet.google.com";
    const handler = guard ? blockPip : autoPipActive ? handleAutoPip : null;
    if (handler === pipHandler) return;
    navigator.mediaSession.setActionHandler("enterpictureinpicture", handler);
    pipHandler = handler;
  }
  function unguardVideo(video) {
    if (guarded.delete(video)) video.disablePictureInPicture = false;
  }
  // The site's own wish, not our guard.
  const refusesPip = (video) => video.disablePictureInPicture && !guarded.has(video);
  // Kept for finding out why a window was lost: a PiP of the browser that got through anyway.
  for (const event of ["enterpictureinpicture", "leavepictureinpicture"])
    document.addEventListener(event, ({ target }) => {
      const entry = { event, guarded: guarded.has(target), handler: pipHandler === blockPip, frame: window !== window.top, at: Date.now() };
      try { chrome.storage.local.set({ ["native-" + event]: entry }).catch(() => {}); } catch {}
    }, true);
  for (const event of ["loadedmetadata", "play"])
    document.addEventListener(event, ({ target }) => { if (openPip) guardVideo(target); }, true);

  const pipOpenElsewhere = () => Boolean(openPip && openPip.owner !== pipOwner && Date.now() - openPip.at < 15000);

  function handleAutoPip() {
    if (activePlayer || opening || pipOpenElsewhere()) return;
    const video = playingVideo();
    if (!video) return;
    autoOpened = true;
    void openPlayer(video, false, true);
  }

  document.addEventListener("visibilitychange", () => {
    clearTimeout(returnTimer);
    if (document.visibilityState !== "visible" || !autoOpened) return;
    // Passing by the video tab on the way to another one is not a return.
    returnTimer = setTimeout(() => {
      if (document.visibilityState !== "visible" || !autoOpened) return;
      autoOpened = false;
      if (activePlayer && !activePlayer.closed) closePip(activePlayer, "return");
      else if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
    }, 500);
  });

  // Remembers who closed the last window, to tell our own reasons from the browser's.
  let returnTimer;
  const closeReasons = new WeakMap();
  function closePip(pip, reason, detail) {
    closeReasons.set(pip, { reason, detail });
    pip.close();
  }
  function noteClosed(pip, auto) {
    const lastClose = { reason: "browser", ...closeReasons.get(pip), hidden: document.visibilityState !== "visible", auto, at: Date.now() };
    try { chrome.storage.local.set({ lastClose }).catch(() => {}); } catch {}
  }

  function videoRect(video) {
    if (!(video instanceof HTMLVideoElement) || !video.isConnected ||
        refusesPip(video)) return null;
    const rect = video.getBoundingClientRect();
    if (rect.width < 120 || rect.height < 68 || rect.bottom < 1 || rect.right < 1 ||
        rect.top >= innerHeight || rect.left >= innerWidth) return null;
    return rect;
  }

  function findVideo() {
    const items = new Set([lastVideo, ...document.querySelectorAll("video")]);
    let best;
    let bestScore = 0;
    for (const video of items) {
      const rect = videoRect(video);
      if (!rect) continue;
      const score = rect.width * rect.height * (video.paused ? 1 : 3);
      if (score > bestScore) {
        best = video;
        bestScore = score;
      }
    }
    return best;
  }

  function showBadge(video, message = "Buka PiP (Shift+klik untuk PiP bawaan browser)") {
    const rect = videoRect(video);
    // The copy of this script inside a PiP window has nothing to open.
    if (!rect || opening || activePlayer || isPipWindow()) return;
    if (!badgeHost?.isConnected) {
      badgeHost = element(document, "div");
      const shadow = badgeHost.attachShadow({ mode: "closed" });
      sheet(shadow, BADGE_CSS);
      badge = button(document, message, "pip", (event) => {
        if (lastVideo) void openPlayer(lastVideo, event.shiftKey);
      });
      badge.addEventListener("pointerenter", () => clearTimeout(badgeTimer));
      badge.addEventListener("pointerleave", () => {
        badgeTimer = setTimeout(() => { badgeHost.hidden = true; }, 500);
      });
      shadow.append(badge);
      // Pressing the badge must not also press the site's player underneath.
      for (const name of ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick"]) {
        badgeHost.addEventListener(name, (event) => event.stopPropagation());
      }
      document.documentElement.append(badgeHost);
    }
    lastVideo = video;
    label(badge, message);
    badgeHost.style.left = Math.max(0, Math.min(innerWidth - 43, rect.right - 52)) + "px";
    badgeHost.style.top = Math.max(0, Math.min(innerHeight - 38, rect.top + rect.height * .44)) + "px";
    badgeHost.hidden = false;
    clearTimeout(badgeTimer);
    badgeTimer = setTimeout(() => { badgeHost.hidden = true; }, 2400);
  }

  document.addEventListener("pointerover", (event) => {
    const video = event.composedPath().find((node) => node instanceof HTMLVideoElement);
    if (video) showBadge(video);
  }, true);
  document.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch" || opening || activePlayer ||
        (badgeHost && !badgeHost.hidden) || performance.now() < nextHoverCheck) return;
    nextHoverCheck = performance.now() + 350;
    const video = findVideo();
    const rect = videoRect(video);
    if (rect && event.clientX >= rect.left && event.clientX <= rect.right &&
        event.clientY >= rect.top && event.clientY <= rect.bottom) showBadge(video);
  }, { passive: true });
  window.addEventListener("scroll", () => { if (badgeHost) badgeHost.hidden = true; }, true);
  window.addEventListener("resize", () => { if (badgeHost) badgeHost.hidden = true; });
  document.addEventListener("keydown", (event) => {
    if (!event.altKey || !event.shiftKey || event.code !== "KeyP" || event.repeat ||
        event.target?.closest?.("input,textarea,select,[contenteditable]")) return;
    const video = findVideo();
    if (!video) {
      // The player may sit in an iframe; this key press lets the page open the window for it.
      if (window === window.top) send("senja-open-embedded");
      return;
    }
    event.preventDefault();
    void openPlayer(video);
  }, true);
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "senja-bridge-open") {
      openRemotePlayer(message).then((ok) => sendResponse({ ok }));
      return true;
    }
    if (message.type === "senja-open-embedded" && window !== window.top) {
      const video = findVideo();
      if (video) void openPlayer(video);
      return;
    }
    if (message.type !== "senja-show") return;
    send("senja-clear");
    const video = findVideo();
    if (video) showBadge(video);
  });
  loadPreferences();
  // A window of the site itself, such as the call window of Google Meet. In Noe the helper hides its bar
  // (and has to be running for that), so moving, sizing and closing happen inside the picture instead.
  window.documentPictureInPicture?.addEventListener("enter", (event) => {
    const pip = event.window;
    if (opening || activePlayer || !pip) return;
    try {
      chrome.runtime.sendMessage({ type: "senja-wake" }).then((reply) => {
        if (reply?.ok && !pip.closed && activePlayer !== pip) addFrameTools(pip);
      }).catch(() => {});
    } catch {}
  });

  // Where the window was grabbed, for the helper. Brave hides the real screen position of the mouse from pages,
  // so this counts from the corner of the page. The added 100000 tells the helper so.
  function spotInWindow(pip, x, y) {
    const scale = pip.devicePixelRatio || 1;
    const count = (value) => 100000 + Math.max(0, Math.round(value * scale));
    return { x: count(x), y: count(y) };
  }

  function addFrameTools(pip) {
    const doc = pip.document;
    const host = element(doc, "senja-frame");
    const root = host.attachShadow({ mode: "closed" });
    sheet(root, FRAME_CSS, pip);
    const button = (label, text, run) => {
      const node = element(doc, "button", "", text);
      node.type = "button";
      node.title = label;
      node.setAttribute("aria-label", label);
      node.addEventListener("click", run);
      return node;
    };
    const bar = element(doc, "div", "bar");
    bar.append(button("Kembali ke tab", "↗", () => send("senja-return")), button("Tutup PiP", "✕", () => pip.close()));
    const grip = element(doc, "div", "grip");
    grip.title = "Tarik untuk mengubah ukuran";
    root.append(bar, grip);
    doc.documentElement.append(host);
    const show = (on) => { host.toggleAttribute("data-on", on); };
    let hideTimer;
    let press = null;
    let dragged = false;
    pip.addEventListener("pointermove", (event) => {
      show(true);
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => show(false), 2200);
      if (!press || press.id !== event.pointerId ||
          Math.hypot(event.clientX - press.x, event.clientY - press.y) < 5) return;
      const start = spotInWindow(pip, press.x, press.y);
      press = null;
      dragged = true;
      send("senja-drag", start);
    }, true);
    doc.documentElement.addEventListener("pointerleave", () => show(false));
    pip.addEventListener("pointerdown", (event) => {
      dragged = false;
      press = null;
      if (event.button !== 0 || event.pointerType === "touch") return;
      const path = event.composedPath();
      if (path.includes(host)) return;
      if (path.some((node) => node.matches?.("input,select,textarea,[contenteditable=true],[role=slider]"))) return;
      press = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }, true);
    for (const name of ["pointerup", "pointercancel"]) pip.addEventListener(name, () => { press = null; }, true);
    // The release after a drag must not press what it started on, such as the button that ends a call.
    pip.addEventListener("click", (event) => {
      if (!dragged || event.detail === 0) return;
      dragged = false;
      event.stopImmediatePropagation();
      event.preventDefault();
    }, true);
    for (const name of ["dragstart", "selectstart"]) pip.addEventListener(name, (event) => {
      if (press || dragged) event.preventDefault();
    }, true);
    grip.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      send("senja-grow", { ...spotInWindow(pip, event.clientX, event.clientY), edge: 12, width: pip.innerWidth, height: pip.innerHeight });
    });
  }

  function openWindow(videoWidth, videoHeight) {
    const ratio = videoWidth / videoHeight;
    let height = Math.round(ratio < 1 ? 420 : Math.min(330, Math.max(180, 480 / ratio)));
    let width = Math.round(Math.min(600, Math.max(225, ratio * height)));
    // Landscape videos and vertical ones (Shorts) keep separate widths.
    const savedWidth = ratio < 1 ? site.tallWidth : site.width;
    if (settings.rememberSize && savedWidth > 0) {
      width = Math.round(Math.min(screen.availWidth - 30, (screen.availHeight - 68) * ratio,
        Math.max(ratio < 1 ? 180 : 300, 88 * ratio, savedWidth)));
      height = Math.round(width / ratio);
    }
    return window.documentPictureInPicture.requestWindow({ width, height, disallowReturnToOpener: true });
  }

  function showPlayer(pip, video) {
    mountPlayer(pip, video);
    activePlayer = pip;
    claimPip();
    // It now lives in the PiP document, outside this page's list of videos.
    guardVideo(video);
    try {
      chrome.runtime.sendMessage({ type: "senja-clean-frame" }).then((reply) => {
        if (!reply?.ok && !pip.closed) send("senja-clean-frame");
      }).catch(() => {});
    } catch {}
  }

  // Embedded player: the top page opens the window, this frame supplies the picture and sound.
  let frameShare;
  let refusedOpens = 0;
  async function shareWithTopPage(video) {
    if (frameShare) return;
    const share = new SenjaFrameShare(video, playingVideo, () => { frameShare = null; });
    frameShare = share;
    try {
      const rect = video.getBoundingClientRect();
      const token = crypto.randomUUID();
      const reply = await chrome.runtime.sendMessage({
        type: "senja-frame-open", token,
        state: { ...SenjaFrameShare.state(video), videoWidth: video.videoWidth || Math.round(rect.width),
          videoHeight: video.videoHeight || Math.round(rect.height) },
      });
      if (!reply?.ok) {
        // Often an ad popup used up the click. Ask for another one before giving up on our player.
        const refused = new Error("The page could not open the PiP window.");
        refused.retry = ++refusedOpens < 3;
        throw refused;
      }
      refusedOpens = 0;
      const channel = new MessageChannel();
      share.start(channel.port1);
      window.top.postMessage({ senjaBridge: token }, "*", [channel.port2]);
    } catch (error) {
      share.stop();
      throw error;
    }
  }

  async function openRemotePlayer({ token, state }) {
    if (window !== window.top || opening || activePlayer || !window.documentPictureInPicture) return false;
    opening = true;
    let pip;
    try {
      pip = await openWindow(state.videoWidth, state.videoHeight);
      const remote = new SenjaRemoteVideo(state);
      const waiting = new AbortController();
      window.addEventListener("message", (event) => {
        if (event.data?.senjaBridge !== token || !event.ports[0]) return;
        event.stopImmediatePropagation();
        waiting.abort();
        remote.connect(event.ports[0]);
      }, { capture: true, signal: waiting.signal });
      remote.addEventListener("senja-gone", () => { if (!pip.closed) closePip(pip, "video", remote.goneWhy); });
      setTimeout(() => {
        waiting.abort();
        if (!remote.connected && !pip.closed) closePip(pip, "video", "not connected");
      }, 15000);
      showPlayer(pip, remote);
      return true;
    } catch {
      if (pip && !pip.closed) pip.close();
      return false;
    } finally {
      opening = false;
    }
  }

  async function openPlayer(video, preferNative = false, auto = false) {
    // The automatic path runs in a hidden tab, where the video may be scrolled out of view.
    if ((!auto && !videoRect(video)) || opening || activePlayer || isPipWindow()) return;
    opening = true;
    if (badgeHost) badgeHost.hidden = true;
    let pip;
    let failure;
    const embedded = window !== window.top;
    const useNative = preferNative || (!embedded && !window.documentPictureInPicture) ||
      Boolean(video.mediaKeys) || nativeRetry === video;
    try {
      if (embedded && !useNative) {
        await shareWithTopPage(video);
        return;
      }
      if (useNative) {
        nativeRetry = null;
        if (document.pictureInPictureElement === video) {
          await document.exitPictureInPicture();
        } else {
          unguardVideo(video);
          await video.requestPictureInPicture();
        }
        return;
      }
      const rect = video.getBoundingClientRect();
      pip = await openWindow(video.videoWidth || rect.width, video.videoHeight || rect.height);
      showPlayer(pip, video);
      nativeRetry = null;
    } catch (error) {
      if (pip && !pip.closed) pip.close();
      if (auto) {
        autoOpened = false;
        return;
      }
      if (error?.retry) {
        failure = "Klik sekali lagi untuk membuka PiP";
        return;
      }
      refusedOpens = 0;
      failure = video.requestPictureInPicture && !useNative
        ? "Klik lagi untuk mencoba PiP bawaan browser"
        : "PiP tidak tersedia untuk video ini";
      nativeRetry = video;
    } finally {
      opening = false;
      if (failure) showBadge(video, failure);
    }
  }

  function attachVideo(surface, source) {
    const originalParent = source.parentNode;
    const nextSibling = source.nextSibling;
    if (!originalParent || !source.isConnected) throw new Error("Video was replaced by the site.");
    const anchor = element(document, "div");
    const layout = getComputedStyle(source);
    const properties = ["position", "width", "height", "inset", "margin", "align-self", "order"];
    for (const property of properties) {
      anchor.style.setProperty(property, layout.getPropertyValue(property));
    }
    // Keep the player's layout using an inert placeholder, with no second video element.
    anchor.style.setProperty("display", layout.display === "inline" ? "inline-block" : layout.display, "important");
    anchor.style.setProperty("background", "#000", "important");
    anchor.style.setProperty("pointer-events", "none", "important");
    anchor.setAttribute("aria-label", "Video sedang diputar di Picture-in-Picture");
    const playbackWasActive = !source.paused;
    const hadControls = source.controls;
    const style = source.getAttribute("style");
    function restore(shouldPlay) {
      source.controls = hadControls;
      if (style === null) source.removeAttribute("style");
      else source.setAttribute("style", style);
      if (anchor.parentNode) anchor.replaceWith(source);
      else if (originalParent.isConnected) {
        originalParent.insertBefore(source, nextSibling?.parentNode === originalParent ? nextSibling : null);
      }
      if (shouldPlay && source.isConnected && source.ownerDocument === document) source.play().catch(() => {});
    }
    try {
      originalParent.insertBefore(anchor, source);
      source.controls = false;
      source.style.cssText = "position:absolute!important;inset:0!important;width:100%!important;height:100%!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;margin:0!important;object-fit:contain!important;object-position:center!important;transform:none!important;display:block!important;pointer-events:none!important";
      surface.prepend(source);
      if (playbackWasActive) source.play().catch(() => {});
    } catch (error) {
      restore(playbackWasActive);
      throw error;
    }
    return () => restore(!source.paused);
  }

  function attachMeetStream(surface, source) {
    const doc = surface.ownerDocument;
    const preview = element(doc, "video", "meet-preview");
    preview.autoplay = true;
    preview.playsInline = true;
    preview.muted = true;
    const sourceEvents = new AbortController();
    let streamEvents;
    let watchedStream;
    let activeTrack;
    let selectTrack;

    function syncStream() {
      const stream = source.srcObject;
      if (stream !== watchedStream) {
        streamEvents?.abort();
        streamEvents = new AbortController();
        watchedStream = stream;
        const options = { signal: streamEvents.signal };
        stream?.addEventListener("addtrack", syncStream, options);
        stream?.addEventListener("removetrack", syncStream, options);
      }
      const track = stream?.getVideoTracks?.().find((entry) => entry.readyState === "live") || null;
      if (track === activeTrack) return;
      selectTrack?.abort();
      selectTrack = new AbortController();
      activeTrack = track;
      // Share the existing video track. Meet keeps ownership of playback and audio.
      preview.srcObject = track ? new doc.defaultView.MediaStream([track]) : null;
      if (track) {
        track.addEventListener("ended", syncStream, { signal: selectTrack.signal });
        preview.play().catch(() => {});
      }
    }

    surface.append(preview);
    let stopFullscreenRenderer = () => {};
    try {
      stopFullscreenRenderer = attachMeetFullscreenRenderer(surface, preview, isFullWindow);
      syncStream();
      for (const name of ["emptied", "loadedmetadata", "playing"]) {
        source.addEventListener(name, syncStream, { signal: sourceEvents.signal });
      }
    } catch (error) {
      closePreview();
      throw error;
    }
    return { video: preview, cleanup: closePreview };

    function closePreview() {
      stopFullscreenRenderer();
      sourceEvents.abort();
      streamEvents?.abort();
      selectTrack?.abort();
      preview.srcObject = null;
      preview.remove();
    }
  }

  function formatTime(seconds) {
    const time = Math.max(0, Math.floor(seconds || 0));
    const hour = Math.floor(time / 3600);
    const min = Math.floor(time / 60) % 60;
    const sec = String(time % 60).padStart(2, "0");
    return hour ? hour + ":" + String(min).padStart(2, "0") + ":" + sec : min + ":" + sec;
  }

  function slider(doc, text, max, step) {
    const node = element(doc, "input");
    node.type = "range";
    node.min = "0";
    node.max = max;
    node.step = step;
    node.setAttribute("aria-label", text);
    return node;
  }

  // Shorts, Reels and TikTok; see reels.js.
  const isShortsPage = () => Boolean(senjaReels?.active());

  function mountPlayer(pip, video) {
    let fullByHelper = null;
    const doc = pip.document;
    doc.title = "Floaty";
    sheet(doc, PLAYER_CSS, pip);
    const events = new AbortController();
    const { signal } = events;
    const player = element(doc, "main", "player");
    const surface = element(doc, "div", "surface");
    const top = element(doc, "div", "top controls");
    const topButtons = element(doc, "div", "top-buttons");
    const bottom = element(doc, "div", "bottom controls");
    const gradient = element(doc, "div", "gradient controls");
    const row = element(doc, "div", "row");
    const end = element(doc, "div", "end");
    const shortControls = element(doc, "div", "shorts controls");
    shortControls.hidden = !isShortsPage();
    const caption = element(doc, "div", "caption");
    caption.hidden = true;
    const status = element(doc, "div", "status");
    status.setAttribute("role", "status");
    status.hidden = true;
    const time = element(doc, "span", "time");
    const elapsed = element(doc, "span");
    const total = element(doc, "span", "total");
    time.append(elapsed, total);
    const timeline = slider(doc, "Posisi video", "1", ".001");
    timeline.className = "timeline";
    const volume = slider(doc, "Volume", "1", ".01");
    const volumeGroup = element(doc, "div", "volume");
    const resizePreview = element(doc, "div", "resize-preview");
    resizePreview.hidden = true;
    const grip = button(doc, "Tarik untuk mengubah ukuran (atau tarik tepi jendela)", "resize", () => {});
    grip.className = "resize-grip controls";
    const osd = element(doc, "div", "osd");
    osd.setAttribute("aria-hidden", "true");
    osd.hidden = true;
    const ripple = element(doc, "div", "ripple");
    ripple.setAttribute("aria-hidden", "true");
    ripple.hidden = true;
    const miniProgress = element(doc, "div", "mini-progress");
    miniProgress.setAttribute("aria-hidden", "true");
    let osdTimer;
    let rippleTimer;
    let rippleForward;
    let rippleTotal = 0;
    let lastSideSeek = -Infinity;
    let volumeWheel = 0;
    let hideTimer;
    let statusTimer;
    let togglingFullscreen = false;
    let restoreVideo = () => {};
    let sourceEvents;
    let localSerial = 0;
    let meetPreview = false;
    let reportedRatio;
    let drag;
    let switchingShort = false;
    let shortWheel = 0;
    let lastWheel = 0;
    let selectedTrack;
    let scrubbing = false;
    const trackModes = new Map();
    const RATES = [.25, .5, .75, 1, 1.25, 1.5, 1.75, 2];

    const seekable = () => Number.isFinite(video.duration) && video.duration > 0;
    const seek = (delta) => {
      if (seekable()) video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + delta));
    };
    let userPaused = false;
    let hold = null;
    let holdTimer;
    function endHold() {
      clearTimeout(holdTimer);
      if (!hold) return false;
      hold.video.playbackRate = hold.rate;
      hold = null;
      player.querySelector(".speed").hidden = true;
      return true;
    }
    const togglePlay = () => {
      userPaused = !video.paused;
      if (userPaused) video.pause();
      else video.play().catch(() => {});
    };
    const restartAnimation = (node) => {
      node.classList.remove("pop");
      void node.offsetWidth;
      node.classList.add("pop");
    };
    function flash(text) {
      osd.textContent = text;
      osd.hidden = false;
      restartAnimation(osd);
      clearTimeout(osdTimer);
      osdTimer = setTimeout(() => { osd.hidden = true; }, 800);
    }
    function seekRipple(forward) {
      if (!seekable()) return false;
      const step = settings.seekStep;
      seek(forward ? step : -step);
      const now = performance.now();
      rippleTotal = rippleForward === forward && now - lastSideSeek < 700 ? rippleTotal + step : step;
      rippleForward = forward;
      lastSideSeek = now;
      ripple.dataset.side = forward ? "right" : "left";
      ripple.textContent = (forward ? "+" : "−") + rippleTotal + " dtk";
      ripple.hidden = false;
      restartAnimation(ripple);
      clearTimeout(rippleTimer);
      rippleTimer = setTimeout(() => { ripple.hidden = true; }, 650);
      return true;
    }
    function changeVolume(delta) {
      const level = Math.round(Math.min(1, Math.max(0, (video.muted ? 0 : video.volume) + delta)) * 100) / 100;
      video.volume = level;
      video.muted = level === 0;
      flash(level === 0 ? "Bisu" : "Volume " + Math.round(level * 100) + "%");
      saveVolume();
    }
    function saveVolume() {
      if (settings.rememberVolume && !meetPreview) remember({ volume: video.volume, muted: video.muted }, 400);
    }
    function applyPreferences() {
      if (settings.rememberRate && site.rate > 0 && site.rate <= 4) video.playbackRate = site.rate;
      if (settings.rememberVolume && typeof site.volume === "number") {
        video.volume = Math.min(1, Math.max(0, site.volume));
        video.muted = Boolean(site.muted);
      }
    }
    const toggleMute = () => {
      video.muted = !video.muted;
      if (!video.muted && video.volume === 0) video.volume = .5;
      flash(video.muted ? "Bisu" : "Volume " + Math.round(video.volume * 100) + "%");
      saveVolume();
    };
    const releaseVideo = () => {
      endHold();
      senjaEvenVolume(video, false);
      sourceEvents?.abort();
      for (const [track, mode] of trackModes) track.mode = mode;
      trackModes.clear();
      selectedTrack = null;
      const restore = restoreVideo;
      restoreVideo = () => {};
      restore();
    };
    function bindVideo(next) {
      meetPreview = location.hostname === "meet.google.com" &&
        Boolean(next.srcObject?.getVideoTracks?.().length);
      if (meetPreview) {
        const preview = attachMeetStream(surface, next);
        video = preview.video;
        restoreVideo = preview.cleanup;
      } else if (next instanceof SenjaRemoteVideo) {
        video = next;
        restoreVideo = next.attach(surface);
      } else {
        video = next;
        restoreVideo = attachVideo(surface, video);
        guardVideo(video);
      }
      sourceEvents = new AbortController();
      const options = { signal: sourceEvents.signal };
      for (const event of ["loadedmetadata", "durationchange", "timeupdate", "seeking",
        "seeked", "play", "pause", "volumechange", "ratechange", "ended"])
        video.addEventListener(event, sync, options);
      video.textTracks.addEventListener("addtrack", sync, options);
      video.textTracks.addEventListener("removetrack", sync, options);
      video.addEventListener("play", showControls, options);
      video.addEventListener("pause", showControls, options);
      video.addEventListener("resize", reportAspect, options);
      video.addEventListener("loadedmetadata", reportAspect, options);
      localSerial++;
      video.addEventListener("emptied", () => { localSerial++; }, options);
      lastPlayback = 0;
      for (const event of ["timeupdate", "seeking", "ended"]) video.addEventListener(event, checkAutoScroll, options);
      if (!meetPreview) applyPreferences();
      sync();
      reportAspect();
    }

    function requestSize(type, width, height) {
      try {
        return chrome.runtime.sendMessage({ type, width, height })
          .then((reply) => reply?.ok === true).catch(() => false);
      } catch { return Promise.resolve(false); }
    }

    function reportAspect(event, force = false) {
      const { videoWidth: width, videoHeight: height } = video;
      if (!width || !height) return;
      const ratio = width / height;
      if (!force && reportedRatio && Math.abs(reportedRatio - ratio) < .004) return;
      reportedRatio = ratio;
      void requestSize("senja-aspect", width, height);
    }

    function targetSize(width, ratio) {
      const minWidth = Math.max(145, 88 * ratio);
      const maxWidth = Math.min(pip.screen.availWidth - 30, (pip.screen.availHeight - 68) * ratio);
      width = Math.round(Math.min(maxWidth, Math.max(minWidth, width)));
      return { width, height: Math.round(width / ratio) };
    }

    function commitSize(width, ratio) {
      const size = targetSize(width, ratio);
      const scale = pip.devicePixelRatio || 1;
      void requestSize("senja-resize", Math.round(size.width * scale), Math.round(size.height * scale))
        .then((ok) => { if (!ok && !pip.closed) notifyPlayer("Helper resize belum terhubung."); });
    }

    // The helper knows for sure. The screen size is only a guess: Brave gives pages a made-up one.
    function isFullWindow() {
      return fullByHelper ?? (pip.innerWidth >= pip.screen.availWidth - 24 &&
        pip.innerHeight >= pip.screen.availHeight - 24);
    }
    function setFullWindow(full) {
      if (fullByHelper === full) return;
      fullByHelper = full;
      if (!pip.closed) pip.dispatchEvent(new pip.Event("resize"));
    }

    function updateGrip() {
      grip.hidden = isFullWindow();
    }

    function notifyPlayer(message) {
      status.textContent = message;
      status.hidden = false;
      clearTimeout(statusTimer);
      statusTimer = setTimeout(() => { status.hidden = true; }, 3000);
    }

    // The last picture stays on screen while the site prepares the next video.
    function holdPicture() {
      if (!video.videoWidth) return () => {};
      const picture = element(doc, "canvas", "hold");
      picture.width = video.videoWidth;
      picture.height = video.videoHeight;
      try { picture.getContext("2d").drawImage(video, 0, 0); } catch { return () => {}; }
      surface.append(picture);
      return (direction) => {
        if (!direction || pip.matchMedia("(prefers-reduced-motion: reduce)").matches) return picture.remove();
        picture.animate([{ transform: "none" }, { transform: "translateY(" + direction * 100 + "%)" }],
          { duration: 420, easing: "cubic-bezier(.22,.9,.28,1)", fill: "forwards" }).onfinish = () => picture.remove();
        pip.setTimeout(() => picture.remove(), 600);
      };
    }
    const pause = (milliseconds) => new Promise((resolve) => pip.setTimeout(resolve, milliseconds));
    // Sites start a video muted, or stop it because its tab is hidden.
    let keepingPlaying = 0;
    async function keepPlaying(target) {
      const run = ++keepingPlaying;
      for (const wait of [0, 250, 500, 900, 1300]) {
        await pause(wait);
        if (pip.closed || run !== keepingPlaying || video !== target || userPaused) return;
        if (!target.paused) continue;
        try {
          await target.play();
        } catch (error) {
          if (error.name !== "NotAllowedError" || target.muted) continue;
          target.muted = true;
          target.play().catch(() => {});
          notifyPlayer("Browser membisukan video ini. Klik ikon suara.");
        }
      }
    }
    async function changeShort(previous) {
      // While a stuck video is being helped, only remember the wish; helping stops for it.
      if (rescuing) {
        wanted = { previous };
        return;
      }
      if (switchingShort || !isShortsPage() || pip.closed) return;
      if (!previous && !reel?.ad && sessionOver()) return endSession();
      endHold();
      const current = video;
      const oldURL = location.href;
      const oldMedia = current.currentSrc;
      const sound = { volume: current.volume, muted: current.muted, playbackRate: current.playbackRate };
      const release = holdPicture();
      let slide = 0;
      switchingShort = true;
      shortControls.setAttribute("aria-busy", "true");
      releaseVideo();
      try {
        const oldItem = senjaReels.itemOf(current);
        const ways = senjaReels.moves(previous, current);
        if (!ways.length) {
          if (reel && !previous) reel.stuck = 2;
          if (current.isConnected) bindVideo(current);
          notifyPlayer(previous ? "Tidak ada video sebelumnya." : "Video berikutnya belum tersedia.");
          return;
        }
        ways.shift()();
        let tried = performance.now();
        let next;
        let nudged;
        let nextItem;
        let seen;
        let seenAt = 0;
        const started = performance.now();
        while (!pip.closed && (performance.now() - started < 6500 || (seen && performance.now() - seenAt < 3200))) {
          await pause(110);
          if (pip.closed) return;
          const waited = performance.now() - started;
          spinner.hidden = waited < 700;
          const candidate = senjaReels.video();
          const item = candidate && senjaReels.itemOf(candidate);
          const movedOn = location.href !== oldURL;
          const updated = candidate?.isConnected && (candidate !== current || candidate.currentSrc !== oldMedia ||
            (movedOn && waited > 1000));
          if (updated && (item !== oldItem || movedOn || candidate === current || senjaReels.site !== "youtube")) {
            if (seen !== candidate) {
              seen = candidate;
              seenAt = performance.now();
              candidate.volume = sound.volume;
              if (sound.muted) candidate.muted = true;
            }
            // The site starts it in its own place, as when scrolling there, and it moves here once it has
            // enough to play. Taken earlier, some sites are slow to load the rest. YouTube is not.
            const settled = performance.now() - seenAt;
            if ((candidate.readyState >= 3 && (settled > 1200 || loadedAhead(candidate) >= 3)) ||
                (candidate.readyState >= 1 && (settled > 3000 || senjaReels.site === "youtube"))) {
              next = candidate;
              nextItem = item;
              break;
            }
            // Some sites only load a video once it is asked to play.
            if (waited > 600 && nudged !== candidate && candidate.paused) {
              nudged = candidate;
              candidate.play().catch(() => {});
            }
          } else if (performance.now() - tried > 1600) {
            // The site ignored it: try the next way, or start over. YouTube is only slow, never deaf.
            tried = performance.now();
            if (!ways.length && senjaReels.site !== "youtube") ways.push(...senjaReels.moves(previous, current));
            ways.shift()?.();
          }
        }
        if (pip.closed) return;
        // Still without data, but the page has moved on to it.
        if (!next && seen?.isConnected && seen !== current) {
          next = seen;
          nextItem = senjaReels.itemOf(seen);
        }
        if (next) {
          slide = previous ? 1 : -1;
          if (next !== current && !current.paused) current.pause();
          Object.assign(next, sound);
          bindVideo(next);
          if (!previous && !reel?.ad) session.videos++;
          startReel(nextItem, oldURL);
          if (boost !== 1) senjaSetBoost(next, boost).catch(() => {});
          userPaused = false;
          void keepPlaying(next);
        } else {
          if (reel && !previous) reel.stuck = (reel.stuck || 0) + 1;
          const retry = current.isConnected ? current : senjaReels.video();
          if (retry) {
            bindVideo(retry);
            if (!userPaused) void keepPlaying(retry);
          }
          notifyPlayer(previous ? "Tidak ada video sebelumnya." : "Situs belum memuat video berikutnya. Coba lagi.");
        }
      } catch {
        if (!pip.closed && current.isConnected) bindVideo(current);
        if (!pip.closed) notifyPlayer("Video tidak bisa diganti.");
      } finally {
        switchingShort = false;
        shortControls.removeAttribute("aria-busy");
        const until = performance.now() + 1500;
        while (!pip.closed && performance.now() < until && video.readyState < 2) await pause(40);
        release(slide);
      }
    }
    // ---- A video that waits for data. Shows it, and lets the site load it in its own place if it takes long.
    const spinner = element(doc, "div", "spinner");
    spinner.hidden = true;
    spinner.setAttribute("role", "status");
    spinner.setAttribute("aria-label", "Memuat video");
    let rescuing = false;
    let wanted = null;
    let stallTime = -1;
    let stallSince = 0;
    let rescues = 0;
    let rescueAt = 0;
    function watchStall(now) {
      if (rescuing || switchingShort) return;
      const waiting = !(video instanceof SenjaRemoteVideo) && !meetPreview && !video.paused && !video.ended &&
        video.readyState < 3 && video.currentTime === stallTime;
      stallTime = video.currentTime;
      if (!waiting) stallSince = now;
      spinner.hidden = now - stallSince < 500;
      if (now - stallSince > 2000 && now > rescueAt && rescues < 3 && isShortsPage()) void rescue();
    }
    function loadedAhead(target) {
      const { buffered, currentTime, duration } = target;
      for (let n = 0; n < buffered.length; n++) {
        if (buffered.start(n) > currentTime + .1 || buffered.end(n) < currentTime) continue;
        return buffered.end(n) >= duration - .3 ? Infinity : buffered.end(n) - currentTime;
      }
      return 0;
    }
    async function rescue() {
      const target = video;
      const sound = { volume: target.volume, muted: target.muted, playbackRate: target.playbackRate };
      const release = holdPicture();
      rescuing = switchingShort = true;
      rescues++;
      releaseVideo();
      try {
        const started = performance.now();
        while (!pip.closed && !wanted && target.isConnected && performance.now() - started < 5000) {
          if (target.paused) target.play().catch(() => {});
          await pause(150);
          // Take it back with a few seconds in hand, or it would only stop again.
          const waited = performance.now() - started;
          if (target.readyState >= 3 && (waited > 1500 || loadedAhead(target) >= 4)) break;
        }
        if (pip.closed) return;
        const back = target.isConnected ? target : senjaReels.video();
        if (!back) return closePip(pip, "video");
        Object.assign(back, sound);
        bindVideo(back);
        Object.assign(back, sound);
        void keepPlaying(back);
      } catch {
        if (!pip.closed) closePip(pip, "video");
      } finally {
        rescuing = switchingShort = false;
        release();
        // Each further attempt waits longer: a slow connection is not helped by trying often.
        stallSince = performance.now();
        rescueAt = stallSince + 8000 * rescues;
        const next = wanted;
        wanted = null;
        if (next && !pip.closed) void changeShort(next.previous);
      }
    }
    const windowAction = async (type) => {
      if (togglingFullscreen) return;
      togglingFullscreen = true;
      let result;
      try {
        result = await chrome.runtime.sendMessage({ type });
      } catch {}
      togglingFullscreen = false;
      if (result?.ok || pip.closed) return;
      if (!result) {
        notifyPlayer("Koneksi ekstensi terputus. Muat ulang tab video lalu buka lagi PiP.");
        return;
      }
      notifyPlayer(type === "senja-fullscreen" ?
        "Koneksi ke helper terputus. Tekan Ctrl+Alt+F." :
        "Koneksi ke helper terputus. Tekan Ctrl+Alt+M.");
    };
    const fullscreen = () => windowAction("senja-fullscreen");
    const back = button(doc, "Kembali ke tab video", "back", () => {
      send("senja-return");
      closePip(pip, "user");
    });
    const origin = element(doc, "div", "site");
    const favicon = document.querySelector('link[rel~="icon"]')?.href;
    if (favicon && /^https?:/i.test(favicon)) {
      const image = element(doc, "img", "site-icon");
      image.alt = "";
      image.draggable = false;
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => image.remove(), { once: true });
      image.src = favicon;
      origin.append(image);
    }
    origin.append(element(doc, "span", "site-name", location.hostname.replace(/^www\./, "")));
    const minimize = button(doc, "Minimalkan PiP", "minimize", () => windowAction("senja-minimize"));
    const close = button(doc, "Tutup PiP", "close", () => closePip(pip, "user"));
    const rewind = button(doc, "Mundur", null, () => seekRipple(false));
    const play = button(doc, "Putar", "play", togglePlay);
    const forward = button(doc, "Maju", null, () => seekRipple(true));
    function updateSeekButtons() {
      const step = settings.seekStep;
      label(rewind, "Mundur " + step + " detik");
      setIcon(rewind, "rewind" + step);
      label(forward, "Maju " + step + " detik");
      setIcon(forward, "forward" + step);
    }
    // Shorts auto-scroll: move on when a Short finishes (YouTube loops Shorts by itself).
    let lastPlayback = 0;
    let autoScrollPause = 0;
    const autoScrollButton = button(doc, "Auto-scroll", "autoScroll", () => setAutoScroll(!settings.autoScroll));
    autoScrollButton.classList.add("auto-scroll");
    function setAutoScroll(on) {
      saveSetting({ autoScroll: on });
      flash(on ? "Auto-scroll aktif" : "Auto-scroll mati");
      sync();
      refreshPanel();
    }
    function checkAutoScroll() {
      const time = video.currentTime;
      const duration = video.duration;
      const previous = lastPlayback;
      lastPlayback = time;
      if (!isShortsPage() || switchingShort || pip.closed || !(duration > 2) || (video.paused && !video.ended)) return;
      const looped = previous > duration - 1.2 && time < 1;
      if (!video.ended && !looped && time < duration - .25) return;
      // The time of a session runs out in the middle of a video; let that one finish.
      if (sessionOver() === "time") return endSession();
      if (!settings.autoScroll || performance.now() < autoScrollPause) return;
      if (reel?.stuck >= 2) {
        // Nothing follows, as on the page of a single reel: play this one again.
        if (video.ended) {
          video.currentTime = 0;
          video.play().catch(() => {});
        }
        return;
      }
      if (played + 1 < settings.reelRepeat) {
        // Wait for the real end, so one play is counted once.
        if (!video.ended && !looped) return;
        played++;
        flash("Putaran " + (played + 1) + " dari " + settings.reelRepeat);
        if (video.ended) {
          lastPlayback = 0;
          video.currentTime = 0;
          video.play().catch(() => {});
        }
        return;
      }
      autoScrollPause = performance.now() + 4000;
      void changeShort(false);
    }
    let played = 0;
    let watched = 0;
    let watchClock = 0;
    let adsInRow = 0;
    // One session: how many videos and how long, since the window opened or "Lanjut" was pressed.
    let session = { videos: 1, seconds: 0 };
    function sessionOver() {
      const limit = Number(settings.reelLimit.slice(1));
      if (settings.reelLimit[0] === "v") return session.videos >= limit && "videos";
      return settings.reelLimit[0] === "m" && session.seconds >= limit * 60 && "time";
    }
    function endSession() {
      userPaused = true;
      video.pause();
      limitText.textContent = settings.reelLimit[0] === "v" ? session.videos + " video ditonton"
        : Math.round(session.seconds / 60) + " menit menonton";
      limitBar.hidden = false;
      showControls();
    }
    const limitBar = element(doc, "div", "resume limit");
    limitBar.hidden = true;
    limitBar.setAttribute("role", "status");
    const limitText = element(doc, "span");
    limitBar.append(button(doc, "Lanjut menonton", null, () => {
      session = { videos: 0, seconds: 0 };
      limitBar.hidden = true;
      void changeShort(false);
    }), limitText, button(doc, "Selesai", "close", () => { limitBar.hidden = true; }));
    limitBar.firstElementChild.textContent = "Lanjut";
    // Ten times a second: watching time, the longest time per video, and ads.
    function watchReel(now) {
      const passed = Math.min(1, (now - watchClock) / 1000);
      watchClock = now;
      if (!isShortsPage() || switchingShort || meetPreview || video.paused) return;
      watched += passed;
      session.seconds += passed;
      if (!limitBar.hidden) limitBar.hidden = true;
      if (!settings.autoScroll || now < autoScrollPause) return;
      if (settings.reelMax && watched >= settings.reelMax && !(reel?.stuck >= 2)) {
        autoScrollPause = now + 4000;
        void changeShort(false);
      }
    }
    // Loud and quiet videos at the same loudness.
    const levelTried = new WeakSet();
    let levelRefused = false;
    function evenVolume() {
      const on = settings.reelLevel && isShortsPage() && !switchingShort;
      if (video instanceof SenjaRemoteVideo || meetPreview) return;
      if (on && !levelTried.has(video) && video.readyState >= 2 && !video.paused) {
        const target = video;
        levelTried.add(target);
        senjaAudioChain(target).catch((error) => {
          if (pip.closed || video !== target || levelRefused) return;
          levelRefused = true;
          // TikTok runs the sound through Web Audio itself, and a video can only be taken over once.
          notifyPlayer(error.name === "InvalidStateError" ? "Situs ini mengolah suaranya sendiri. Volume rata tidak bisa dipakai di sini."
            : "Volume rata tidak bisa dipakai di video ini.");
        });
      }
      senjaEvenVolume(video, on);
    }
    // The "Sponsored" label may arrive after the video itself.
    function skipAd() {
      if (!settings.autoScroll || !settings.reelSkipAds || switchingShort || watched > 6 || adsInRow >= 5 ||
          !senjaReels.isAd(reel?.spot)) return false;
      adsInRow++;
      reel.ad = true;
      flash("Iklan dilewati");
      void changeShort(false);
      return true;
    }
    const mute = button(doc, "Bisukan", "volume", toggleMute);
    const expand = button(doc, "Layar penuh / ukuran semula", "fullscreen", fullscreen);
    const previousShort = button(doc, "Video sebelumnya (↑)", "previousShort", () => void changeShort(true));
    const nextShort = button(doc, "Video berikutnya (↓)", "nextShort", () => void changeShort(false));
    const getTracks = () => Array.from(video.textTracks).filter((track) =>
      track.kind === "captions" || track.kind === "subtitles");

    // Show whatever subtitle the site shows, unless the user turned it off here.
    let captionsWanted = !settings.rememberCaptions || site.captions !== false;
    let siteCaptionSeen = false;
    function enableCaptions(anyTrack) {
      const tracks = getTracks();
      selectedTrack = tracks.find((track) => track.mode === "showing") || (anyTrack && tracks[0]) || null;
      if (selectedTrack) {
        trackModes.set(selectedTrack, selectedTrack.mode);
        selectedTrack.mode = "hidden";
      }
    }
    const captionsOn = () => captionsWanted && Boolean(selectedTrack || siteCaptionSeen);
    const subtitles = button(doc, "Subtitle", "captions", () => {
      if (captionsOn()) {
        captionsWanted = false;
        for (const [track, mode] of trackModes) track.mode = mode;
        trackModes.clear();
        selectedTrack = null;
      } else {
        captionsWanted = true;
        enableCaptions(true);
      }
      if (settings.rememberCaptions) remember({ captions: captionsWanted });
      sync();
    });
    let captionDelay = 0;
    const delayedCaption = new SenjaCaptionDelay();
    function updateCaption() {
      const remote = video instanceof SenjaRemoteVideo;
      const drawn = meetPreview ? "" : remote ? video.caption
        : delayedCaption.at(video.currentTime, senjaSiteCaption(document), captionDelay);
      if (drawn || (remote && video.overlaySeen)) siteCaptionSeen = true;
      const text = !captionsWanted ? "" : selectedTrack
        ? senjaTrackText(selectedTrack, video.currentTime, captionDelay) : drawn;
      fitCaption(text);
      surface.dataset.captions = captionsWanted ? "on" : "off";
      subtitles.disabled = !siteCaptionSeen && getTracks().length === 0;
      subtitles.setAttribute("aria-pressed", captionsOn());
    }
    // Shrinks a subtitle that would wrap badly in this window. The site's own line breaks are kept when
    // they fit; otherwise the sentence is rejoined and split evenly over two lines.
    let captionFit;
    function fitCaption(text) {
      const { innerWidth: width, innerHeight: height } = pip;
      // In a short window the subtitle shares its space with the buttons while they are visible.
      const crowded = height <= 240 && Boolean(player.dataset.controls) && Math.min(row.offsetHeight + 14, 96);
      const fit = [text, width, height, settings.capSize, crowded].join("|");
      if (fit === captionFit) return;
      captionFit = fit;
      caption.hidden = !text;
      if (!text) {
        caption.textContent = "";
        return;
      }
      const lines = text.split("\n").map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
      const wanted = Math.min(96, Math.max(10, Math.min(width * .044, height * .05))) * settings.capSize / 100;
      const smallest = Math.min(9, wanted);
      const largestHeight = crowded ? Math.max(24, height - crowded - 44) : height * .45;
      // Largest size at which the text needs no more than `limit` lines; 0 when even the smallest does not fit.
      const sizeFor = (content, limit) => {
        caption.textContent = content;
        for (let size = wanted; ; size = Math.max(smallest, size * .94)) {
          caption.style.fontSize = size + "px";
          const used = caption.getBoundingClientRect().height;
          if (used <= size * (1.28 * limit + .5) + 1 && used <= largestHeight) return size;
          if (size <= smallest) return 0;
        }
      };
      const kept = lines.join("\n");
      let content = kept;
      let size = sizeFor(kept, Math.max(2, lines.length));
      // Dialogue ("- Hi" / "- Hello") and longer blocks keep their lines.
      if (lines.length > 1 && lines.length <= 3 && !lines.some((line) => /^[-–—]/.test(line))) {
        const keptSize = sizeFor(kept, lines.length);
        const joined = lines.join(" ");
        const joinedSize = sizeFor(joined, 2);
        content = keptSize >= joinedSize * .85 && keptSize ? kept : joined;
        size = content === kept ? keptSize : joinedSize;
      }
      caption.textContent = content;
      caption.style.fontSize = (size || smallest) + "px";
      player.style.setProperty("--cap-height", caption.getBoundingClientRect().height + "px");
    }
    function applyCaptionStyle() {
      player.style.setProperty("--cap-bottom", settings.capBottom + "%");
      player.style.setProperty("--cap-bg", settings.capBg / 100);
    }

    function sync() {
      updateSeekButtons();
      applyCaptionStyle();
      skip.hidden = !seekable() || isShortsPage() || video.duration < 300;
      autoScrollButton.setAttribute("aria-pressed", settings.autoScroll);
      label(autoScrollButton, settings.autoScroll ? "Auto-scroll: aktif" : "Auto-scroll: mati");
      if (captionsWanted && !selectedTrack && getTracks().length) enableCaptions(settings.rememberCaptions && site.captions === true);
      const canSeek = seekable();
      timeline.hidden = rewind.hidden = forward.hidden = !canSeek;
      time.hidden = !canSeek;
      if (canSeek) {
        elapsed.textContent = formatTime(video.currentTime);
        total.textContent = " / " + formatTime(video.duration);
      }
      if (canSeek && !scrubbing) {
        timeline.value = video.currentTime / video.duration;
        timeline.style.setProperty("--progress", Number(timeline.value) * 100 + "%");
      }
      miniProgress.hidden = !canSeek;
      if (canSeek) player.style.setProperty("--played", video.currentTime / video.duration * 100 + "%");
      label(play, video.paused ? "Putar" : "Jeda");
      setIcon(play, video.paused ? "play" : "pause");
      label(mute, video.muted ? "Nyalakan suara" : "Bisukan");
      setIcon(mute, video.muted || video.volume === 0 ? "mute" : "volume");
      volumeGroup.hidden = meetPreview;
      volume.value = video.muted ? 0 : video.volume;
      if (!panel.hidden) pick(rateGroup, video.playbackRate);
      updateCaption();
    }

    // ---- The current reel: who made it, its link, and the site's own like and save buttons.
    const reelInfo = element(doc, "div", "reel-info");
    const reelCreator = element(doc, "b");
    const reelText = element(doc, "span");
    reelInfo.append(reelCreator, reelText);
    const likeButton = button(doc, "Suka (L)", "like", () => void pressReel("like"));
    const saveButton = button(doc, "Simpan (D)", "save", () => void pressReel("save"));
    saveButton.classList.add("save");
    const linkButton = button(doc, "Salin link", "link", () => void copyLink());
    likeButton.classList.add("like");
    let reel = null;
    function startReel(spot, before = null) {
      if (reel && !reel.ad) adsInRow = 0;
      played = watched = lastPlayback = rescues = rescueAt = 0;
      autoScrollPause = performance.now() + 800;
      reel = { spot, before, creator: "", text: "", url: "", announce: true };
      reelInfo.classList.remove("show");
      updateReel();
    }
    // The site fills in the name, the text and the address a moment after the video.
    function updateReel() {
      const on = isShortsPage() && !meetPreview;
      shortControls.hidden = !on;
      player.toggleAttribute("data-reels", on);
      if (!on || switchingShort) return;
      if (!reel) startReel(null);
      const { creator, text, url } = senjaReels.info(reel.spot, reel.before);
      // On some sites the details belong to the page, not to the entry: they may still be the previous ones.
      Object.assign(reel, { creator: creator || reel.creator, text: text || reel.text, url: url || reel.url });
      reelCreator.textContent = reel.creator;
      reelText.textContent = reel.text;
      if (reel.announce && (reel.creator || reel.text)) {
        reel.announce = false;
        const shown = reel;
        reelInfo.classList.add("show");
        pip.setTimeout(() => { if (reel === shown) reelInfo.classList.remove("show"); }, 4000);
      }
      const names = { like: ["Suka (L)", "Batal suka (L)"], save: ["Simpan (D)", "Batal simpan (D)"] };
      for (const [kind, node] of [["like", likeButton], ["save", saveButton]]) {
        const state = senjaReels.action(kind, reel.spot);
        // Where the site has no save button, a star in our own history takes its place.
        const star = !state && kind === "save" && canLog();
        node.hidden = !state && !star;
        const on = star ? Boolean(reel.star) : Boolean(state?.pressed);
        node.setAttribute("aria-pressed", on);
        label(node, star ? (on ? "Hapus tanda di riwayat (D)" : "Tandai di riwayat (D)") : names[kind][Number(on)]);
      }
      if (watched >= 2) logReel();
    }
    const canLog = () => settings.reelLog && !senjaPrivate() && Boolean(reel?.url);
    function smallPicture() {
      try {
        const picture = element(doc, "canvas");
        const height = picture.height = 112;
        picture.width = Math.max(1, Math.round(Math.min(200, height * video.videoWidth / video.videoHeight)));
        picture.getContext("2d").drawImage(video, 0, 0, picture.width, height);
        return picture.toDataURL("image/jpeg", .6);
      } catch { return ""; }
    }
    // Keeps this video in the history; `star` also sets or removes its star.
    function logReel(star) {
      const shown = reel;
      if (!canLog() || shown.ad || (star === undefined && shown.logged)) return;
      if (star === undefined && senjaReels.isAd(shown.spot)) return;
      shown.logged = true;
      const { url, creator, text } = shown;
      const entry = { url, creator, text, site: senjaReels.site, thumb: smallPicture(), at: Date.now() };
      try {
        senjaEditReels((list) => {
          const known = list.find((other) => other.url === url);
          entry.star = star ?? Boolean(known?.star);
          shown.star = entry.star;
          return [entry, ...list.filter((other) => other !== known)];
        }).catch(() => {});
      } catch {}
    }
    async function pressReel(kind) {
      const spot = reel?.spot;
      const state = switchingShort ? null : senjaReels.action(kind, spot);
      if (!state && !switchingShort && kind === "save" && canLog()) {
        const star = !reel.star;
        logReel(star);
        reel.star = star;
        updateReel();
        return flash(star ? "Ditandai di riwayat" : "Tanda dihapus");
      }
      if (!state) return notifyPlayer(kind === "like" ? "Tombol suka tidak ditemukan." : "Tombol simpan tidak ditemukan.");
      state.click();
      for (let n = 0; n < 15; n++) {
        await pause(120);
        if (pip.closed || reel?.spot !== spot) return;
        const now = senjaReels.action(kind, spot);
        if (!now || now.pressed === state.pressed) continue;
        updateReel();
        const words = { like: ["Disukai", "Batal suka"], save: ["Disimpan", "Batal disimpan"] };
        return flash(words[kind][Number(state.pressed)]);
      }
      notifyPlayer("Situs belum menerima. Pastikan kamu sudah login di tab videonya.");
    }
    async function copyLink() {
      updateReel();
      if (!reel?.url) return notifyPlayer("Link video ini belum terbaca. Coba sebentar lagi.");
      let ok = await pip.navigator.clipboard?.writeText(reel.url).then(() => true, () => false);
      if (!ok) {
        const field = element(doc, "textarea");
        field.value = reel.url;
        player.append(field);
        field.select();
        try { ok = doc.execCommand("copy"); } catch {}
        field.remove();
      }
      if (ok) flash("Link disalin");
      else notifyPlayer("Browser tidak mengizinkan menyalin link.");
    }

    // ---- Tools: skip, next episode, A–B loop, sleep timer, screenshot, resume, boost, window.
    const showTime = (seconds) => formatTime(seconds);
    const skip = button(doc, "Lompat " + SENJA_SKIP + " detik (S)", null, () => skipOpening());
    skip.className = "skip";
    skip.textContent = "+" + SENJA_SKIP;
    const next = button(doc, "Episode berikutnya (N)", "nextEpisode", () => nextEpisode());
    next.hidden = true;
    const loopMark = element(doc, "div", "loop-mark");
    loopMark.hidden = true;
    const resumeBar = element(doc, "div", "resume");
    resumeBar.hidden = true;
    let resumeTime = 0;
    const resumeButton = button(doc, "Lanjut dari posisi terakhir", null, () => {
      video.currentTime = resumeTime;
      hideResume();
    });
    resumeBar.append(resumeButton, button(doc, "Abaikan", "close", () => hideResume()));
    let resumeTimer;
    function hideResume() {
      clearTimeout(resumeTimer);
      resumeBar.hidden = true;
    }

    let loop = null;
    let loopJump = 0;
    let sleep = null;
    let boost = 1;
    let seenSerial;
    let videoKey = "";
    let keyCheck = 0;
    let nextCheck = 0;
    let claimAt = performance.now() + 5000;
    let lastSave = 0;
    let manualNext = -Infinity;
    let opacity = 100;
    let clickThrough = false;
    let helperPort;

    function skipOpening() {
      if (!seekable()) return;
      seek(SENJA_SKIP);
      flash("+" + SENJA_SKIP + " dtk");
    }

    function nextEpisode() {
      if (isShortsPage()) return void changeShort(false);
      if (video instanceof SenjaRemoteVideo) {
        if (!video.hasNext) return notifyPlayer("Tombol episode berikutnya tidak ditemukan di situs ini.");
        savePosition();
        manualNext = performance.now();
        video.nextEpisode();
      } else {
        const control = senjaNextButton();
        if (!control) return notifyPlayer("Tombol episode berikutnya tidak ditemukan di situs ini.");
        savePosition();
        manualNext = performance.now();
        control.click();
        void followReplacedVideo(video, video.currentSrc);
      }
      flash("Episode berikutnya");
    }

    // Some sites build a new <video> for the next episode; move it into this window.
    async function followReplacedVideo(old, oldSource) {
      const started = performance.now();
      while (!pip.closed && video === old && performance.now() - started < 15000) {
        await new Promise((resolve) => pip.setTimeout(resolve, 250));
        if (pip.closed || (old.currentSrc !== oldSource && old.readyState >= 1)) return;
        const fresh = Array.from(document.querySelectorAll("video")).find((node) =>
          node !== old && node.readyState >= 1 && videoRect(node));
        if (!fresh) continue;
        switchVideo(fresh);
        return;
      }
    }
    function switchVideo(fresh) {
      const old = video;
      releaseVideo();
      old.pause();
      try {
        bindVideo(fresh);
        fresh.play().catch(() => {});
        if (boost !== 1) void setBoost(boost);
      } catch { closePip(pip, "video"); }
    }

    function cycleLoop() {
      if (!seekable()) return;
      const now = video.currentTime;
      if (!loop) {
        loop = { start: now };
        flash("A: " + showTime(now));
      } else if (loop.end === undefined && now > loop.start + .5) {
        loop.end = now;
        flash("Ulang " + showTime(loop.start) + "–" + showTime(now));
      } else {
        loop = null;
        flash("Ulang A–B mati");
      }
      showLoop();
      refreshPanel();
    }
    function showLoop() {
      loopMark.hidden = !loop || !seekable();
      if (loopMark.hidden) return;
      loopMark.style.left = loop.start / video.duration * 100 + "%";
      loopMark.style.width = ((loop.end ?? loop.start) - loop.start) / video.duration * 100 + "%";
    }

    function setSleep(value) {
      sleep = value === "off" ? null : { value, at: value === "end" ? 0 : Date.now() + Number(value) * 60000 };
      flash(!sleep ? "Timer tidur mati" : value === "end" ? "Berhenti di akhir video" : "Berhenti dalam " + value + " menit");
      refreshPanel();
    }
    function fallAsleep() {
      sleep = null;
      video.pause();
      flash("Timer tidur: dijeda");
      refreshPanel();
    }

    function takeScreenshot() {
      const width = video.videoWidth;
      const height = video.videoHeight;
      if (!width || !height) return;
      const canvas = element(doc, "canvas");
      canvas.width = width;
      canvas.height = height;
      const source = video instanceof SenjaRemoteVideo ? surface.querySelector("canvas.remote-video") : video;
      const failed = () => notifyPlayer("Situs ini tidak mengizinkan screenshot.");
      try {
        canvas.getContext("2d").drawImage(source, 0, 0, width, height);
        canvas.toBlob((blob) => {
          if (!blob) return failed();
          const link = element(doc, "a");
          link.href = pip.URL.createObjectURL(blob);
          link.download = "Floaty " + siteKey + " " + showTime(video.currentTime).replaceAll(":", ".") + ".png";
          link.click();
          pip.setTimeout(() => pip.URL.revokeObjectURL(link.href), 20000);
          flash("Screenshot disimpan");
        }, "image/png");
      } catch { failed(); }
    }

    async function setBoost(level) {
      let ok;
      if (video instanceof SenjaRemoteVideo) ok = await video.setBoost(level);
      else ok = await senjaSetBoost(video, level).then(() => true, () => false);
      if (pip.closed) return;
      if (ok) {
        boost = level;
        flash("Penguat suara " + level * 100 + "%");
      } else notifyPlayer("Suara tidak bisa dikuatkan di situs ini.");
      refreshPanel();
    }

    function setCaptionDelay(value) {
      captionDelay = Math.round(Math.min(10, Math.max(-10, value)) * 100) / 100;
      if (video instanceof SenjaRemoteVideo) video.captionDelay = captionDelay;
      refreshPanel();
    }

    function currentKey() {
      return video instanceof SenjaRemoteVideo ? senjaPageKey() + "|" + video.label : senjaVideoLabel();
    }
    function savePosition() {
      if (!videoKey || !settings.resume || !resumeBar.hidden || !seekable() || video.currentTime < 30) return;
      lastSave = performance.now();
      try { senjaSavePosition(videoKey, video.currentTime, video.duration).catch(() => {}); } catch {}
    }
    async function offerResume() {
      const key = videoKey;
      const saved = await senjaLoadPosition(key, video.duration).catch(() => 0);
      if (pip.closed || key !== videoKey || saved < 60 || video.currentTime > 60) return;
      resumeTime = saved;
      resumeButton.textContent = "Lanjut dari " + showTime(saved);
      resumeBar.hidden = false;
      resumeTimer = setTimeout(hideResume, 12000);
    }

    // Runs ten times a second while the window is open.
    function updateTools() {
      const now = performance.now();
      watchStall(now);
      if (senjaReels) {
        watchReel(now);
        evenVolume();
      }
      const remote = video instanceof SenjaRemoteVideo;
      const serial = localSerial + ":" + (remote ? video.serial : "");
      if (serial !== seenSerial) {
        const first = seenSerial === undefined;
        seenSerial = serial;
        videoKey = "";
        keyCheck = now + 1500;
        loop = null;
        captionDelay = 0;
        showLoop();
        hideResume();
        refreshPanel();
        // "End of video" also covers sites that jump to the next episode early.
        if (!first && sleep?.value === "end" && now - manualNext > 20000) fallAsleep();
      }
      if (!videoKey && now > keyCheck && settings.resume && !meetPreview && !isShortsPage() &&
          seekable() && video.duration > 300) {
        videoKey = currentKey();
        lastSave = now;
        void offerResume();
      }
      if (now - lastSave > 10000 && !video.paused) savePosition();
      if (now > nextCheck) {
        nextCheck = now + 1000;
        if (senjaReels) {
          updateReel();
          if (isShortsPage() && skipAd()) return;
        }
        if (now > claimAt) {
          claimAt = now + 5000;
          claimPip();
        }
        next.hidden = isShortsPage() || meetPreview || !(remote ? video.hasNext : senjaNextButton());
        // The site moved on to another <video> and left ours empty.
        if (!remote && !meetPreview && !isShortsPage() && video.readyState === 0) {
          const fresh = playingVideo();
          if (fresh && fresh !== video) {
            switchVideo(fresh);
            return;
          }
        }
      }
      if (loop?.end !== undefined && now > loopJump &&
          (video.currentTime >= loop.end || video.currentTime < loop.start - 1)) {
        loopJump = now + 500;
        video.currentTime = loop.start;
      }
      if (sleep && !video.paused && (sleep.value === "end"
        ? seekable() && video.duration - video.currentTime < 1.2 * video.playbackRate : Date.now() >= sleep.at)) fallAsleep();
    }

    // Window commands and global shortcuts need the Windows helper.
    async function askHelper(type, extra) {
      let reply;
      try { reply = await chrome.runtime.sendMessage({ type, ...extra }); } catch {}
      if (!reply?.ok && !pip.closed) notifyPlayer("Helper belum terhubung. Pasang helper Floaty untuk Windows.");
      return reply?.ok === true;
    }
    function connectHelper() {
      try {
        helperPort = chrome.runtime.connect({ name: "senja-pip" });
        helperPort.onDisconnect.addListener(() => { helperPort = null; setFullWindow(null); });
        helperPort.onMessage.addListener(({ key }) => {
          if (pip.closed) return;
          const say = (text) => { if (text) flash(text); };
          const actions = {
            play: () => { say(video.paused ? "Putar" : "Jeda"); togglePlay(); },
            back: () => seekRipple(false), forward: () => seekRipple(true),
            louder: () => { if (!meetPreview) changeVolume(.05); }, quieter: () => { if (!meetPreview) changeVolume(-.05); },
            next: nextEpisode,
            "full-on": () => setFullWindow(true), "full-off": () => setFullWindow(false),
            "through-on": () => { clickThrough = true; refreshPanel(); say("Tembus klik aktif"); },
            "through-off": () => { clickThrough = false; refreshPanel(); say("Tembus klik mati"); },
          };
          actions[key]?.();
        });
      } catch { helperPort = null; }
    }
    let opacityTimer;
    function setOpacity(percent) {
      opacity = percent;
      clearTimeout(opacityTimer);
      opacityTimer = setTimeout(() => {
        if (!pip.closed) void askHelper("senja-opacity", { percent: opacity, through: clickThrough });
      }, 120);
    }
    async function setClickThrough(on) {
      if (on && !helperPort) {
        notifyPlayer("Helper belum terhubung. Pasang helper Floaty untuk Windows.");
        refreshPanel();
        return;
      }
      if (await askHelper("senja-opacity", { percent: opacity, through: on })) {
        clickThrough = on;
        if (on) {
          closePanel();
          notifyPlayer("Klik menembus PiP. Tekan Ctrl+Alt+T untuk mematikan.");
        }
      }
      refreshPanel();
    }

    // ---- Quick settings panel behind the sliders icon.
    const panel = element(doc, "div", "panel");
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Panel pengaturan");
    const settingsButton = button(doc, "Pengaturan cepat", "settings", () => {
      panel.hidden = !panel.hidden;
      settingsButton.setAttribute("aria-expanded", !panel.hidden);
      if (!panel.hidden) refreshPanel();
      showControls();
    });
    settingsButton.setAttribute("aria-expanded", "false");
    const tabs = element(doc, "div", "tabs");
    tabs.setAttribute("role", "tablist");
    panel.append(tabs);
    let page;
    function panelPage(name) {
      const own = page = element(doc, "div", "page");
      own.setAttribute("role", "tabpanel");
      own.setAttribute("aria-label", name);
      const tab = button(doc, name, null, () => openPage(own));
      tab.textContent = name;
      tab.setAttribute("role", "tab");
      own.tab = tab;
      tabs.append(tab);
      panel.append(own);
    }
    function openPage(wanted) {
      for (const entry of panel.querySelectorAll(".page")) {
        entry.hidden = entry !== wanted;
        entry.tab.setAttribute("aria-selected", entry === wanted);
      }
    }
    function panelRow(text, control) {
      const line = element(doc, "div", "prow");
      line.append(element(doc, "span", "", text), control);
      page.append(line);
      return control;
    }
    function panelSwitch(text, onChange) {
      const line = element(doc, "label", "prow");
      const input = element(doc, "input", "switch");
      input.type = "checkbox";
      input.addEventListener("change", () => onChange(input.checked));
      line.append(element(doc, "span", "", text), input);
      page.append(line);
      return input;
    }
    function panelChoice(text, options, onPick) {
      const group = element(doc, "div", "seg");
      group.setAttribute("role", "radiogroup");
      group.setAttribute("aria-label", text);
      for (const [value, name] of options) {
        const option = button(doc, text + " " + name, null, () => onPick(value));
        option.textContent = name;
        option.dataset.value = value;
        option.setAttribute("role", "radio");
        group.append(option);
      }
      return panelRow(text, group);
    }
    const pick = (group, value) => {
      for (const option of group.children) option.setAttribute("aria-checked", option.dataset.value === String(value));
    };
    function panelRange(text, min, max, step, onInput) {
      const input = slider(doc, text, String(max), String(step));
      input.min = min;
      input.addEventListener("input", () => onInput(Number(input.value)));
      return panelRow(text, input);
    }
    function panelButton(text, onClick) {
      const node = button(doc, text, null, onClick);
      const value = element(doc, "span");
      node.className = "wide";
      node.append(element(doc, "span", "", text), value);
      page.append(node);
      return value;
    }

    panelPage("Umum");
    const firstPage = page;
    const rateGroup = panelChoice("Kecepatan", RATES.map((value) => [value, String(value).replace(".", ",")]), (value) => {
      video.playbackRate = value;
      flash("Kecepatan " + String(value).replace(".", ",") + "×");
      if (settings.rememberRate && !meetPreview) remember({ rate: value });
      refreshPanel();
    });
    function chooseRate() {
      if (panel.hidden) settingsButton.click();
      openPage(firstPage);
      (rateGroup.querySelector("[aria-checked=true]") || rateGroup.firstElementChild).focus();
    }
    const sitePip = panelSwitch("Auto-PiP di situs ini", (on) => {
      remember({ autoPip: on });
      updateAutoPip();
      flash(on ? "Auto-PiP aktif di situs ini" : "Auto-PiP mati di situs ini");
    });
    const sitePipHint = element(doc, "div", "hint");
    page.append(sitePipHint);
    const panelResume = panelSwitch("Tawarkan lanjut posisi", (on) => saveSetting({ resume: on }));
    const stepGroup = panelChoice("Lompatan", SENJA_SEEK_STEPS.map((step) => [step, step + "s"]), (step) => {
      saveSetting({ seekStep: step });
      sync();
      refreshPanel();
    });
    const more = button(doc, "Buka semua pengaturan", null, () => send("senja-options"));
    more.className = "more";
    more.textContent = "Semua pengaturan ↗";
    page.append(more);

    // Only on Shorts, Reels and TikTok.
    panelPage("Reels");
    const reelsPage = page;
    const panelScroll = panelSwitch("Auto-scroll", setAutoScroll);
    const reelChoice = (text, key, names) => panelChoice(text, SENJA_CHOICES[key].map((value, n) => [value, names[n]]), (value) => {
      saveSetting({ [key]: value });
      refreshPanel();
    });
    const repeatGroup = reelChoice("Ulang", "reelRepeat", ["1×", "2×", "3×"]);
    const maxGroup = reelChoice("Maks", "reelMax", ["Off", "15s", "30s", "60s"]);
    const adsSwitch = panelSwitch("Lewati iklan", (on) => saveSetting({ reelSkipAds: on }));
    page.append(element(doc, "div", "hint", "Ulang, Maks, dan Lewati iklan berlaku saat auto-scroll menyala."));
    const levelSwitch = panelSwitch("Volume rata", (on) => {
      saveSetting({ reelLevel: on });
      levelRefused = false;
    });
    const limitGroup = reelChoice("Berhenti", "reelLimit", ["Off", "10", "20", "15m", "30m"]);
    page.append(element(doc, "div", "hint", "Setelah 10/20 video, atau 15/30 menit."));
    const history = button(doc, "Buka riwayat reels", null, () => send("senja-options", { section: "riwayat" }));
    history.className = "more";
    history.textContent = "Riwayat reels ↗";
    page.append(history);

    panelPage("Subtitle");
    const captionRange = (text, key, step) => panelRange(text, ...SENJA_RANGES[key], step, (value) => {
      saveSetting({ [key]: value });
      applyCaptionStyle();
    });
    const capSize = captionRange("Ukuran", "capSize", 10);
    const capBottom = captionRange("Posisi", "capBottom", 2);
    const capBg = captionRange("Latar", "capBg", 10);
    const delayStep = element(doc, "div", "step");
    const delayValue = button(doc, "Kembalikan waktu subtitle ke 0", null, () => setCaptionDelay(0));
    delayValue.classList.add("value");
    const earlier = button(doc, "Subtitle lebih cepat", null, () => setCaptionDelay(captionDelay - .25));
    const later = button(doc, "Subtitle lebih lambat", null, () => setCaptionDelay(captionDelay + .25));
    earlier.textContent = "−";
    later.textContent = "+";
    delayStep.append(earlier, delayValue, later);
    panelRow("Geser waktu", delayStep);
    page.append(element(doc, "div", "hint", "+ lebih lambat, − lebih cepat. Minus hanya untuk subtitle native."));

    panelPage("Jendela");
    const corners = element(doc, "div", "corners");
    ["kiri atas", "kanan atas", "kiri bawah", "kanan bawah"].forEach((name, corner) => {
      const node = button(doc, "Tempel ke " + name, null, () => void askHelper("senja-corner", { corner }));
      node.style.setProperty(corner < 2 ? "--t" : "--b", "2px");
      node.style.setProperty(corner % 2 ? "--r" : "--l", "2px");
      corners.append(node);
    });
    panelRow("Tempel ke sudut", corners);
    panelChoice("Ukuran", [[0, "Kecil"], [1, "Sedang"], [2, "Besar"]], (size) => {
      const ratio = reportedRatio || pip.innerWidth / pip.innerHeight;
      commitSize((ratio < 1 ? [180, 240, 340] : [320, 480, 760])[size], ratio);
    });
    const opacityRange = panelRange("Transparan", 30, 100, 5, setOpacity);
    const throughSwitch = panelSwitch("Tembus klik", (on) => void setClickThrough(on));
    page.append(element(doc, "div", "hint", "Ctrl+Alt+T menyalakan atau mematikan tembus klik."));

    panelPage("Alat");
    const boostGroup = panelChoice("Suara", [[1, "100"], [1.5, "150"], [2, "200"], [3, "300"]], (level) => void setBoost(level));
    const sleepGroup = panelChoice("Tidur", [["off", "Off"], [15, "15"], [30, "30"], [60, "60"], ["end", "Akhir"]], setSleep);
    const loopValue = panelButton("Ulang bagian A–B", cycleLoop);
    panelButton("Screenshot", takeScreenshot).textContent = "C";
    openPage(isShortsPage() ? reelsPage : firstPage);

    function refreshPanel() {
      if (panel.hidden) return;
      const embedded = video instanceof SenjaRemoteVideo;
      sitePip.checked = !embedded && senjaAutoPipForSite(siteKey, site);
      sitePip.disabled = !settings.autoPip || embedded;
      sitePipHint.hidden = settings.autoPip && !embedded;
      sitePipHint.textContent = embedded ? "Browser tidak mengizinkan Auto-PiP untuk video di dalam iframe."
        : "Auto-PiP dimatikan untuk semua situs di Pengaturan.";
      reelsPage.tab.hidden = !isShortsPage();
      if (reelsPage.tab.hidden && !reelsPage.hidden) openPage(firstPage);
      pick(rateGroup, video.playbackRate);
      panelScroll.checked = settings.autoScroll;
      pick(repeatGroup, settings.reelRepeat);
      pick(maxGroup, settings.reelMax);
      adsSwitch.checked = settings.reelSkipAds;
      levelSwitch.checked = settings.reelLevel;
      pick(limitGroup, settings.reelLimit);
      panelResume.checked = settings.resume;
      pick(stepGroup, settings.seekStep);
      capSize.value = settings.capSize;
      capBottom.value = settings.capBottom;
      capBg.value = settings.capBg;
      delayValue.textContent = (captionDelay > 0 ? "+" : "") + captionDelay.toFixed(2).replace(".", ",") + " s";
      opacityRange.value = opacity;
      throughSwitch.checked = clickThrough;
      pick(boostGroup, boost);
      for (const option of boostGroup.children) option.disabled = meetPreview;
      pick(sleepGroup, sleep?.value ?? "off");
      loopValue.textContent = !loop ? "Tandai A" : loop.end === undefined ? "Tandai B" : "Matikan";
    }
    function closePanel() {
      if (panel.hidden) return false;
      panel.hidden = true;
      settingsButton.setAttribute("aria-expanded", "false");
      return true;
    }

    // The navigation appears on hover. A click overrides that: "pinned" keeps it on screen until the
    // next click or until the pointer leaves, "hidden" keeps it away until the next click.
    let navMode = "auto";
    let navShownAt = -Infinity;
    let pressedVisible = false;
    function showControls() {
      if (navMode === "hidden" && panel.hidden) return;
      if (!player.dataset.controls) navShownAt = performance.now();
      player.dataset.controls = "visible";
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        if (navMode !== "pinned" && !scrubbing && panel.hidden && !player.querySelector(":focus-visible")) hideControls();
      }, 1550);
    }

    function hideControls() {
      clearTimeout(hideTimer);
      if (navMode === "pinned") navMode = "auto";
      delete player.dataset.controls;
    }

    function setNavigation(show) {
      navMode = show ? "pinned" : "hidden";
      if (show) {
        showControls();
        return;
      }
      if (player.contains(doc.activeElement)) doc.activeElement.blur();
      hideControls();
    }

    // Everything sits on one floating dock; the settings open inside it, upwards.
    topButtons.append(back, minimize, close);
    top.append(origin, topButtons);
    volumeGroup.append(mute, volume);
    play.classList.add("play");
    for (const node of [rewind, forward]) node.classList.add("seek");
    for (const node of [likeButton, saveButton, linkButton, autoScrollButton]) node.classList.add("reel");
    subtitles.classList.add("cc");
    expand.classList.add("expand");
    end.append(skip, next, likeButton, saveButton, linkButton, autoScrollButton, volumeGroup, subtitles, settingsButton, expand);
    const track = element(doc, "div", "track");
    track.append(loopMark, timeline);
    row.append(rewind, play, forward, time, track, end);
    bottom.append(panel, row);
    shortControls.append(previousShort, nextShort);
    player.append(surface, spinner, caption, reelInfo, ripple, miniProgress, gradient, top, shortControls,
      bottom, grip, resizePreview, osd, status, resumeBar, limitBar);
    // Subtitles and messages stay clear of the dock, whatever its height.
    let dockHeight = 0;
    const dockSize = new pip.ResizeObserver(() => {
      dockHeight = bottom.offsetHeight;
      player.style.setProperty("--dock", dockHeight + "px");
      player.style.setProperty("--row", row.offsetHeight + "px");
    });
    dockSize.observe(bottom);
    dockSize.observe(row);
    doc.body.replaceChildren(player);
    pip.addEventListener("pagehide", () => {
      savePosition();
      releasePip();
      noteClosed(pip, autoOpened);
      helperPort?.disconnect();
      clearTimeout(hideTimer);
      clearTimeout(statusTimer);
      clearTimeout(osdTimer);
      clearTimeout(rippleTimer);
      events.abort();
      releaseVideo();
      senjaReels?.drive(false);
      if (activePlayer === pip) {
        activePlayer = null;
        autoOpened = false;
      }
    }, { once: true });
    senjaReels?.drive(true);
    // Its place in the page is only known before it moves here.
    const firstSpot = isShortsPage() ? senjaReels.itemOf(video) : null;
    bindVideo(video);
    if (isShortsPage()) startReel(firstSpot);
    // Site subtitles change between timeupdate events; the tools below need the same pace.
    pip.setInterval(() => {
      updateCaption();
      updateTools();
    }, 100);
    connectHelper();
    for (const event of ["pointerenter", "pointermove", "focusin"]) {
      player.addEventListener(event, showControls);
    }
    player.addEventListener("pointerleave", () => {
      if (!scrubbing) hideControls();
    });
    pip.addEventListener("blur", () => {
      if (!scrubbing) hideControls();
    }, { signal });
    pip.addEventListener("resize", updateGrip, { signal });
    let sizeTimer;
    pip.addEventListener("resize", () => {
      clearTimeout(sizeTimer);
      sizeTimer = setTimeout(() => {
        if (!settings.rememberSize || pip.closed) return;
        const full = isFullWindow();
        const tall = (reportedRatio || pip.innerWidth / pip.innerHeight) < 1;
        if (!full && pip.innerWidth >= 145) remember({ [tall ? "tallWidth" : "width"]: pip.innerWidth });
      }, 600);
    }, { signal });
    // Live resize: the helper follows the cursor from an edge or corner and keeps the video ratio.
    function startLiveResize(event, edge) {
      try {
        return chrome.runtime.sendMessage({
          type: "senja-grow", ...spotInWindow(pip, event.clientX, event.clientY), edge,
          width: video.videoWidth || pip.innerWidth, height: video.videoHeight || pip.innerHeight,
        }).then((reply) => reply?.ok === true).catch(() => false);
      } catch {
        return Promise.resolve(false);
      }
    }
    grip.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || drag || switchingShort) return;
      const ratio = reportedRatio || pip.innerWidth / pip.innerHeight;
      const current = { id: event.pointerId, x: event.clientX, y: event.clientY,
        start: pip.innerWidth, width: pip.innerWidth, ratio, live: false };
      drag = current;
      grip.setPointerCapture(event.pointerId);
      resizePreview.hidden = false;
      resizePreview.textContent = pip.innerWidth + " × " + pip.innerHeight;
      event.preventDefault();
      // Without the helper, fall back to the preview and resize on release.
      void startLiveResize(event, 12).then((ok) => {
        if (!ok || drag !== current) return;
        current.live = true;
        resizePreview.hidden = true;
      });
    });
    grip.addEventListener("pointermove", (event) => {
      if (drag?.id !== event.pointerId || drag.live) return;
      const x = event.clientX - drag.x;
      const y = (event.clientY - drag.y) * drag.ratio;
      const size = targetSize(drag.start + (Math.abs(x) > Math.abs(y) ? x : y), drag.ratio);
      drag.width = size.width;
      resizePreview.textContent = size.width + " × " + size.height;
      showControls();
    });
    grip.addEventListener("pointerup", (event) => {
      if (drag?.id !== event.pointerId) return;
      if (!drag.live && Math.abs(drag.width - drag.start) >= 3) commitSize(drag.width, drag.ratio);
      drag = null;
      resizePreview.hidden = true;
      showControls();
    });
    for (const name of ["pointercancel", "lostpointercapture"]) grip.addEventListener(name, () => {
      drag = null;
      resizePreview.hidden = true;
    });
    grip.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      event.stopPropagation();
      commitSize(pip.innerWidth + (event.key === "ArrowRight" ? 32 : -32),
        reportedRatio || pip.innerWidth / pip.innerHeight);
    });
    player.addEventListener("wheel", (event) => {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
          event.target.matches?.("input,select")) return;
      if (!isShortsPage()) {
        if (meetPreview) return;
        event.preventDefault();
        // One mouse notch (~100px) is 10%; trackpads accumulate small deltas.
        volumeWheel -= event.deltaY * (event.deltaMode === 0 ? 1 : 34);
        const steps = Math.trunc(volumeWheel / 50);
        if (!steps) return;
        volumeWheel -= steps * 50;
        showControls();
        changeVolume(steps * .05);
        return;
      }
      event.preventDefault();
      if (switchingShort || performance.now() - lastWheel < 420) return;
      shortWheel += event.deltaY * (event.deltaMode === 0 ? 1 : 34);
      if (Math.abs(shortWheel) < 28) return;
      const previous = shortWheel < 0;
      shortWheel = 0;
      lastWheel = performance.now();
      showControls();
      void changeShort(previous);
    }, { passive: false });
    // Holding the video plays it at double speed until the release. Moving turns the hold into a drag.
    const speedBadge = element(doc, "div", "speed");
    speedBadge.hidden = true;
    player.append(speedBadge);
    function startHold() {
      if (!press || video.paused || meetPreview || switchingShort || pip.closed) return;
      hold = { video, rate: video.playbackRate };
      const fast = hold.rate >= 2 ? 3 : 2;
      video.playbackRate = fast;
      speedBadge.textContent = fast + "× ▸▸";
      speedBadge.hidden = false;
    }
    // Press anywhere and drag to move the window; the helper follows the cursor. Buttons count too:
    // only a press that stays in place clicks them.
    let press = null;
    let dragged = false;
    let clickTimer;
    let ignoreClick = false;
    const usesPointer = "input,select,.panel,.resume,.resize-grip";
    player.addEventListener("pointerdown", (event) => {
      // Decide before this press changes anything whether the navigation counts as visible.
      const shownByThisMove = performance.now() - navShownAt < 350;
      pressedVisible = Boolean(player.dataset.controls) && !shownByThisMove;
      ignoreClick = !event.target.closest(".bottom,button") && closePanel();
      dragged = false;
      if (event.button !== 0 || event.pointerType === "touch" || event.target.closest(usesPointer)) return;
      press = { id: event.pointerId, x: event.clientX, y: event.clientY };
      if (onVideo(event)) holdTimer = setTimeout(startHold, 450);
    });
    // Listening on the window keeps fast drags that leave the video before the first move arrives.
    pip.addEventListener("pointermove", (event) => {
      if (!press || press.id !== event.pointerId ||
          Math.hypot(event.clientX - press.x, event.clientY - press.y) < 5) return;
      const { x, y } = press;
      press = null;
      endHold();
      dragged = true;
      if (isFullWindow()) return;
      try {
        chrome.runtime.sendMessage({ type: "senja-drag", ...spotInWindow(pip, x, y) })
          .then((reply) => {
            if (!reply?.ok && !pip.closed) notifyPlayer("Helper belum terhubung. Tekan Ctrl+Alt+H untuk menampilkan bar.");
          }).catch(() => {});
      } catch {}
    }, { signal });
    for (const name of ["pointerup", "pointercancel"]) pip.addEventListener(name, () => {
      press = null;
      // The release of a hold is not a click.
      if (endHold()) dragged = true;
    }, { signal });
    pip.addEventListener("blur", () => endHold(), { signal });
    // The release after a drag must not press the button it started on.
    player.addEventListener("click", (event) => {
      if (!dragged || event.detail === 0) return;
      dragged = false;
      ignoreClick = false;
      event.stopImmediatePropagation();
      event.preventDefault();
    }, true);
    // Text selection and native image dragging would take the pointer away from the window drag.
    for (const name of ["dragstart", "selectstart"]) {
      doc.addEventListener(name, (event) => {
        if (!event.target.closest?.("input,select")) event.preventDefault();
      }, { signal });
    }
    // Edges (7px) and corners (14px) of the window resize it, like a normal window frame.
    const edgeCursors = { 1: "ew-resize", 4: "ew-resize", 2: "ns-resize", 8: "ns-resize",
      3: "nwse-resize", 12: "nwse-resize", 6: "nesw-resize", 9: "nesw-resize" };
    function edgeAt(event) {
      if (event.target.closest?.("button,input,select,.panel") || isFullWindow()) return 0;
      const { clientX: x, clientY: y } = event;
      const width = pip.innerWidth;
      const height = pip.innerHeight;
      const near = (limit) => (x <= limit ? 1 : x >= width - limit ? 4 : 0) |
        (y <= limit ? 2 : y >= height - limit ? 8 : 0);
      const corner = near(14);
      if ((corner & 5) && (corner & 10)) return corner;
      return near(7);
    }
    player.addEventListener("pointermove", (event) => {
      if (event.buttons) return;
      player.style.cursor = edgeCursors[edgeAt(event)] || "";
    });
    player.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || event.pointerType === "touch") return;
      const edge = edgeAt(event);
      if (!edge) return;
      event.stopPropagation();
      event.preventDefault();
      closePanel();
      dragged = true;
      void startLiveResize(event, edge).then((ok) => {
        if (!ok && !pip.closed) notifyPlayer("Helper belum terhubung. Tekan Ctrl+Alt+H untuk menampilkan bar.");
      });
    }, true);
    // One click shows or hides the navigation, a double click toggles fullscreen. Only the pause
    // button (or Space) pauses.
    const onVideo = (event) => !event.target.closest("button,.bottom,.shorts," + usesPointer);
    player.addEventListener("click", (event) => {
      if (!onVideo(event) || event.detail > 1) return;
      clearTimeout(clickTimer);
      if (ignoreClick) return;
      const show = !pressedVisible;
      clickTimer = setTimeout(() => setNavigation(show), 220);
    });
    player.addEventListener("dblclick", (event) => {
      if (!onVideo(event)) return;
      clearTimeout(clickTimer);
      void fullscreen();
    });
    pip.addEventListener("pagehide", () => clearTimeout(clickTimer), { once: true });
    timeline.addEventListener("pointerdown", () => { scrubbing = true; });
    for (const event of ["pointerup", "pointercancel", "change", "blur"]) {
      timeline.addEventListener(event, () => { scrubbing = false; showControls(); });
    }
    timeline.addEventListener("input", () => {
      if (!seekable()) return;
      timeline.style.setProperty("--progress", Number(timeline.value) * 100 + "%");
      video.currentTime = Number(timeline.value) * video.duration;
    });
    volume.addEventListener("input", () => {
      video.volume = Number(volume.value);
      video.muted = video.volume === 0;
      saveVolume();
    });
    doc.addEventListener("keydown", (event) => {
      showControls();
      if (event.key === "Escape") {
        if (closePanel()) settingsButton.focus();
        else closePip(pip, "user");
        return;
      }
      if (event.target.matches?.("input,select") || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === " " && event.target.matches?.("button")) return;
      if ((event.key === "ArrowUp" || event.key === "ArrowDown") && isShortsPage()) {
        event.preventDefault();
        if (!event.repeat) void changeShort(event.key === "ArrowUp");
        return;
      }
      const actions = {
        " ": togglePlay, ArrowLeft: () => seekRipple(false), ArrowRight: () => seekRipple(true),
        ArrowUp: () => { if (!meetPreview) changeVolume(.05); },
        ArrowDown: () => { if (!meetPreview) changeVolume(-.05); },
        m: () => { if (!meetPreview) toggleMute(); }, f: fullscreen,
        k: chooseRate,
        ...(isShortsPage() && { l: () => void pressReel("like"), d: () => void pressReel("save") }),
        n: nextEpisode, s: skipOpening, b: cycleLoop, c: takeScreenshot,
      };
      const action = actions[event.key.length === 1 ? event.key.toLowerCase() : event.key];
      if (!action) return;
      event.preventDefault();
      action();
    }, { signal });
    showControls();
    updateGrip();
    // Some browsers (Dia) finish building the PiP window late; ask the helper again.
    for (const delay of [1200, 3000]) {
      pip.setTimeout(() => {
        if (pip.closed) return;
        send("senja-clean-frame");
        reportAspect(null, true);
      }, delay);
    }
    sync();
  }

  const FRAME_CSS = "\
    :host{all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .25s;color-scheme:dark}\
    :host([data-on]){opacity:1}\
    .bar{position:absolute;top:8px;right:8px;display:flex;gap:2px;padding:2px;border-radius:13px;background:#17131ac7}\
    button{all:unset;display:grid;place-items:center;width:28px;height:28px;border-radius:11px;color:#f6f1f4;\
    font:13px/1 system-ui,sans-serif;cursor:pointer;transition:background .2s}button:hover{background:#ffffff1f}button:focus-visible{outline:2px solid #fff}\
    :host([data-on]) button,:host([data-on]) .grip{pointer-events:auto}\
    .grip{position:absolute;right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;touch-action:none}\
    .grip::after{content:'';position:absolute;right:4px;bottom:4px;width:9px;height:9px;border:solid #fffc;border-width:0 2px 2px 0;border-radius:0 0 9px 0}\
    @media (prefers-reduced-motion:reduce){:host,button{transition:none}}";

  const BADGE_CSS = "\
    :host{all:initial;position:fixed;z-index:2147483647;color-scheme:dark}\
    :host([hidden]){display:none}\
    button{all:unset;display:grid;place-items:center;width:40px;height:34px;box-sizing:border-box;\
    background:#17131ae0;border-radius:12px;color:#f6f1f4;cursor:pointer;\
    box-shadow:0 0 0 1px #ffffff2b,0 4px 16px #0006;transition:background .2s,color .2s,transform .2s}\
    button:hover{background:#ff9a76;color:#17131a}button:active{transform:scale(.94)}button:focus-visible{outline:2px solid white}\
    svg{width:20px;height:20px}@media (prefers-reduced-motion:reduce){button{transition:none}}";

  const PLAYER_CSS = "\
    :root{color-scheme:dark;--sun:#ff9a76;--ink:#17131a;--text:#f6f1f4;--ease:cubic-bezier(.2,.9,.25,1);interpolate-size:allow-keywords}\
    *{box-sizing:border-box}[hidden]:not(.panel){display:none!important}\
    body{margin:0;background:#000;color:var(--text);font:12px 'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif;overflow:hidden}\
    html,body,body *{user-select:none;-webkit-user-drag:none}\
    .player,.surface{position:absolute;inset:0;width:100%;height:100%;overflow:hidden}\
    .surface>video:not(.meet-preview){position:absolute!important;inset:0!important;left:0!important;top:0!important;\
    right:0!important;bottom:0!important;width:100%!important;height:100%!important;min-width:0!important;min-height:0!important;\
    max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;transform:none!important;\
    translate:none!important;scale:none!important;object-fit:contain!important;object-position:center!important;\
    display:block!important;visibility:visible!important;pointer-events:none!important}\
    .surface .hold{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none}\
    .surface .remote-video{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:contain;pointer-events:none}\
    .surface .meet-preview{position:absolute;inset:0;display:block;width:100%;height:100%;\
    object-fit:contain;object-position:center;pointer-events:none}\
    .surface .meet-fullscreen{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}\
    .surface[data-captions=off] .remote-overlay{display:none}\
    .controls{opacity:0;pointer-events:none;transition:opacity .26s,translate .38s var(--ease)}\
    .player[data-controls] .controls,.player:has(:focus-visible) .controls{opacity:1;translate:0 0}\
    .player[data-controls] :is(.top,.bottom,.shorts,.resize-grip),\
    .player:has(:focus-visible) :is(.top,.bottom,.shorts,.resize-grip){pointer-events:auto}\
    .gradient{position:absolute;inset:0;z-index:1;background:linear-gradient(#17131a8c,#17131a59 30px,#17131a1f 62px,#17131a00 88px)}\
    button{display:inline-flex;align-items:center;justify-content:center;flex:none;width:30px;min-width:0;height:32px;padding:0;\
    background:transparent;border:0;border-radius:10px;color:inherit;font:600 12px 'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif;cursor:pointer;\
    transition:background .2s,color .2s,scale .2s var(--ease)}\
    button:not(:disabled):hover{background:#ffffff1f}button:not(:disabled):active{scale:.9}\
    button:disabled{opacity:.35;cursor:default}button:focus-visible,input:focus-visible{outline:2px solid #fff;outline-offset:1px}\
    button svg{width:18px;height:18px;pointer-events:none}button[aria-pressed=true],button[aria-expanded=true]{color:var(--sun)}\
    .top{position:absolute;top:4px;left:12px;right:5px;z-index:3;display:flex;align-items:center;justify-content:space-between;gap:8px;translate:0 -10px}\
    .top-buttons{display:flex;flex:none}.top svg{filter:drop-shadow(0 1px 2px #0009)}\
    .site{display:flex;align-items:center;gap:7px;min-width:0;font-weight:600;text-shadow:0 1px 3px #000a}\
    .site-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.site-icon{width:14px;height:14px;border-radius:3px;object-fit:contain;flex:none}\
    .bottom{position:absolute;left:8px;right:8px;bottom:8px;z-index:4;overflow:hidden;border-radius:16px;background:#17131ad9;translate:0 16px}\
    .player[data-controls] .bottom,.player:has(:focus-visible) .bottom{background:#17131ac7;backdrop-filter:blur(20px) saturate(1.3)}\
    .row{display:flex;flex-wrap:wrap;align-items:center;column-gap:1px;padding:3px 6px 5px}\
    .track{position:relative;flex:1 0 100%;order:-1;height:22px;padding:0 5px}\
    .track:has(.timeline[hidden]){display:none}\
    .time{padding:0 6px;white-space:nowrap;font-size:11.5px;font-variant-numeric:tabular-nums}\
    .end{display:flex;align-items:center;justify-content:flex-end;gap:1px;margin-left:auto}\
    button.play{width:36px;height:30px;margin:0 2px;border-radius:11px;background:var(--sun);color:var(--ink)}\
    button.play:not(:disabled):hover{background:#ffb294}\
    .play svg{width:20px;height:20px;animation:floaty-pop .24s var(--ease)}\
    @keyframes floaty-pop{from{opacity:.2;scale:.6}}\
    button.skip{width:auto;padding:0 5px;font-variant-numeric:tabular-nums}\
    .player:not([data-reels]) .reel,.player[data-reels] .seek,.player[data-reels] .cc:disabled{display:none}\
    .player[data-reels] .track{order:0;flex:1 1 0;height:30px;padding:0 4px 0 6px}.player[data-reels] .time{order:0;padding:0 5px 0 2px}\
    .player[data-reels] .play{margin-left:0}.player[data-reels] .row{padding:6px}\
    .player[data-reels] .end{flex:1 0 100%;justify-content:space-between}\
    .player[data-reels] .end>*{flex:1 1 0;max-width:40px}.player[data-reels] .volume button{width:100%}\
    .like svg,.save svg{transition:scale .3s var(--ease)}:is(.like,.save)[aria-pressed=true] svg{fill:currentColor;scale:1.08}\
    .like[aria-pressed=true]{color:#ff7d8a}\
    .shorts{position:absolute;z-index:3;right:8px;top:max(38px,calc((100% - var(--dock,90px) - 8px)/2 - 24px));display:grid;overflow:hidden;\
    border-radius:14px;background:#17131ab8;translate:12px 0}\
    .shorts button{width:36px;height:38px}.shorts[aria-busy=true]{pointer-events:none!important}.shorts[aria-busy=true] svg{opacity:.5}\
    input{accent-color:var(--sun);cursor:pointer;margin:0}\
    .timeline{display:block;width:100%;height:100%;appearance:none;background:transparent;--progress:0%}\
    .timeline::-webkit-slider-runnable-track{height:4px;border-radius:4px;transition:height .16s;\
    background:linear-gradient(to right,var(--sun) var(--progress),#ffffff3d var(--progress))}\
    .timeline::-webkit-slider-thumb{appearance:none;width:12px;height:12px;margin-top:-4px;border-radius:50%;background:#fff;\
    box-shadow:0 1px 4px #0006;transition:scale .2s var(--ease)}\
    .timeline:hover::-webkit-slider-runnable-track{height:6px}.timeline:hover::-webkit-slider-thumb{margin-top:-3px;scale:1.15}\
    .loop-mark{position:absolute;top:50%;height:10px;margin-top:-5px;min-width:2px;border-radius:3px;background:#ffd3c066;\
    box-shadow:-1px 0 #fff,1px 0 #fff;pointer-events:none}\
    .volume{display:flex;align-items:center}.volume input{width:0;opacity:0;transition:width .3s var(--ease),opacity .2s,margin .3s var(--ease)}\
    .player:not([data-reels]) .volume:is(:hover,:focus-within) input{width:58px;margin:0 5px 0 2px;opacity:1}\
    .player[data-reels] .volume input{display:none}\
    .mini-progress{position:absolute;z-index:2;left:0;bottom:0;height:3px;width:var(--played,0%);border-radius:0 3px 3px 0;\
    background:var(--sun);pointer-events:none;transition:opacity .26s}\
    .player[data-controls] .mini-progress,.player:has(:focus-visible) .mini-progress{opacity:0}\
    button.resize-grip{position:absolute;z-index:5;right:0;bottom:0;width:17px;height:17px;border-radius:0;cursor:nwse-resize;touch-action:none;translate:0 0}\
    button.resize-grip:not(:disabled):hover{background:none}button.resize-grip:not(:disabled):active{scale:1}\
    button.resize-grip svg{width:15px;height:15px;filter:drop-shadow(0 0 2px #000a)}\
    .caption{position:absolute;z-index:2;bottom:min(var(--cap-bottom,4%),100% - var(--cap-height,0px) - 4px);left:4%;right:4%;margin:auto;\
    width:max-content;max-width:92%;padding:.25em .55em;border-radius:.35em;line-height:1.28;text-wrap:balance;\
    background:rgb(0 0 0/var(--cap-bg,.8));color:#fff;white-space:pre-line;text-align:center;\
    font-size:14px;text-shadow:0 0 3px #000,0 1px 2px #000;pointer-events:none;transition:bottom .32s var(--ease)}\
    .player[data-controls] .caption,.player:has(:focus-visible) .caption{\
    bottom:min(max(calc(var(--dock,60px) + 14px),var(--cap-bottom,4%)),100% - var(--cap-height,0px) - 4px)}\
    .reel-info{position:absolute;z-index:2;left:14px;right:54px;bottom:14px;display:grid;gap:2px;font-size:12.5px;line-height:1.35;\
    text-shadow:0 0 3px #000,0 1px 3px #000;opacity:0;translate:0 6px;transition:opacity .26s,translate .38s var(--ease),bottom .38s var(--ease);pointer-events:none}\
    .reel-info.show,.player[data-controls] .reel-info{opacity:1;translate:0 0}\
    .reel-info b{font-weight:600;white-space:nowrap}.reel-info :is(b,span){overflow:hidden;text-overflow:ellipsis}\
    .reel-info span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}\
    .player[data-controls] .reel-info,.player:has(:focus-visible) .reel-info{bottom:calc(var(--dock,90px) + 18px)}\
    .player:has(.limit:not([hidden])) .reel-info,.player:has(.panel:not([hidden])) .reel-info{opacity:0}\
    .resume{position:absolute;z-index:3;left:8px;bottom:14px;display:flex;align-items:center;gap:2px;max-width:calc(100% - 16px);padding:4px;border-radius:14px;\
    background:#17131aeb;transition:bottom .38s var(--ease)}\
    .player[data-controls] .resume,.player:has(:focus-visible) .resume{bottom:calc(var(--dock,60px) + 16px)}\
    .resume button{width:auto;height:28px;padding:0 11px}.resume span{padding:0 4px 0 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\
    .resume button:first-child{background:var(--sun);color:var(--ink)}.resume button:first-child:hover{background:#ffb294}\
    .resume button:last-child{padding:0 7px}\
    .status,.osd,.speed,.resize-preview{position:absolute;z-index:6;background:#17131ae6;pointer-events:none;font-variant-numeric:tabular-nums}\
    .status{top:42px;left:8px;max-width:calc(100% - 16px);padding:8px 11px;border-radius:12px;line-height:1.35}\
    .osd,.speed{left:50%;translate:-50% 0;padding:6px 13px;border-radius:12px;font-weight:600;white-space:nowrap}\
    .osd{top:22%}.speed{top:10%}.resize-preview{right:10px;bottom:calc(var(--dock,60px) + 16px);padding:5px 9px;border-radius:10px}\
    .osd.pop{animation:floaty-osd .8s ease forwards}\
    @keyframes floaty-osd{0%{opacity:0;scale:.9}16%{opacity:1;scale:1}72%{opacity:1}100%{opacity:0}}\
    .ripple{position:absolute;z-index:2;top:0;bottom:0;width:36%;display:grid;place-items:center;pointer-events:none;\
    font-weight:600;font-size:13px;text-shadow:0 1px 3px #000;background:radial-gradient(circle at var(--x) 50%,#ff9a7638,#ffffff12 60%,#0000 72%)}\
    .ripple[data-side=left]{left:0;--x:0%}.ripple[data-side=right]{right:0;--x:100%}\
    .ripple.pop{animation:floaty-ripple .65s ease-out forwards}@keyframes floaty-ripple{0%{opacity:0}18%{opacity:1}100%{opacity:0}}\
    .spinner{position:absolute;z-index:2;top:50%;left:50%;width:38px;height:38px;margin:-19px;border-radius:50%;pointer-events:none;\
    border:3px solid #ffffff33;border-top-color:var(--sun);animation:floaty-spin .9s linear infinite}@keyframes floaty-spin{to{rotate:1turn}}\
    .panel{height:auto;max-height:max(72px,calc(100vh - var(--row,60px) - 22px));overflow:hidden auto;scrollbar-width:none;padding:8px 8px 2px;font-size:12px;\
    transition:height .4s var(--ease),padding .4s var(--ease),opacity .24s,display .4s allow-discrete}\
    .panel[hidden]{display:none;height:0;padding-block:0;opacity:0}\
    @starting-style{.panel:not([hidden]){height:0;padding-block:0;opacity:0}}\
    .panel .tabs{display:flex;gap:2px;margin-bottom:4px}\
    .panel .tabs button{flex:1 1 auto;width:auto;height:28px;padding:0 6px;color:#cfc4cd}\
    .panel .tabs button[aria-selected=true]{background:#ffffff1f;color:var(--text)}\
    .panel .page{display:grid;grid-template-columns:minmax(0,1fr)}\
    .panel .prow{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:2px 10px;min-height:34px;padding:2px 6px;border-radius:10px;cursor:pointer}\
    .panel label.prow{flex-wrap:nowrap}.panel label.prow:hover{background:#ffffff0f}.panel div.prow{cursor:default}\
    .panel .hint{padding:0 6px 6px;color:#c4b9c4;font-size:11px;line-height:1.4}\
    .panel input.switch{appearance:none;flex:none;width:34px;height:20px;border-radius:10px;background:#ffffff33;position:relative;transition:background .24s}\
    .panel input.switch::after{content:'';position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:#fff;\
    transition:translate .28s var(--ease),background .24s}\
    .panel input.switch:checked{background:var(--sun)}.panel input.switch:checked::after{translate:14px 0;background:var(--ink)}\
    .panel input.switch:disabled{opacity:.4;cursor:default}\
    .panel .seg{display:flex;flex-wrap:wrap}.panel .seg button{width:auto;min-width:28px;height:26px;padding:0 7px;border-radius:9px;color:#e6dfe5;font-variant-numeric:tabular-nums}\
    .panel .seg button[aria-checked=true]{background:var(--text);color:var(--ink)}\
    .panel input[type=range]{width:min(150px,45vw);height:20px}\
    .panel .step{display:flex;align-items:center}.panel .step button{width:28px;height:26px;background:#ffffff17;border-radius:9px}\
    .panel .step .value{width:auto;min-width:58px;background:none;font-variant-numeric:tabular-nums}\
    .panel .corners{display:grid;grid-template-columns:repeat(4,30px);gap:4px}\
    .panel .corners button{width:30px;height:22px;border-radius:6px;background:#ffffff17;position:relative}\
    .panel .corners button::after{content:'';position:absolute;width:12px;height:8px;border-radius:2.5px;background:var(--sun);\
    top:var(--t,auto);left:var(--l,auto);right:var(--r,auto);bottom:var(--b,auto)}\
    .panel :is(button.wide,button.more){width:100%;height:34px;padding:0 6px;font-weight:400}\
    .panel button.wide{justify-content:space-between}.panel button.wide span:last-child{color:var(--sun);font-weight:600}\
    .panel button.more{justify-content:flex-start;color:var(--sun);font-weight:600}\
    @media(min-width:620px){.player:not([data-reels]) .track{order:0;flex:1 1 0;height:32px;padding:0 6px}.player:not([data-reels]) .row{padding:7px 8px;flex-wrap:nowrap}\
    .panel{padding:10px 12px 0;font-size:13px}.top{top:7px;left:16px;right:9px}.bottom{left:10px;right:10px;bottom:10px;border-radius:18px}}\
    @media(min-width:1000px){body{font-size:14px}button{width:38px;height:40px;font-size:14px}button svg{width:22px;height:22px}button.play{width:46px;height:40px}\
    .play svg{width:25px;height:25px}.time{font-size:14px;padding:0 10px}.bottom{left:50%;right:auto;width:min(1100px,100% - 48px);margin-left:calc(min(1100px,100vw - 48px)/-2);bottom:24px}\
    .panel{font-size:14px}.panel .prow{min-height:42px}}\
    @media(max-width:380px){.player:not([data-reels]) :is(.expand,.total){display:none}button{width:27px}.row{padding-inline:4px}.time{padding:0 4px;font-size:11px}button.play{width:32px}}\
    @media(max-width:260px){.player[data-reels] .expand,.site-name{display:none}.top button{width:26px}.shorts button{width:32px;height:32px}\
    .panel .corners{grid-template-columns:repeat(2,30px)}.panel .tabs button{padding:0 2px;font-size:11px}.reel-info{right:46px;font-size:11.5px}}\
    @media(max-height:300px){.shorts{grid-auto-flow:column;top:40px}.player:has(.panel:not([hidden])) .caption{opacity:0}}\
    .player:has(.resume:not([hidden])) .reel-info{opacity:0}\
    @media(max-height:240px){.player:has(.panel:not([hidden])) .track{display:none}}\
    @media(max-height:300px),(max-width:260px){.player:has(.panel:not([hidden])) .top{opacity:0;pointer-events:none}}\
    @media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important}.osd.pop,.ripple.pop,.play svg{animation:none}}";
})();
