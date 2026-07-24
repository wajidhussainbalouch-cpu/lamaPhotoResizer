/* =========================================================
   lamaPhotoResizer — app.js
   lamaStudio.pk — 100% client-side image processing.
   ========================================================= */

(() => {
  "use strict";

  /* ---------------- Constants ---------------- */
  const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
  const PRESET_KEY = "lamaPhotoResizer.preset.v1";
  const THEME_KEY = "lamaPhotoResizer.theme";

  /* ---------------- DOM refs ---------------- */
  const $ = (sel) => document.querySelector(sel);

  const dropzone       = $("#dropzone");
  const fileInput      = $("#fileInput");
  const grid           = $("#previewGrid");
  const emptyNote      = $("#emptyNote");
  const batchBar       = $("#batchBar");
  const batchCountEl   = $("#batchCount");
  const batchStatusEl  = $("#batchStatus");
  const clearAllBtn    = $("#clearAllBtn");
  const processAllBtn  = $("#processAllBtn");
  const downloadZipBtn = $("#downloadZipBtn");
  const cardTemplate   = $("#cardTemplate");

  const bgSwatches   = document.querySelectorAll("#bgSwatches .swatch");
  const dimPreset    = $("#dimPreset");
  const widthInput   = $("#widthInput");
  const heightInput  = $("#heightInput");
  const lockAspect   = $("#lockAspect");
  const minKBInput   = $("#minKB");
  const maxKBInput   = $("#maxKB");
  const outputFormat = $("#outputFormat");
  const savePresetBtn = $("#savePresetBtn");
  const presetStatus  = $("#presetStatus");
  const themeToggle   = $("#themeToggle");

  /* ---------------- State ---------------- */
  // settings mirrors whatever is currently on screen; this is what
  // gets applied to every photo added to the batch, and what gets
  // written to localStorage when the user hits "Save as my default".
  let settings = {
    bgMode: "none",     // none | white | blue | navy
    bgColor: "transparent",
    width: 800,
    height: 600,
    lockAspect: false,
    minKB: 10,
    maxKB: 25,
    format: "image/jpeg",
  };

  // batch items: { id, file, originalUrl, img, status, resultBlob, resultUrl, resultBytes, cardEl }
  let items = [];
  let idCounter = 0;

  /* ---------------- Init ---------------- */
  loadTheme();
  loadPreset();
  bindEvents();
  refreshBatchBar();

  /* =====================================================
     Settings panel wiring
     ===================================================== */
  function bindEvents() {
    // theme
    themeToggle.addEventListener("click", toggleTheme);

    // background swatches
    bgSwatches.forEach((btn) => {
      btn.addEventListener("click", () => {
        bgSwatches.forEach((b) => b.setAttribute("aria-pressed", "false"));
        btn.setAttribute("aria-pressed", "true");
        settings.bgMode = btn.dataset.bg;
        settings.bgColor = btn.dataset.color;
      });
    });

    // dimension preset dropdown
    dimPreset.addEventListener("change", () => {
      if (dimPreset.value === "custom") return;
      const [w, h] = dimPreset.value.split("x").map(Number);
      widthInput.value = w;
      heightInput.value = h;
      settings.width = w;
      settings.height = h;
    });

    widthInput.addEventListener("input", () => {
      settings.width = clampInt(widthInput.value, 16, 6000, 800);
      dimPreset.value = "custom";
    });
    heightInput.addEventListener("input", () => {
      settings.height = clampInt(heightInput.value, 16, 6000, 600);
      dimPreset.value = "custom";
    });

    lockAspect.addEventListener("change", () => {
      settings.lockAspect = lockAspect.checked;
      heightInput.disabled = lockAspect.checked;
      heightInput.style.opacity = lockAspect.checked ? 0.5 : 1;
    });

    minKBInput.addEventListener("input", () => {
      settings.minKB = clampInt(minKBInput.value, 1, 10000, 10);
    });
    maxKBInput.addEventListener("input", () => {
      settings.maxKB = clampInt(maxKBInput.value, 1, 10000, 25);
      if (settings.maxKB < settings.minKB) {
        settings.minKB = settings.maxKB;
        minKBInput.value = settings.minKB;
      }
    });

    outputFormat.addEventListener("change", () => {
      settings.format = outputFormat.value;
    });

    savePresetBtn.addEventListener("click", savePreset);

    // dropzone / file input
    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); }
    });
    dropzone.addEventListener("dragover", (e) => { e.preventDefault(); dropzone.classList.add("dragover"); });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
      handleFiles(e.dataTransfer.files);
    });
    fileInput.addEventListener("change", (e) => {
      handleFiles(e.target.files);
      fileInput.value = "";
    });

    clearAllBtn.addEventListener("click", clearAll);
    processAllBtn.addEventListener("click", processAll);
    downloadZipBtn.addEventListener("click", downloadAllAsZip);
  }

  function clampInt(val, min, max, fallback) {
    const n = parseInt(val, 10);
    if (Number.isNaN(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  /* =====================================================
     Theme
     ===================================================== */
  function loadTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = saved || (prefersDark ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", theme);
  }
  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(THEME_KEY, next);
  }

  /* =====================================================
     Presets (persistent settings)
     ===================================================== */
  function loadPreset() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(PRESET_KEY)); } catch (_) { /* ignore */ }
    if (saved) settings = { ...settings, ...saved };
    applySettingsToUI();
  }

  function savePreset() {
    localStorage.setItem(PRESET_KEY, JSON.stringify(settings));
    presetStatus.textContent = "Saved — new photos will use this configuration automatically.";
    setTimeout(() => { presetStatus.textContent = ""; }, 4000);
  }

  function applySettingsToUI() {
    bgSwatches.forEach((b) => {
      const active = b.dataset.bg === settings.bgMode;
      b.setAttribute("aria-pressed", String(active));
    });
    widthInput.value = settings.width;
    heightInput.value = settings.height;
    lockAspect.checked = settings.lockAspect;
    heightInput.disabled = settings.lockAspect;
    heightInput.style.opacity = settings.lockAspect ? 0.5 : 1;
    minKBInput.value = settings.minKB;
    maxKBInput.value = settings.maxKB;
    outputFormat.value = settings.format;

    const presetKeyGuess = `${settings.width}x${settings.height}`;
    dimPreset.value = [...dimPreset.options].some((o) => o.value === presetKeyGuess) ? presetKeyGuess : "custom";
  }

  /* =====================================================
     File intake
     ===================================================== */
  function handleFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => ACCEPTED_TYPES.includes(f.type));
    if (!files.length) return;

    files.forEach((file) => {
      const id = `img_${++idCounter}`;
      const originalUrl = URL.createObjectURL(file);
      const item = {
        id, file, originalUrl,
        img: null,
        status: "pending", // pending | processing | done | error
        resultBlob: null, resultUrl: null, resultBytes: 0,
        cardEl: null,
      };
      items.push(item);
      renderCard(item);
    });

    emptyNote.hidden = items.length > 0;
    processAllBtn.disabled = items.length === 0;
    refreshBatchBar();
  }

  function renderCard(item) {
    const node = cardTemplate.content.firstElementChild.cloneNode(true);
    item.cardEl = node;

    const beforeImg = node.querySelector(".before-img");
    beforeImg.src = item.originalUrl;

    node.querySelector(".card-name").textContent = item.file.name;
    node.querySelector(".card-name").title = item.file.name;
    node.querySelector(".stat-dim").textContent = "…";
    node.querySelector(".stat-size").textContent = formatBytes(item.file.size) + " → …";

    node.querySelector(".btn-remove").addEventListener("click", () => removeItem(item.id));
    node.querySelector(".btn-download").addEventListener("click", () => downloadSingle(item.id));

    grid.appendChild(node);

    const im = new Image();
    im.onload = () => { item.img = im; };
    im.src = item.originalUrl;
  }

  function removeItem(id) {
    const idx = items.findIndex((it) => it.id === id);
    if (idx === -1) return;
    const [item] = items.splice(idx, 1);
    if (item.cardEl) item.cardEl.remove();
    URL.revokeObjectURL(item.originalUrl);
    if (item.resultUrl) URL.revokeObjectURL(item.resultUrl);
    emptyNote.hidden = items.length > 0;
    processAllBtn.disabled = items.length === 0;
    refreshBatchBar();
  }

  function clearAll() {
    items.forEach((item) => {
      URL.revokeObjectURL(item.originalUrl);
      if (item.resultUrl) URL.revokeObjectURL(item.resultUrl);
    });
    items = [];
    grid.innerHTML = "";
    emptyNote.hidden = false;
    processAllBtn.disabled = true;
    downloadZipBtn.disabled = true;
    refreshBatchBar();
  }

  function refreshBatchBar() {
    if (items.length === 0) { batchBar.hidden = true; return; }
    batchBar.hidden = false;
    batchCountEl.textContent = `${items.length} photo${items.length === 1 ? "" : "s"}`;
    const done = items.filter((i) => i.status === "done").length;
    batchStatusEl.textContent = done === items.length ? "all processed" : `${done} of ${items.length} processed`;
  }

  /* =====================================================
     Processing pipeline
     ===================================================== */
  async function processAll() {
    processAllBtn.disabled = true;
    batchStatusEl.textContent = "processing…";

    for (const item of items) {
      if (item.status === "done") continue;
      await processOne(item).catch((err) => {
        console.error("lamaPhotoResizer processing error:", err);
        item.status = "error";
        const stat = item.cardEl.querySelector(".stat-size");
        stat.textContent = "Could not process this file";
        stat.classList.add("warn");
      });
    }

    processAllBtn.disabled = false;
    downloadZipBtn.disabled = !items.some((i) => i.status === "done");
    refreshBatchBar();
  }

  async function processOne(item) {
    item.status = "processing";
    const card = item.cardEl;
    const afterImg = card.querySelector(".after-img");
    const spinner = card.querySelector(".spinner");
    const stamp = card.querySelector(".stamp-badge");

    const img = item.img || (await waitForImage(item));

    // 1. Work out target dimensions for THIS photo.
    let targetW = settings.width;
    let targetH = settings.lockAspect
      ? Math.round(settings.width * (img.naturalHeight / img.naturalWidth))
      : settings.height;

    // 2. Draw to canvas: fill background, then contain-fit the photo.
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");

    const wantsTransparency = settings.bgMode === "none" && settings.format !== "image/jpeg";
    if (!wantsTransparency) {
      // JPEG never supports alpha, and "keep original" still needs a
      // fallback fill so unmatched areas don't render solid black.
      ctx.fillStyle = settings.bgMode === "none" ? "#ffffff" : settings.bgColor;
      ctx.fillRect(0, 0, targetW, targetH);
    }

    const scale = Math.min(targetW / img.naturalWidth, targetH / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const dx = (targetW - drawW) / 2;
    const dy = (targetH - drawH) / 2;
    ctx.drawImage(img, dx, dy, drawW, drawH);

    // 3. Compress iteratively until we land inside [minKB, maxKB].
    const minBytes = settings.minKB * 1024;
    const maxBytes = settings.maxKB * 1024;
    const { blob, withinRange } = await compressToTarget(canvas, settings.format, minBytes, maxBytes);

    // 4. Update state + UI.
    if (item.resultUrl) URL.revokeObjectURL(item.resultUrl);
    item.resultBlob = blob;
    item.resultBytes = blob.size;
    item.resultUrl = URL.createObjectURL(blob);
    item.status = "done";

    spinner.hidden = true;
    afterImg.src = item.resultUrl;
    afterImg.hidden = false;
    stamp.hidden = false;

    card.querySelector(".stat-dim").textContent = `${targetW}×${targetH}px`;
    const sizeStat = card.querySelector(".stat-size");
    sizeStat.textContent = `${formatBytes(item.file.size)} → ${formatBytes(item.resultBytes)}`;
    sizeStat.classList.toggle("ok", withinRange);
    sizeStat.classList.toggle("warn", !withinRange);

    const dlBtn = card.querySelector(".btn-download");
    dlBtn.disabled = false;

    refreshBatchBar();
  }

  function waitForImage(item) {
    return new Promise((resolve) => {
      const im = new Image();
      im.onload = () => { item.img = im; resolve(im); };
      im.src = item.originalUrl;
    });
  }

  function canvasToBlob(canvas, mime, quality) {
    return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
  }

  // Binary-searches the JPEG/WebP quality parameter until the encoded
  // blob's byte size falls inside [minBytes, maxBytes]. PNG is lossless
  // (quality is ignored by the browser), so for PNG we simply report
  // whether the natural output already falls in range.
  async function compressToTarget(canvas, mime, minBytes, maxBytes) {
    if (mime === "image/png") {
      const blob = await canvasToBlob(canvas, mime, 1);
      return { blob, withinRange: blob.size >= minBytes && blob.size <= maxBytes };
    }

    let lo = 0.02, hi = 0.97;
    let best = await canvasToBlob(canvas, mime, hi);
    let bestDiff = distanceToRange(best.size, minBytes, maxBytes);

    for (let i = 0; i < 9; i++) {
      const mid = (lo + hi) / 2;
      const blob = await canvasToBlob(canvas, mime, mid);
      const diff = distanceToRange(blob.size, minBytes, maxBytes);

      if (diff < bestDiff) { best = blob; bestDiff = diff; }
      if (diff === 0) break;

      if (blob.size > maxBytes) {
        hi = mid; // too big — push quality down
      } else if (blob.size < minBytes) {
        lo = mid; // too small — allow more quality/detail
      } else {
        break; // inside range
      }
    }

    return { blob: best, withinRange: best.size >= minBytes && best.size <= maxBytes };
  }

  function distanceToRange(size, min, max) {
    if (size < min) return min - size;
    if (size > max) return size - max;
    return 0;
  }

  /* =====================================================
     Downloads
     ===================================================== */
  function extensionFor(mime) {
    return { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[mime] || "jpg";
  }

  function outputName(item) {
    const base = item.file.name.replace(/\.[^.]+$/, "");
    return `${base}-lamaResized.${extensionFor(settings.format)}`;
  }

  function downloadSingle(id) {
    const item = items.find((i) => i.id === id);
    if (!item || !item.resultBlob) return;
    const a = document.createElement("a");
    a.href = item.resultUrl;
    a.download = outputName(item);
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function downloadAllAsZip() {
    const ready = items.filter((i) => i.status === "done" && i.resultBlob);
    if (!ready.length) return;

    downloadZipBtn.disabled = true;
    const originalLabel = downloadZipBtn.textContent;
    downloadZipBtn.textContent = "Zipping…";

    try {
      const zip = new JSZip();
      const usedNames = new Set();
      ready.forEach((item) => {
        let name = outputName(item);
        let i = 2;
        while (usedNames.has(name)) {
          name = outputName(item).replace(/(\.[^.]+)$/, `-${i++}$1`);
        }
        usedNames.add(name);
        zip.file(name, item.resultBlob);
      });

      const content = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(content);
      const a = document.createElement("a");
      a.href = url;
      a.download = "lamaPhotoResizer-batch.zip";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally {
      downloadZipBtn.textContent = originalLabel;
      downloadZipBtn.disabled = false;
    }
  }

  /* =====================================================
     Utils
     ===================================================== */
  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(2)} MB`;
  }
})();
