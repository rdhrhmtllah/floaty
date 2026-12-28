function attachMeetFullscreenRenderer(surface, video) {
  const doc = surface.ownerDocument;
  const pip = doc.defaultView;
  const canvas = doc.createElement("canvas");
  canvas.className = "meet-fullscreen";
  canvas.hidden = true;
  canvas.setAttribute("aria-hidden", "true");
  const output = canvas.getContext("2d", { alpha: false });
  const sample = doc.createElement("canvas");
  sample.width = 80;
  sample.height = 48;
  const sampler = sample.getContext("2d", { willReadFrequently: true });
  if (!output || !sampler || typeof video.requestVideoFrameCallback !== "function") return () => {};

  const events = new AbortController();
  let callback;
  let lastDraw = -Infinity;
  let lastSample = -Infinity;
  let sourceWidth = 0;
  let sourceHeight = 0;
  let previous;
  let crop;
  let streak = 0;
  let uncropped = 0;
  surface.append(canvas);

  function analyzeFrame() {
    const { width, height } = sample;
    sampler.drawImage(video, 0, 0, width, height);
    const pixels = sampler.getImageData(0, 0, width, height).data;
    const columns = new Uint8Array(width);
    const rows = new Uint8Array(height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        if (Math.max(pixels[offset], pixels[offset + 1], pixels[offset + 2]) <= 14) continue;
        columns[x]++;
        rows[y]++;
      }
    }
    const left = columns.findIndex((count) => count >= 3);
    const right = columns.findLastIndex((count) => count >= 3) + 1;
    const top = rows.findIndex((count) => count >= 5);
    const bottom = rows.findLastIndex((count) => count >= 5) + 1;
    // Meet can deliver a smaller picture anchored in the lower left of a black frame.
    // Require thick padding on both adjacent sides and a repeatable corner.
    if (left < 0 || top < 0 || right <= left || bottom <= top) return undefined;
    if (left > width * .08 || bottom < height * .92 ||
        right > width * .84 || top < height * .16 ||
        right - left < width * .3 || bottom - top < height * .3) return null;
    return {
      right: Math.min(width, right + 1) / width,
      top: Math.max(0, top - 1) / height,
    };
  }

  function sameCorner(a, b) {
    return a && b && Math.abs(a.right - b.right) < .035 && Math.abs(a.top - b.top) < .05;
  }

  function sampleCrop() {
    const bounds = analyzeFrame();
    if (bounds === undefined) return;
    if (!bounds) {
      previous = undefined;
      streak = 0;
      if (++uncropped >= 2) crop = undefined;
      return;
    }
    uncropped = 0;
    streak = sameCorner(bounds, previous) ? streak + 1 : 1;
    previous = bounds;
    if (streak >= 3 && !sameCorner(bounds, crop)) crop = bounds;
  }

  function paint(now) {
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height || video.readyState < 2) return;
    if (width !== sourceWidth || height !== sourceHeight) {
      sourceWidth = width;
      sourceHeight = height;
      previous = crop = undefined;
      streak = uncropped = 0;
      lastSample = -Infinity;
    }
    if (now - lastSample >= 230) {
      lastSample = now;
      sampleCrop();
    }
    const scale = Math.min(pip.devicePixelRatio || 1, 1920 / pip.innerWidth, 1080 / pip.innerHeight);
    const outputWidth = Math.max(1, Math.round(pip.innerWidth * scale));
    const outputHeight = Math.max(1, Math.round(pip.innerHeight * scale));
    if (canvas.width !== outputWidth) canvas.width = outputWidth;
    if (canvas.height !== outputHeight) canvas.height = outputHeight;
    const top = crop ? Math.round(height * crop.top) : 0;
    const sourceW = crop ? Math.round(width * crop.right) : width;
    const sourceH = height - top;
    const fit = Math.min(outputWidth / sourceW, outputHeight / sourceH);
    const drawW = sourceW * fit;
    const drawH = sourceH * fit;
    output.fillStyle = "#000";
    output.fillRect(0, 0, outputWidth, outputHeight);
    output.drawImage(video, 0, top, sourceW, sourceH, (outputWidth - drawW) / 2,
      (outputHeight - drawH) / 2, drawW, drawH);
    canvas.hidden = false;
  }

  function drawFrame(now) {
    callback = undefined;
    try {
      if (now - lastDraw >= 28) {
        lastDraw = now;
        paint(now);
      }
      callback = video.requestVideoFrameCallback(drawFrame);
    } catch {
      canvas.hidden = true;
    }
  }

  function update() {
    const fullscreen = pip.innerWidth >= pip.screen.width * .95 &&
      pip.innerHeight >= pip.screen.height * .95;
    if (!fullscreen) {
      if (callback != null) video.cancelVideoFrameCallback(callback);
      callback = undefined;
      canvas.hidden = true;
      return;
    }
    try {
      paint(performance.now());
      if (callback == null) callback = video.requestVideoFrameCallback(drawFrame);
    } catch {
      canvas.hidden = true;
    }
  }

  const options = { signal: events.signal };
  pip.addEventListener("resize", update, options);
  video.addEventListener("loadeddata", update, options);
  video.addEventListener("resize", update, options);
  update();
  return () => {
    events.abort();
    if (callback != null) video.cancelVideoFrameCallback(callback);
    canvas.remove();
  };
}
