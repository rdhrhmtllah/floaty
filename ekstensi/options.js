(() => {
  let settings = { ...SENJA_DEFAULTS };
  let sites = {};
  let savedTimer;
  let reels = [];
  let starsOnly = false;
  const $ = (id) => document.getElementById(id);
  const CHOICE_NAMES = {
    seekStep: (value) => value + " dtk",
    reelRepeat: (value) => value + "×",
    reelMax: (value) => value ? value + " dtk" : "Utuh",
    reelLimit: (value) => value === "off" ? "Bebas" : value.slice(1) + (value[0] === "v" ? " video" : " mnt"),
  };
  const REEL_SITES = { youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook" };

  function make(name, className, text) {
    const node = document.createElement(name);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function flashSaved() {
    $("saved").textContent = "Tersimpan";
    $("saved").classList.add("show");
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => $("saved").classList.remove("show"), 1200);
  }

  async function saveSettings(patch) {
    settings = senjaNormalizeSettings({ ...settings, ...patch });
    await chrome.storage.sync.set({ settings });
    flashSaved();
  }

  async function saveSites(next) {
    sites = next;
    await chrome.storage.local.set({ sites });
    flashSaved();
  }

  function renderSettings() {
    for (const input of document.querySelectorAll("[data-setting]")) {
      input.checked = settings[input.dataset.setting];
    }
    for (const input of document.querySelectorAll("[data-range]")) input.value = settings[input.dataset.range];
    renderPreview();
    for (const group of document.querySelectorAll("[data-choice]")) {
      for (const option of group.children) {
        const active = option.dataset.value === String(settings[group.dataset.choice]);
        option.setAttribute("aria-checked", active);
        option.tabIndex = active ? 0 : -1;
      }
    }
    renderSites();
  }

  function renderPreview() {
    const text = $("capPreview").firstElementChild;
    text.style.fontSize = 14 * settings.capSize / 100 + "px";
    text.style.bottom = settings.capBottom + "%";
    text.style.background = "rgb(0 0 0 / " + settings.capBg / 100 + ")";
  }

  function renderLastClose(entry) {
    if (!entry) return;
    const reason = {
      user: "ditutup olehmu",
      return: "ditutup otomatis karena kamu kembali ke tab video",
      video: "ditutup karena videonya hilang dari halaman",
      browser: "ditutup oleh browser atau halaman video",
    }[entry.reason];
    $("lastClose").textContent = "PiP terakhir " + reason + (entry.hidden ? ", saat tab video tidak terlihat" : "") +
      " · " + new Date(entry.at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }

  function renderPositions(positions = {}) {
    const count = Object.keys(positions).length;
    $("positionCount").textContent = count ? count + " posisi tersimpan" : "Belum ada posisi tersimpan.";
    $("clearPositions").hidden = !count;
  }

  function renderReels() {
    const words = $("reelSearch").value.trim().toLowerCase();
    const shown = reels.filter((entry) => /^https:\/\//.test(entry.url) && (!starsOnly || entry.star) &&
      (!words || (entry.creator + " " + entry.text).toLowerCase().includes(words)));
    $("reels").replaceChildren(...shown.map((entry) => {
      const item = make("li");
      const link = make("a", "reel-link");
      link.href = entry.url;
      link.target = "_blank";
      link.rel = "noreferrer";
      const picture = make(entry.thumb ? "img" : "span", "reel-thumb");
      if (entry.thumb) {
        picture.src = entry.thumb;
        picture.alt = "";
      }
      const words = make("span", "reel-words");
      words.append(make("strong", "", entry.creator || REEL_SITES[entry.site] || "Reel"), make("span", "reel-text", entry.text),
        make("small", "", (REEL_SITES[entry.site] || "") + " · " + new Date(entry.at).toLocaleString("id-ID",
          { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })));
      link.append(picture, words);
      const star = make("button", "star", entry.star ? "★" : "☆");
      star.type = "button";
      star.setAttribute("aria-pressed", entry.star);
      star.title = entry.star ? "Hapus bintang" : "Beri bintang";
      star.setAttribute("aria-label", star.title);
      star.addEventListener("click", () => void senjaEditReels((list) =>
        list.map((other) => other.url === entry.url ? { ...other, star: !entry.star } : other)));
      const remove = make("button", "remove", "×");
      remove.type = "button";
      remove.title = "Hapus dari riwayat";
      remove.setAttribute("aria-label", remove.title);
      remove.addEventListener("click", () => void senjaEditReels((list) => list.filter((other) => other.url !== entry.url)));
      item.append(link, star, remove);
      return item;
    }));
    $("reelsEmpty").hidden = shown.length > 0;
    $("reelsEmpty").textContent = reels.length ? "Tidak ada yang cocok." : "Belum ada. Reels yang kamu tonton di PiP akan muncul di sini.";
    $("clearReels").hidden = !reels.some((entry) => !entry.star);
  }

  function describe(entry) {
    const parts = [];
    if (entry.rate > 0 && entry.rate !== 1) parts.push(entry.rate + "×");
    if (typeof entry.volume === "number") parts.push(entry.muted ? "Bisu" : "Volume " + Math.round(entry.volume * 100) + "%");
    if (entry.width > 0) parts.push("Lebar " + entry.width + " px");
    if (entry.tallWidth > 0) parts.push("Lebar video tegak " + entry.tallWidth + " px");
    if (entry.captions) parts.push("Subtitle");
    return parts.join(" · ") || "Belum ada setelan tersimpan";
  }

  function renderSites() {
    const list = $("sites");
    const hosts = Object.keys(sites).sort((a, b) => (sites[b].used || 0) - (sites[a].used || 0));
    list.replaceChildren(...hosts.map((host) => {
      const entry = sites[host];
      const item = make("li");
      const info = make("div", "site-info");
      info.append(make("div", "site-name", host), make("div", "site-meta", describe(entry)));

      const auto = make("label", "site-auto");
      const toggle = make("input", "switch");
      toggle.type = "checkbox";
      toggle.checked = senjaAutoPipForSite(host, entry);
      toggle.disabled = !settings.autoPip;
      toggle.setAttribute("aria-label", "Auto-PiP di " + host);
      toggle.addEventListener("change", () => {
        void saveSites({ ...sites, [host]: { ...entry, autoPip: toggle.checked } });
      });
      auto.append("Auto-PiP", toggle);

      const remove = make("button", "remove", "×");
      remove.type = "button";
      remove.title = "Hapus " + host;
      remove.setAttribute("aria-label", "Hapus " + host);
      remove.addEventListener("click", () => {
        const next = { ...sites };
        delete next[host];
        void saveSites(next);
      });
      item.append(info, auto, remove);
      return item;
    }));
    $("empty").hidden = hosts.length > 0;
    $("clearAll").hidden = hosts.length === 0;
  }

  function renderSupport(support) {
    const node = $("support");
    node.className = "support";
    if (support?.ok === true) {
      node.classList.add("ok");
      node.textContent = "Browser ini mendukung Auto-PiP.";
    } else if (support?.ok === false) {
      node.classList.add("no");
      node.textContent = "Browser ini belum mengizinkan Auto-PiP dari ekstensi. Buka PiP manual dengan ikon PiP atau Alt+Shift+P.";
    } else {
      node.textContent = "Dukungan Auto-PiP dicek saat kamu membuka tab video pertama kali.";
    }
  }

  function normalizeHost(value) {
    const text = value.trim();
    if (!text) return "";
    try {
      return senjaSiteKey(new URL(/^[a-z]+:\/\//i.test(text) ? text : "https://" + text).hostname);
    } catch {
      return "";
    }
  }

  function setup() {
    $("version").textContent = "v" + chrome.runtime.getManifest().version;
    for (const group of document.querySelectorAll("[data-choice]")) {
      const key = group.dataset.choice;
      const choices = SENJA_CHOICES[key];
      choices.forEach((value, index) => {
        const option = make("button", "", CHOICE_NAMES[key](value));
        option.type = "button";
        option.dataset.value = value;
        option.setAttribute("role", "radio");
        option.addEventListener("click", () => void saveSettings({ [key]: value }).then(renderSettings));
        option.addEventListener("keydown", (event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          const next = choices[(index + (event.key === "ArrowRight" ? 1 : -1) + choices.length) % choices.length];
          void saveSettings({ [key]: next }).then(() => {
            renderSettings();
            group.querySelector('[aria-checked="true"]')?.focus();
          });
        });
        group.append(option);
      });
    }
    for (const input of document.querySelectorAll("[data-setting]")) {
      input.addEventListener("change", () => {
        void saveSettings({ [input.dataset.setting]: input.checked }).then(renderSettings);
      });
    }
    for (const input of document.querySelectorAll("[data-range]")) {
      input.addEventListener("input", () => {
        settings = { ...settings, [input.dataset.range]: Number(input.value) };
        renderPreview();
      });
      // Written once the slider is released; storage.sync limits how often it can be written.
      input.addEventListener("change", () => void saveSettings({ [input.dataset.range]: Number(input.value) }));
    }
    $("clearPositions").addEventListener("click", () => {
      void chrome.storage.local.set({ positions: {} }).then(flashSaved);
    });
    $("reelSearch").addEventListener("input", renderReels);
    $("reelStars").addEventListener("click", () => {
      starsOnly = !starsOnly;
      $("reelStars").setAttribute("aria-pressed", starsOnly);
      renderReels();
    });
    $("clearReels").addEventListener("click", () => {
      if (confirm("Hapus riwayat reels? Yang berbintang tetap disimpan.")) {
        void senjaEditReels((list) => list.filter((entry) => entry.star)).then(flashSaved);
      }
    });
    $("addSite").addEventListener("submit", (event) => {
      event.preventDefault();
      const host = normalizeHost($("siteInput").value);
      if (!host) {
        $("siteInput").focus();
        return;
      }
      $("siteInput").value = "";
      void saveSites({ ...sites, [host]: { ...(sites[host] || {}), autoPip: false, used: Date.now() } });
    });
    $("clearAll").addEventListener("click", () => {
      if (confirm("Hapus semua setelan per situs? Ukuran, kecepatan, volume, subtitle, dan pengecualian Auto-PiP akan hilang.")) {
        void saveSites({});
      }
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.lastClose) renderLastClose(changes.lastClose.newValue);
      if (area === "local" && changes.reelHistory) {
        reels = changes.reelHistory.newValue || [];
        renderReels();
      }
      if (area === "local" && changes.positions) renderPositions(changes.positions.newValue);
      if (area === "sync" && changes.settings) settings = senjaNormalizeSettings(changes.settings.newValue);
      else if (area === "local" && changes.sites) sites = changes.sites.newValue || {};
      else if (area === "local" && changes.autoPipSupport) return renderSupport(changes.autoPipSupport.newValue);
      else return;
      renderSettings();
    });
  }

  async function load() {
    setup();
    const [{ settings: raw }, local] = await Promise.all([
      chrome.storage.sync.get("settings"),
      chrome.storage.local.get(["sites", "autoPipSupport", "positions", "lastClose", "reelHistory"]),
    ]);
    settings = senjaNormalizeSettings(raw);
    sites = local.sites || {};
    renderSupport(local.autoPipSupport);
    renderPositions(local.positions);
    reels = local.reelHistory || [];
    renderReels();
    // The list was still empty when the browser looked for the section.
    if (location.hash) $(location.hash.slice(1))?.scrollIntoView();
    renderLastClose(local.lastClose);
    renderSettings();
  }

  void load();
})();
