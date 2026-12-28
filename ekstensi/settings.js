// Shared by the content scripts and the Options page.
const SENJA_DEFAULTS = Object.freeze({
  autoPip: true,
  seekStep: 10,
  rememberSize: true,
  rememberRate: true,
  rememberVolume: true,
  rememberCaptions: true,
  autoScroll: false,
  reelRepeat: 1,
  reelMax: 0,
  reelSkipAds: true,
  reelLimit: "off",
  reelLevel: false,
  reelLog: true,
  resume: true,
  capSize: 100,
  capBottom: 4,
  capBg: 80,
});
// Allowed ranges of the subtitle style, in percent.
const SENJA_RANGES = { capSize: [60, 220], capBottom: [0, 70], capBg: [0, 100] };
// The longer jump next to the seek buttons, in seconds.
const SENJA_SKIP = 20;
const SENJA_SEEK_STEPS = [5, 10, 15];
// Choices for Shorts/Reels: plays per video, longest time per video in seconds (0 = whole video),
// and when a session ends: after so many videos (v) or minutes (m).
const SENJA_CHOICES = {
  seekStep: SENJA_SEEK_STEPS,
  reelRepeat: [1, 2, 3],
  reelMax: [0, 15, 30, 60],
  reelLimit: ["off", "v10", "v20", "m15", "m30"],
};
// Meet already runs its own automatic PiP, so ours stays off there unless enabled per site.
const SENJA_AUTO_OFF_BY_DEFAULT = ["meet.google.com"];
const SENJA_MAX_SITES = 150;
const SENJA_MAX_REELS = 200;

function senjaSiteKey(hostname) {
  return String(hostname || "").replace(/^www\./i, "").toLowerCase();
}

function senjaNormalizeSettings(raw) {
  const settings = { ...SENJA_DEFAULTS };
  if (raw && typeof raw === "object") {
    for (const key of Object.keys(SENJA_DEFAULTS)) {
      if (typeof raw[key] === typeof SENJA_DEFAULTS[key]) settings[key] = raw[key];
    }
  }
  for (const [key, [min, max]] of Object.entries(SENJA_RANGES)) {
    settings[key] = Number.isFinite(settings[key]) ? Math.min(max, Math.max(min, settings[key])) : SENJA_DEFAULTS[key];
  }
  for (const [key, choices] of Object.entries(SENJA_CHOICES)) {
    if (!choices.includes(settings[key])) settings[key] = SENJA_DEFAULTS[key];
  }
  return settings;
}

function senjaAutoPipForSite(host, entry) {
  if (typeof entry?.autoPip === "boolean") return entry.autoPip;
  return !SENJA_AUTO_OFF_BY_DEFAULT.includes(host);
}

async function senjaUpdateSite(host, patch) {
  const { sites = {} } = await chrome.storage.local.get("sites");
  const entry = { ...(sites[host] || {}), ...patch, used: Date.now() };
  for (const key of Object.keys(entry)) if (entry[key] === undefined) delete entry[key];
  sites[host] = entry;
  const hosts = Object.keys(sites);
  if (hosts.length > SENJA_MAX_SITES) {
    hosts.sort((a, b) => (sites[a].used || 0) - (sites[b].used || 0))
      .slice(0, hosts.length - SENJA_MAX_SITES)
      .forEach((name) => delete sites[name]);
  }
  await chrome.storage.local.set({ sites });
  return entry;
}

// The watched Shorts and Reels, newest first, kept only in this browser. `change` gets the list and returns
// the new one, or nothing to leave it. Edits wait for each other, so none is lost.
let senjaReelEdits = Promise.resolve();
function senjaEditReels(change) {
  senjaReelEdits = senjaReelEdits.catch(() => {}).then(async () => {
    const { reelHistory } = await chrome.storage.local.get("reelHistory");
    const next = change(Array.isArray(reelHistory) ? reelHistory : []);
    if (!next) return;
    // Starred ones stay; the oldest others make room.
    let room = SENJA_MAX_REELS - next.filter((entry) => entry.star).length;
    await chrome.storage.local.set({ reelHistory: next.filter((entry) => entry.star || room-- > 0) });
  });
  return senjaReelEdits;
}
