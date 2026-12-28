// Small helpers used by the player window and by embedded players (bridge.js).

const SENJA_NEXT_SELECTORS = [".player-next", ".ytp-next-button", "[data-uia*=next-episode]", ".vjs-next-button",
  ".jw-icon-next", ".plyr__control[data-plyr=next]"].join(",");
const SENJA_NEXT_TEXT = /^(next (ep\b|episode)|(episode|eps?) (berikutnya|selanjutnya))/i;

// The site's own "next episode" button. Plain links are skipped: they would reload the page and close PiP.
function senjaNextButton(root = document) {
  const usable = (node) => !node.disabled && node.getAttribute("aria-disabled") !== "true" && node.checkVisibility();
  for (const node of root.querySelectorAll(SENJA_NEXT_SELECTORS)) if (usable(node)) return node;
  for (const node of root.querySelectorAll("button,[role=button]")) {
    const text = (node.getAttribute("aria-label") || node.title || node.textContent || "").trim();
    if (text.length < 60 && SENJA_NEXT_TEXT.test(text) && usable(node)) return node;
  }
  return null;
}

// Web Audio for one video: levelling, volume above 100%, and a limiter behind both.
// It takes over the element's sound for good, so every check comes first.
const senjaChains = new WeakMap();
let senjaAudioContext;
async function senjaAudioChain(video) {
  const known = senjaChains.get(video);
  if (known) return known;
  if (video.mediaKeys || video.readyState < 2) throw new Error("Web Audio is not available.");
  // Throws for media the page may not read; Web Audio would play that as silence.
  new VideoFrame(video).close();
  // Feeds go through many videos, so they share one context.
  const context = senjaAudioContext ||= new AudioContext();
  if (context.state !== "running") {
    await Promise.race([context.resume(), new Promise((resolve) => setTimeout(resolve, 1200))]);
  }
  if (context.state !== "running") throw new Error("Audio is blocked until the page is clicked.");
  if (senjaChains.has(video)) return senjaChains.get(video);
  const source = context.createMediaElementSource(video);
  const even = context.createGain();
  const gain = context.createGain();
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = .003;
  limiter.release.value = .1;
  const meter = context.createAnalyser();
  meter.fftSize = 4096;
  source.connect(meter);
  source.connect(even).connect(gain).connect(limiter).connect(context.destination);
  const chain = { context, even, gain, meter, samples: new Float32Array(meter.fftSize), loudness: undefined };
  senjaChains.set(video, chain);
  return chain;
}
async function senjaSetBoost(video, level) {
  if (level === 1 && !senjaChains.has(video)) return;
  (await senjaAudioChain(video)).gain.gain.value = level;
}

// Call ten times a second. Brings loud and quiet videos to about the same loudness: down fast, up slowly.
function senjaEvenVolume(video, on) {
  const chain = senjaChains.get(video);
  if (!chain) return;
  const { context, even, meter, samples } = chain;
  if (!on) {
    if (chain.loudness !== undefined) even.gain.setTargetAtTime(1, context.currentTime, .1);
    chain.loudness = undefined;
    return;
  }
  // The meter hears the sound after the element's own volume; that choice of the user must stay.
  if (video.paused || video.muted || video.volume < .02) return;
  meter.getFloatTimeDomainData(samples);
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  const level = 10 * Math.log10(sum / samples.length / video.volume ** 2 + 1e-12);
  if (level < -50) return;
  const before = chain.loudness ?? level;
  chain.loudness = before + (level - before) * (level > before ? .5 : .05);
  const change = 10 ** (Math.min(8, Math.max(-14, -20 - chain.loudness)) / 20);
  even.gain.setTargetAtTime(change, context.currentTime, change < even.gain.value ? .04 : .5);
}

// Subtitle text of a track, shifted by `delay` seconds (positive = later).
function senjaTrackText(track, time, delay) {
  const cues = delay ? Array.from(track.cues || []).filter((cue) =>
    cue.startTime <= time - delay && time - delay < cue.endTime) : Array.from(track.activeCues || []);
  return cues.map(senjaCueText).join("\n");
}

// Subtitles drawn by the site are only known once shown, so they can be delayed but not advanced.
class SenjaCaptionDelay {
  #history = [];
  at(time, text, delay) {
    if (!(delay > 0)) {
      this.#history = [];
      return text;
    }
    const last = this.#history.at(-1);
    if (last && (time < last.seen - .5 || time > last.seen + 3)) this.#history = [];
    if (this.#history.at(-1)?.text !== text) this.#history.push({ time, text });
    this.#history.at(-1).seen = time;
    while (this.#history.length > 1 && this.#history[1].time <= time - delay) this.#history.shift();
    return this.#history[0].time <= time - delay ? this.#history[0].text : "";
  }
}

// Identifies what is playing. Some players change episodes without changing the address, so the title counts too.
function senjaPageKey() {
  const url = new URL(location.href);
  const kept = [...url.searchParams].filter(([name]) => /^(v|id|ep|eps|episode|season|s|e|video|vid)$/i.test(name));
  return url.host + url.pathname + (url.hash.startsWith("#/") ? url.hash : "") +
    (kept.length ? "?" + new URLSearchParams(kept) : "");
}
function senjaVideoLabel() {
  const title = document.querySelector(".player-top-sub")?.textContent || document.title.replace(/^\(\d+\)\s*/, "");
  return senjaPageKey() + "|" + title.trim().slice(0, 160);
}

// Last watched positions, kept only in this browser.
const SENJA_MAX_POSITIONS = 200;
const senjaPrivate = () => Boolean(chrome.extension?.inIncognitoContext);
async function senjaLoadPosition(key, duration) {
  const { positions = {} } = await chrome.storage.local.get("positions");
  const entry = positions[key];
  return entry && Math.abs(entry.duration - duration) < 3 ? entry.time : 0;
}
async function senjaSavePosition(key, time, duration) {
  if (senjaPrivate()) return;
  const { positions = {} } = await chrome.storage.local.get("positions");
  if (time > duration * .95) delete positions[key];
  else positions[key] = { time: Math.floor(time), duration, used: Date.now() };
  const keys = Object.keys(positions);
  if (keys.length > SENJA_MAX_POSITIONS) {
    keys.sort((a, b) => positions[a].used - positions[b].used).slice(0, keys.length - SENJA_MAX_POSITIONS)
      .forEach((name) => delete positions[name]);
  }
  await chrome.storage.local.set({ positions });
}
