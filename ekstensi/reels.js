// Vertical feeds: YouTube Shorts, Instagram Reels, TikTok and Facebook Reels.
// Finds the current video, moves the feed, and reads or presses the site's own buttons.
// Sites rename their classes often, so this prefers stable hooks: addresses, labels and geometry.
const senjaReels = (() => {
  const site = [["youtube", /(^|\.)youtube\.com$/i], ["instagram", /(^|\.)instagram\.com$/i],
    ["tiktok", /(^|\.)tiktok\.com$/i], ["facebook", /(^|\.)facebook\.com$/i]]
    .find(([, host]) => host.test(location.hostname))?.[0];
  if (!site || window !== window.top) return null;

  const YT_ITEM = "ytd-reel-video-renderer, ytm-reel-video-renderer";
  const TT_ITEM = "[data-e2e=recommend-list-item-container], [data-e2e=browse-video], [data-e2e=feed-video]";
  const PATHS = { youtube: /^\/shorts(\/|$)/i, instagram: /^\/([\w.]+\/)?reels?(\/|$)/i, facebook: /^\/reels?(\/|$)/i };

  let checked = -Infinity;
  let found = false;
  function active() {
    if (site !== "tiktok") return PATHS[site].test(location.pathname);
    if (/\/live(\/|$)/i.test(location.pathname)) return false;
    // Asked many times a second; the page rarely changes kind.
    if (performance.now() - checked > 1000) {
      checked = performance.now();
      found = Boolean(document.querySelector(TT_ITEM));
    }
    return found;
  }

  const middle = (rect) => rect.top + rect.height / 2;
  const usable = (node) => node && !node.disabled && node.getAttribute("aria-disabled") !== "true" &&
    node.getClientRects().length > 0;

  // The video nearest to the middle of the page.
  function centred() {
    let best = null;
    let distance = Infinity;
    for (const video of document.querySelectorAll("video")) {
      const rect = video.getBoundingClientRect();
      if (rect.width < 100 || rect.height < 100 || rect.bottom < 1 || rect.top >= innerHeight ||
          rect.right < 1 || rect.left >= innerWidth) continue;
      // Of two at the same height (a blurred backdrop), the unmuted, later one is the real one.
      const offset = Math.abs(middle(rect) - innerHeight / 2) + (video.closest("[aria-hidden=true]") ? 40 : 0);
      if (offset < distance - 2) {
        distance = offset;
        best = video;
      }
    }
    return best;
  }

  const currentShort = () => document.querySelector(YT_ITEM.split(", ").map((name) => name + "[is-active]").join(","));
  function video() {
    if (site !== "youtube") return centred();
    const current = currentShort();
    if (current) return current.querySelector("video");
    return document.querySelector("ytd-shorts video, ytm-shorts-lockup-view-model video") ? centred() : null;
  }

  // The scrolling list around a video, and the entry of that list which holds it.
  function feedOf(node) {
    for (let box = node?.parentElement; box && box !== document.body && box !== document.documentElement; box = box.parentElement) {
      if (box.clientHeight < innerHeight * .5 || box.scrollHeight <= box.clientHeight + 80) continue;
      const overflow = getComputedStyle(box).overflowY;
      // TikTok locks its list ("hidden") for a while; it can still be scrolled from here.
      if (/auto|scroll/.test(overflow) || (overflow === "hidden" && box.scrollHeight > box.clientHeight * 1.8)) return box;
    }
    const root = document.scrollingElement;
    return root && root.scrollHeight > innerHeight + 80 ? root : null;
  }
  function itemOf(node, feed = feedOf(node)) {
    if (site === "youtube") return node?.closest(YT_ITEM) || currentShort();
    if (site === "tiktok") {
      const item = node?.closest("[data-e2e=recommend-list-item-container]");
      if (item) return item;
    }
    if (!node || !feed) return null;
    const limit = Math.min(feed.clientHeight, innerHeight) * 1.5;
    let item = node;
    while (item.parentElement && item.parentElement !== feed && item.parentElement !== document.body &&
      item.parentElement.getBoundingClientRect().height <= limit) item = item.parentElement;
    return item;
  }

  const NEXT = /^(go to |navigate to |pergi ke |buka )?(the )?(next (reel|video|card|post)|(reel|video|kartu|postingan) (berikutnya|selanjutnya))$/i;
  const PREVIOUS = /^(go to |navigate to |pergi ke |buka )?(the )?(previous (reel|video|card|post)|(reel|video|kartu|postingan) sebelumnya)$/i;
  function navButton(previous) {
    if (site === "youtube") {
      const holder = document.querySelector("#navigation-button-" + (previous ? "up" : "down"));
      const button = holder?.matches("button,[role=button]") ? holder : holder?.querySelector("button,[role=button]");
      return button && !button.disabled && button.getAttribute("aria-disabled") !== "true" ? button : null;
    }
    if (site === "tiktok") {
      const button = document.querySelector(previous ? "[data-e2e=feed-navigation-prev], [data-e2e=arrow-left]"
        : "[data-e2e=feed-navigation-next], [data-e2e=arrow-right]");
      if (button) return usable(button) ? button : null;
    }
    for (const node of document.querySelectorAll("[aria-label]")) {
      if (!(previous ? PREVIOUS : NEXT).test(node.getAttribute("aria-label").trim())) continue;
      const button = node.closest("button,[role=button]") || node;
      if (usable(button)) return button;
    }
    return null;
  }

  // Ways to reach the neighbour, best first. `from` is the current video, back in its place in the page.
  function moves(previous, from) {
    const list = [];
    const button = navButton(previous);
    const press = button && (() => button.click());
    if (site === "youtube") {
      if (press) return [press];
      const items = Array.from(document.querySelectorAll(YT_ITEM)).filter((item) => item.getClientRects().length > 0);
      const neighbour = items[items.indexOf(itemOf(from)) + (previous ? -1 : 1)];
      return itemOf(from) && neighbour ? [() => neighbour.scrollIntoView({ block: "start", behavior: "smooth" })] : [];
    }
    if (press) list.push(press);
    const feed = feedOf(from);
    const item = feed && itemOf(from, feed);
    if (item && !(previous && feed.scrollTop < 2)) {
      list.push(() => {
        const rect = item.getBoundingClientRect();
        const beside = previous ? item.previousElementSibling : item.nextElementSibling;
        const other = beside?.getBoundingClientRect();
        const step = other?.height > 100 ? other.top - rect.top : (previous ? -1 : 1) * rect.height;
        feed.scrollTo({ top: feed.scrollTop + step, behavior: "instant" });
      });
    }
    if (!list.length && !previous) {
      list.push(() => document.body.dispatchEvent(new KeyboardEvent("keydown",
        { key: "ArrowDown", code: "ArrowDown", keyCode: 40, bubbles: true, cancelable: true })));
    }
    return list;
  }

  // ---- What the site says about the current entry. `spot` is that entry in the page, or null.
  const AD = /^(sponsored|bersponsor|disponsori|iklan|ad|promoted|promoted content|promosi|dipromosikan|konten promosi)$/i;
  function isAd(spot) {
    if (!spot?.isConnected) return false;
    if (site === "youtube") {
      if (spot.querySelector("ytd-ad-slot-renderer, ad-slot-renderer, reels-ad-metadata-view-model, .ytwReelsAdMetadataViewModelHost")) return true;
    }
    const roots = site === "tiktok" ? [spot, document.querySelector("[data-e2e=anchoring-chrome-host]")] : [spot];
    for (const root of roots) {
      if (!root) continue;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(), n = 0; node && n < 600; node = walker.nextNode(), n++) {
        const text = node.data.trim();
        if (text.length > 1 && text.length < 24 && AD.test(text) && node.parentElement?.getClientRects().length) return true;
      }
    }
    return false;
  }

  const LABELS = {
    like: { off: /^(like|suka|sukai)$/i, on: /^(unlike|remove like|batal(kan)? suka|batal menyukai|hapus suka|tidak suka lagi|tidak jadi suka)$/i },
    save: { off: /^(save|simpan)$/i, on: /^(remove|unsave|hapus|batal(kan)? simpan|hapus simpanan|hapus dari simpanan)$/i },
  };
  // The site's like or save button: { pressed, click } or null.
  function action(kind, spot) {
    if (site === "youtube") {
      if (kind !== "like") return null;
      const scope = currentShort() || document.querySelector("ytd-shorts") || document;
      const button = Array.from(scope.querySelectorAll("like-button-view-model button, #like-button button")).find(usable);
      return button ? { pressed: button.getAttribute("aria-pressed") === "true", click: () => button.click() } : null;
    }
    if (site === "tiktok") {
      const names = kind === "like" ? ["like-icon", "browse-like-icon"] : ["favorite-icon", "undefined-icon"];
      const selector = names.map((name) => "[data-e2e=" + name + "]").join(",");
      const node = Array.from((spot?.isConnected && spot.querySelector(selector) ? spot : document).querySelectorAll(selector)).find(usable);
      const button = node?.closest("[role=button],button") || node;
      if (!button) return null;
      const label = button.getAttribute("aria-label") || "";
      const pressed = button.getAttribute("aria-pressed");
      return {
        pressed: pressed !== null ? pressed === "true" : /^(remove|unlike|hapus|batal)/i.test(label),
        click: () => (button.querySelector("button") || button).click(),
      };
    }
    const { on, off } = LABELS[kind];
    const roots = spot?.isConnected ? [spot, document] : [document];
    for (const root of roots) {
      let best = null;
      let distance = Infinity;
      for (const node of root.querySelectorAll("[aria-label]")) {
        // Facebook adds the count: "Like, 113K reactions".
        const label = node.getAttribute("aria-label").split(",")[0].trim();
        if (!on.test(label) && !off.test(label)) continue;
        const rect = node.getBoundingClientRect();
        // Hearts of single comments are small; the one for the reel is not.
        if (rect.width < 18 || rect.bottom < 0 || rect.top > innerHeight) continue;
        const offset = Math.abs(middle(rect) - innerHeight / 2);
        if (offset < distance) {
          distance = offset;
          best = { node, pressed: on.test(label) };
        }
      }
      if (!best) continue;
      const button = best.node.closest("button,[role=button]") || best.node;
      return { pressed: best.pressed, click: () => button.click() };
    }
    return null;
  }

  function clean(text, max) {
    const line = (text || "").replace(/\s+/g, " ").trim();
    return line.length > max ? line.slice(0, max - 1) + "…" : line;
  }
  const visibleText = (scope, selector) => {
    for (const node of scope.querySelectorAll(selector)) {
      const text = clean(node.textContent, 200);
      if (text && node.getClientRects().length) return text;
    }
    return "";
  };
  // { creator, text, url } of the entry; an unknown part is "". `before` is the address before moving here:
  // when it did not change, the address bar still names the previous video.
  function info(spot, before) {
    const scope = spot?.isConnected ? spot : document;
    const moved = location.href !== before;
    if (site === "youtube") {
      const id = location.pathname.match(/^\/shorts\/([\w-]{6,})/)?.[1];
      return {
        creator: visibleText(scope, "yt-reel-channel-bar-view-model a, ytd-channel-name a, .ytReelChannelBarViewModelChannelName a"),
        text: visibleText(scope, "yt-shorts-video-title-view-model h2, h2.title") || clean(document.title.replace(/ - YouTube$/, "").replace(/^\(\d+\)\s*/, ""), 200),
        url: id && moved ? "https://www.youtube.com/shorts/" + id : "",
      };
    }
    if (site === "tiktok") {
      const own = scope.querySelector("[data-e2e=video-author-avatar], [data-e2e=video-author-uniqueid]") ? scope : document;
      const link = own.querySelector("a[data-e2e=video-author-avatar], a[href^='/@']:has([data-e2e=video-author-uniqueid]), [data-e2e=browse-username]");
      const user = (link?.closest("a") || link?.querySelector("a") || link)?.getAttribute?.("href")?.match(/\/(@[\w.-]+)/)?.[1] || "";
      const id = scope !== document && scope.querySelector("[id^=xgwrapper-]")?.id.match(/(\d{15,})$/)?.[1] ||
        location.pathname.match(/\/video\/(\d+)/)?.[1];
      return { creator: user, text: visibleText(own, "[data-e2e=video-desc], [data-e2e=browse-video-desc]"),
        url: user && id ? "https://www.tiktok.com/" + user + "/video/" + id : "" };
    }
    if (site === "instagram") {
      let creator = "";
      for (const link of scope.querySelectorAll("a[href]")) {
        const name = link.getAttribute("href").match(/^\/([\w.]{2,30})\/(reels\/)?$/)?.[1];
        if (name && !/^(reels|explore|direct|accounts|stories)$/.test(name) && (scope !== document || link.closest("main"))) { creator = "@" + name; break; }
      }
      const own = spot?.isConnected && spot.querySelector("a[href*='/reel/']")?.getAttribute("href").match(/\/reel\/([\w-]+)/)?.[1];
      const id = own || (moved && location.pathname.match(/\/reels?\/([\w-]{6,})/)?.[1]);
      return { creator, text: longest(scope), url: id ? "https://www.instagram.com/reel/" + id + "/" : "" };
    }
    const id = moved && location.pathname.match(/\/reel\/(\d+)/)?.[1];
    // The viewer names the creator only on the profile picture: "Budi's profile picture", "Foto profil Budi".
    let owner = "";
    for (const node of scope.querySelectorAll("[aria-label]")) {
      const match = node.getAttribute("aria-label").match(/^(.+)['’]s profile picture$|^foto profil (.+)$/i);
      if (match && node.getClientRects().length) { owner = clean(match[1] || match[2], 80); break; }
    }
    return { creator: owner || visibleText(scope, "h2 a, h3 a, a[role=link][aria-label]"), text: longest(scope),
      url: id ? "https://www.facebook.com/reel/" + id : "" };
  }
  // Instagram and Facebook give the description no name of its own: take the longest visible text.
  function longest(scope) {
    if (scope === document) return "";
    let best = "";
    for (const node of scope.querySelectorAll("span[dir=auto], div[dir=auto], h1")) {
      if (node.querySelector("[dir=auto]") || !node.getClientRects().length) continue;
      const text = clean(node.textContent, 200);
      if (text.length > best.length) best = text;
    }
    return best;
  }

  return {
    site, active, video, itemOf, moves, isAd, action, info,
    name: { youtube: "Short", instagram: "Reel", tiktok: "Video", facebook: "Reel" }[site],
    // Keeps the feed playing while its tab is hidden; see feed-driver.js.
    drive: (on) => document.dispatchEvent(new Event(on ? "senja-feed-on" : "senja-feed-off")),
  };
})();
