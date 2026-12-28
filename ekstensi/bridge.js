// Carries a video from a cross-origin iframe into the custom PiP window.
// Only a top-level page may open Document PiP, so the iframe (SenjaFrameShare) sends raw frames,
// playback state and subtitle text over a MessagePort to the top page (SenjaRemoteVideo).

// Subtitle layers drawn as HTML by common players, YouTube and DioStream included.
const SENJA_CAPTION_SELECTORS = [
  ".player-subs", ".ytp-caption-window-container .caption-window", ".jw-text-track-display", ".jw-captions",
  ".vjs-text-track-display", ".plyr__captions", ".shaka-text-container", ".art-subtitle",
  ".dplayer-subtitle", ".fp-captions", ".mejs__captions-text", ".vds-captions", ".vp-captions",
].join(",");

function senjaCueText(cue) {
  try { return cue.getCueAsHTML().textContent; } catch { return cue.text?.replace(/<[^>]+>/g, "") || ""; }
}

// Returns the subtitle the site is drawing now, or "" when there is none.
function senjaSiteCaption(root) {
  const layers = Array.from(root.querySelectorAll(SENJA_CAPTION_SELECTORS));
  const lines = [];
  for (const layer of layers) {
    if (layers.some((other) => other !== layer && other.contains(layer))) continue;
    if (!layer.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const text = layer.innerText.trim();
    if (text && !lines.includes(text)) lines.push(text);
  }
  return lines.join("\n").replace(/\n{2,}/g, "\n").slice(0, 600);
}

// Top page: looks enough like a <video> for the player UI, and draws the received frames.
class SenjaRemoteVideo extends EventTarget {
  #port;
  #output;
  #overlay;
  #state;
  #closed = false;
  #boostReply;
  overlaySeen = false;
  textTracks = Object.assign(new EventTarget(), { length: 0 });

  constructor(state) {
    super();
    this.#state = state;
  }

  connect(port) {
    if (this.#closed) {
      port.postMessage({ kind: "close" });
      return;
    }
    this.#port = port;
    port.onmessage = ({ data }) => {
      if (data.kind === "frame") this.#draw(data);
      else if (data.kind === "state") this.#update(data.state);
      else if (data.kind === "overlay") this.#drawOverlay(data);
      else if (data.kind === "boost") this.#boostReply?.(data.ok);
      else if (data.kind === "close") {
        this.goneWhy = data.why;
        this.dispatchEvent(new Event("senja-gone"));
      }
    };
  }

  get connected() { return Boolean(this.#port); }

  attach(surface) {
    const canvas = surface.ownerDocument.createElement("canvas");
    canvas.className = "remote-video";
    this.#output = canvas.getContext("2d", { alpha: false });
    const overlay = surface.ownerDocument.createElement("canvas");
    overlay.className = "remote-video remote-overlay";
    this.#overlay = overlay.getContext("2d");
    surface.prepend(canvas, overlay);
    // The PiP window asks for each picture: it keeps its full rate while the tab is hidden.
    const view = surface.ownerDocument.defaultView;
    const tick = () => {
      if (this.#closed) return;
      this.#port?.postMessage({ kind: "tick" });
      view.requestAnimationFrame(tick);
    };
    view.requestAnimationFrame(tick);
    return () => {
      this.#closed = true;
      this.#port?.postMessage({ kind: "close" });
      this.#port = undefined;
      this.#boostReply?.(false);
      canvas.remove();
      overlay.remove();
    };
  }

  // Styled subtitles arrive as a transparent picture, placed relative to the video.
  #drawOverlay({ bitmap, box }) {
    const { canvas } = this.#overlay;
    if (!bitmap) {
      this.#overlay.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    this.overlaySeen = true;
    const { videoWidth, videoHeight } = this.#state;
    const width = Math.round(bitmap.width / box[2]);
    canvas.width = width;
    canvas.height = Math.round(width * videoHeight / videoWidth);
    this.#overlay.drawImage(bitmap, box[0] * canvas.width, box[1] * canvas.height, box[2] * canvas.width, box[3] * canvas.height);
    bitmap.close();
  }

  #draw({ buffer, init }) {
    try {
      const frame = new VideoFrame(buffer, init);
      const { canvas } = this.#output;
      if (canvas.width !== frame.displayWidth) canvas.width = frame.displayWidth;
      if (canvas.height !== frame.displayHeight) canvas.height = frame.displayHeight;
      this.#output.drawImage(frame, 0, 0, canvas.width, canvas.height);
      frame.close();
    } catch {}
    this.#port?.postMessage({ kind: "ack" });
  }

  #update(next) {
    const old = this.#state;
    this.#state = next;
    if (old.videoWidth !== next.videoWidth || old.videoHeight !== next.videoHeight) this.dispatchEvent(new Event("resize"));
    if (old.paused !== next.paused) this.dispatchEvent(new Event(next.paused ? "pause" : "play"));
    this.dispatchEvent(new Event("timeupdate"));
  }

  #set(name, value) {
    this.#state = { ...this.#state, [name]: value };
    this.#port?.postMessage({ kind: "set", name, value });
    this.dispatchEvent(new Event("timeupdate"));
  }

  get duration() { return this.#state.duration; }
  get paused() { return this.#state.paused; }
  get ended() { return this.#state.ended; }
  get videoWidth() { return this.#state.videoWidth; }
  get videoHeight() { return this.#state.videoHeight; }
  get caption() { return this.#state.caption; }
  get serial() { return this.#state.serial; }
  get label() { return this.#state.label; }
  get hasNext() { return this.#state.hasNext; }
  set captionDelay(value) { this.#port?.postMessage({ kind: "set", name: "captionDelay", value }); }
  nextEpisode() { this.#port?.postMessage({ kind: "next" }); }
  setBoost(level) {
    this.#boostReply?.(false);
    return new Promise((resolve) => {
      this.#boostReply = resolve;
      if (this.#port) this.#port.postMessage({ kind: "boost", level });
      else resolve(false);
    });
  }
  get currentTime() { return this.#state.currentTime; }
  set currentTime(value) { this.#set("currentTime", value); }
  get volume() { return this.#state.volume; }
  set volume(value) { this.#set("volume", value); }
  get muted() { return this.#state.muted; }
  set muted(value) { this.#set("muted", value); }
  get playbackRate() { return this.#state.playbackRate; }
  set playbackRate(value) { this.#set("playbackRate", value); }
  play() { this.#port?.postMessage({ kind: "play" }); return Promise.resolve(); }
  pause() { this.#port?.postMessage({ kind: "pause" }); }
}

// Iframe: captures the video and answers the controls. Throws when the site or DRM forbids capture.
class SenjaFrameShare {
  #video;
  #port;
  #events;
  #stopped = false;
  #sending = false;
  #lastTimestamp;
  #timer;
  #opacity;
  #inFlight = 0;
  #lastCaption = "";
  #lastCaptionCheck = 0;
  #findVideo;
  #onClose;
  #serial = 0;
  #boost = 1;
  #captionDelay = 0;
  #delayed = new SenjaCaptionDelay();
  #hasNext = false;
  #nextCheck = 0;
  #driven = false;
  #overlayCheck = 0;
  #overlayPrint = "";
  #probe;

  constructor(video, findVideo, onClose) {
    this.#findVideo = findVideo;
    this.#onClose = onClose;
    this.#video = video;
    SenjaFrameShare.#check(video);
  }

  static #check(video) {
    if (video.mediaKeys || typeof VideoFrame !== "function") throw new Error("Capture is not available.");
    // Throws a SecurityError when the site does not allow its video to be read.
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) new VideoFrame(video).close();
  }

  static state(video, caption = "") {
    return {
      currentTime: video.currentTime, duration: video.duration, paused: video.paused, ended: video.ended,
      volume: video.volume, muted: video.muted, playbackRate: video.playbackRate,
      videoWidth: video.videoWidth, videoHeight: video.videoHeight, caption,
    };
  }

  start(port) {
    this.#port = port;
    port.onmessage = ({ data }) => this.#command(data);
    this.#bind();
    // A site may replace its <video> for the next episode or another server. The old one is removed,
    // or stays behind empty.
    this.#timer = setInterval(() => {
      if (!this.#video.isConnected || this.#video.readyState === 0) {
        const next = this.#findVideo();
        if (next && next !== this.#video) {
          try {
            SenjaFrameShare.#check(next);
            const { playbackRate, volume, muted } = this.#video;
            this.#unbind();
            this.#video = next;
            Object.assign(next, { playbackRate, volume, muted });
            this.#bind();
          } catch (error) { this.stop("replacement: " + error.message); }
        }
      }
      this.#report();
    }, 500);
    addEventListener("pagehide", this.#onPageHide, { once: true });
  }

  #onPageHide = () => this.stop("page left");

  stop = (why) => {
    if (this.#stopped) return;
    this.#stopped = true;
    clearInterval(this.#timer);
    removeEventListener("pagehide", this.#onPageHide);
    this.#unbind();
    this.#port?.postMessage({ kind: "close", why });
    this.#port = undefined;
    this.#onClose();
  };

  #bind() {
    const video = this.#video;
    this.#events = new AbortController();
    const options = { signal: this.#events.signal };
    for (const name of ["loadedmetadata", "durationchange", "timeupdate", "seeking", "seeked", "play", "pause",
      "volumechange", "ratechange", "ended", "resize"]) video.addEventListener(name, () => this.#report(), options);
    // The picture lives in the PiP window for now; the page keeps its layout.
    this.#opacity = [video.style.getPropertyValue("opacity"), video.style.getPropertyPriority("opacity")];
    video.style.setProperty("opacity", "0", "important");
    this.#lastTimestamp = undefined;
    this.#serial++;
    this.#captionDelay = 0;
    this.#overlayPrint = "";
    // Keep the boost for the next episode.
    if (this.#boost !== 1) {
      const boost = () => senjaSetBoost(video, this.#boost).catch(() => {});
      if (video.readyState >= 2) void boost();
      else video.addEventListener("loadeddata", boost, { ...options, once: true });
    }
    this.#report();
  }

  #unbind() {
    this.#events?.abort();
    this.#drive("off");
    if (this.#opacity) {
      if (this.#opacity[0]) this.#video.style.setProperty("opacity", ...this.#opacity);
      else this.#video.style.removeProperty("opacity");
      this.#opacity = undefined;
    }
  }

  // Reads the video directly: captureStream() drops to 4 pictures a second once the PiP window is open.
  async #grab() {
    if (performance.now() - this.#lastCaptionCheck > 80 && this.#caption() !== this.#lastCaption) this.#report();
    this.#sendOverlay();
    if (this.#sending || this.#inFlight >= 2 || this.#video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    this.#sending = true;
    let frame;
    try {
      frame = new VideoFrame(this.#video);
      if (frame.timestamp !== this.#lastTimestamp) {
        const { timestamp } = frame;
        if (this.#driven) this.#drive("tick");
        await this.#sendFrame(frame);
        this.#lastTimestamp = timestamp;
      }
    } catch (error) {
      if (error.name === "SecurityError") this.stop("frame: " + error.message);
    } finally {
      frame?.close();
      this.#sending = false;
    }
  }

  #drive(step) {
    if (step === "off" && !this.#driven) return;
    if (step !== "tick") this.#driven = step === "on";
    this.#video.dispatchEvent(new Event("senja-frames-" + step, { composed: true }));
  }

  // Styled (ASS) subtitles are a canvas above the video. Send it whenever its picture changes.
  #sendOverlay() {
    if (performance.now() < this.#overlayCheck || !this.#port) return;
    this.#overlayCheck = performance.now() + 90;
    const video = this.#video;
    const canvas = Array.from(document.querySelectorAll(
      ".JASSUB canvas, .libassjs-canvas-parent canvas, canvas.libassjs-canvas")).find((node) => node.checkVisibility());
    if (!canvas?.width || !canvas.height || !video.videoWidth) {
      if (this.#overlayPrint) this.#port.postMessage({ kind: "overlay" });
      this.#overlayPrint = "";
      if (!canvas) this.#drive("off");
      return;
    }
    if (!this.#driven) this.#drive("on");
    try {
      this.#probe ||= new OffscreenCanvas(192, 108).getContext("2d", { willReadFrequently: true });
      this.#probe.clearRect(0, 0, 192, 108);
      this.#probe.drawImage(canvas, 0, 0, 192, 108);
      const pixels = new Uint32Array(this.#probe.getImageData(0, 0, 192, 108).data.buffer);
      let print = 0;
      let filled = false;
      for (const pixel of pixels) {
        print = (Math.imul(print, 31) + pixel) | 0;
        filled ||= pixel !== 0;
      }
      const next = filled ? "p" + print : "";
      if (next === this.#overlayPrint) return;
      this.#overlayPrint = next;
      if (!filled) {
        this.#port.postMessage({ kind: "overlay" });
        return;
      }
      const copy = new OffscreenCanvas(canvas.width, canvas.height);
      copy.getContext("2d").drawImage(canvas, 0, 0);
      const bitmap = copy.transferToImageBitmap();
      const area = canvas.getBoundingClientRect();
      const frame = video.getBoundingClientRect();
      const scale = Math.min(frame.width / video.videoWidth, frame.height / video.videoHeight);
      const width = video.videoWidth * scale;
      const height = video.videoHeight * scale;
      const box = [(area.left - frame.left - (frame.width - width) / 2) / width,
        (area.top - frame.top - (frame.height - height) / 2) / height, area.width / width, area.height / height];
      this.#port.postMessage({ kind: "overlay", bitmap, box }, [bitmap]);
    } catch {}
  }

  async #sendFrame(source) {
    let frame = source;
    // Above Full HD, scale down before copying to keep the traffic reasonable.
    if (source.displayWidth > 1920) {
      const height = Math.round(1920 * source.displayHeight / source.displayWidth);
      const canvas = new OffscreenCanvas(1920, height);
      canvas.getContext("2d", { alpha: false }).drawImage(source, 0, 0, 1920, height);
      frame = new VideoFrame(canvas, { timestamp: source.timestamp });
    }
    try {
      const options = frame.format ? {} : { format: "RGBA" };
      const buffer = new ArrayBuffer(frame.allocationSize(options));
      const layout = await frame.copyTo(buffer, options);
      const init = {
        format: options.format || frame.format, layout, timestamp: frame.timestamp,
        codedWidth: frame.visibleRect.width, codedHeight: frame.visibleRect.height,
        displayWidth: frame.displayWidth, displayHeight: frame.displayHeight, colorSpace: frame.colorSpace.toJSON(),
      };
      if (!this.#port) return;
      this.#inFlight++;
      this.#port.postMessage({ kind: "frame", buffer, init }, [buffer]);
    } finally {
      if (frame !== source) frame.close();
    }
  }

  #caption() {
    this.#lastCaptionCheck = performance.now();
    for (const track of this.#video.textTracks) {
      if (track.mode === "showing" && (track.kind === "subtitles" || track.kind === "captions")) {
        const text = senjaTrackText(track, this.#video.currentTime, this.#captionDelay);
        if (text) return text;
      }
    }
    return this.#delayed.at(this.#video.currentTime, senjaSiteCaption(document), this.#captionDelay);
  }

  #report() {
    if (!this.#port) return;
    this.#lastCaption = this.#caption();
    if (performance.now() > this.#nextCheck) {
      this.#nextCheck = performance.now() + 1000;
      this.#hasNext = Boolean(senjaNextButton());
    }
    this.#port.postMessage({ kind: "state", state: { ...SenjaFrameShare.state(this.#video, this.#lastCaption),
      serial: this.#serial, label: senjaVideoLabel(), hasNext: this.#hasNext } });
  }

  async #setBoost(level) {
    if (![1, 1.5, 2, 3].includes(level)) return;
    let ok = true;
    try {
      await senjaSetBoost(this.#video, level);
      this.#boost = level;
    } catch { ok = false; }
    this.#port?.postMessage({ kind: "boost", ok });
  }

  #command({ kind, name, value, level }) {
    const video = this.#video;
    if (kind === "tick") void this.#grab();
    else if (kind === "ack") this.#inFlight = Math.max(0, this.#inFlight - 1);
    else if (kind === "play") video.play().catch(() => {});
    else if (kind === "pause") video.pause();
    else if (kind === "close") this.stop();
    else if (kind === "next") senjaNextButton()?.click();
    else if (kind === "boost") void this.#setBoost(level);
    else if (kind === "set" && name === "captionDelay") this.#captionDelay = Number(value) || 0;
    else if (kind === "set" && ["currentTime", "volume", "muted", "playbackRate"].includes(name)) video[name] = value;
  }
}
