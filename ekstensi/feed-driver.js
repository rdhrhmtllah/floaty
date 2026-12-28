// Runs in the page's own world on TikTok, Instagram and Facebook. Feeds pause their video when their tab
// is hidden. While that video is in the PiP window it is being watched, so the page is told it is visible.
// (Chromium itself keeps drawing a hidden tab while its PiP window is open.) Otherwise nothing is changed.
(() => {
  const told = { hidden: false, visibilityState: "visible" };
  document.addEventListener("senja-feed-on", () => {
    for (const [name, value] of Object.entries(told)) {
      Object.defineProperty(document, name, { configurable: true, get: () => value });
    }
  });
  document.addEventListener("senja-feed-off", () => {
    for (const name of Object.keys(told)) delete document[name];
  });
})();
