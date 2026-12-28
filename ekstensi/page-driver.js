// Runs in the page's own world. Chrome stops requestVideoFrameCallback in a hidden tab, which freezes
// styled (ASS) subtitles. While such a video is in the PiP window, its callbacks are driven from there.
(() => {
  const waiting = new WeakMap();
  let nextId = 1e9;
  let presentedFrames = 0;
  const videoOf = (event) => event.composedPath()[0] instanceof HTMLVideoElement ? event.composedPath()[0] : null;

  document.addEventListener("senja-frames-on", (event) => {
    const video = videoOf(event);
    if (!video || waiting.has(video)) return;
    const callbacks = new Map();
    waiting.set(video, callbacks);
    video.requestVideoFrameCallback = (callback) => {
      callbacks.set(++nextId, callback);
      return nextId;
    };
    video.cancelVideoFrameCallback = (id) => {
      if (!callbacks.delete(id)) HTMLVideoElement.prototype.cancelVideoFrameCallback.call(video, id);
    };
  }, true);

  document.addEventListener("senja-frames-tick", (event) => {
    const video = videoOf(event);
    const callbacks = video && waiting.get(video);
    if (!callbacks?.size) return;
    const pending = [...callbacks.values()];
    callbacks.clear();
    const now = performance.now();
    const metadata = { presentationTime: now, expectedDisplayTime: now, width: video.videoWidth,
      height: video.videoHeight, mediaTime: video.currentTime, presentedFrames: ++presentedFrames };
    for (const callback of pending) {
      try { callback(now, metadata); } catch (error) { reportError(error); }
    }
  }, true);

  document.addEventListener("senja-frames-off", (event) => {
    const video = videoOf(event);
    const callbacks = video && waiting.get(video);
    if (!callbacks) return;
    waiting.delete(video);
    delete video.requestVideoFrameCallback;
    delete video.cancelVideoFrameCallback;
    for (const callback of callbacks.values()) video.requestVideoFrameCallback(callback);
  }, true);
})();
