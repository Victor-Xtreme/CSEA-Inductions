
import { ImageQueue } from "./components/image-queue.js";
import { createImageCard } from "./components/image-card.js";
import { inspectMetadata } from "./processors/metadata-inspector.js";
import { sanitizeImageInWorker } from "./processors/image-worker-client.js";
import JSZip from "jszip";
import { detectImageFormat } from "./utils/file-detector.js";
import { uniqueFilename } from "./utils/filename.js";
import { diffMetadata } from "./processors/metadata-diff.js";

export function initializeApp() {
  const app = document.querySelector("#app");

  app.innerHTML = `
    <main class="app-shell">
      <header class="topbar">
        <div class="brand">
          <div class="brand-icon">✦</div>
          <span>CleanFrame</span>
        </div>
        <span class="privacy-label">
          ● Processing stays on your device
        </span>
      </header>

      <section class="hero">
        <p class="eyebrow">PRIVATE BY DESIGN</p>
        <h1>Your images.<br><span>Your privacy.</span></h1>
        <p class="subtitle">
          Remove hidden metadata from your images before sharing them.
          Everything happens locally in your browser.
        </p>
      </section>

      <section class="workspace">
        <nav class="tabs" role="tablist" aria-label="Processing mode">
          <button class="tab active" id="images-tab" role="tab" aria-selected="true" aria-controls="images-panel" data-mode="images">
            Images
          </button>
          <button class="tab" id="zip-tab" role="tab" aria-selected="false" aria-controls="zip-panel" tabindex="-1" data-mode="zip">
            ZIP archive
          </button>
        </nav>

        <div id="images-panel" role="tabpanel" aria-labelledby="images-tab" tabindex="0">
          <div class="upload-panel">
            <input
              id="file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              hidden
            />

            <div id="dropzone" class="dropzone"
              tabindex="0" role="button"
              aria-label="Choose or drop images">

              <div class="upload-icon">↑</div>
              <h2>Drop your images here</h2>
              <p>or <span>browse files</span> from your device</p>
              <small>JPEG, PNG, WebP and GIF · Maximum 50 MB each</small>
            </div>
          </div>

          <section class="queue-section">
            <div class="queue-heading">
              <div>
                <h2>Your images</h2>
                <p id="queue-count">No images selected</p>
              </div>

              <button id="clear-queue" class="clear-button"
                type="button" hidden>
                Clear all
              </button>
              <button id="batch-download" class="clear-button" type="button" hidden>Download sanitized images as ZIP</button>
            </div>
            <p id="batch-status" role="status" aria-live="polite"></p>

            <div id="image-list" class="image-grid"></div>
          </section>
        </div>

        <div id="zip-panel" role="tabpanel" aria-labelledby="zip-tab" tabindex="0" hidden>
          <div class="upload-panel">
            <label for="zip-input">Choose a ZIP archive</label>
            <input id="zip-input" type="file" accept=".zip,application/zip" />
            <label><input type="checkbox" id="zip-recursive" /> Include images in subfolders</label>
            <p id="zip-status" role="status"></p>
            <button id="zip-process" class="clear-button" type="button" disabled>Sanitize archive</button>
            <button id="zip-cancel" class="clear-button" type="button" hidden>Cancel processing</button>
            <a id="zip-download" hidden>Download sanitized archive</a>
            <div id="zip-results"></div>
          </div>
        </div>
      </section>

      <footer>
        No uploads. No accounts. No tracking.
      </footer>
    </main>
  `;

  const input = app.querySelector("#file-input");
  const dropzone = app.querySelector("#dropzone");
  const imageList = app.querySelector("#image-list");
  const countLabel = app.querySelector("#queue-count");
  const clearButton = app.querySelector("#clear-queue");
  const batchButton = app.querySelector("#batch-download");
  const batchStatus = app.querySelector("#batch-status");
  const zipInput = app.querySelector("#zip-input");
  const zipProcess = app.querySelector("#zip-process");
  const zipCancel = app.querySelector("#zip-cancel");
  const zipStatus = app.querySelector("#zip-status");
  const zipDownload = app.querySelector("#zip-download");
  const zipResults = app.querySelector("#zip-results");
  let zipFile = null;
  let zipUrl = null;
  let zipController = null;
  const sanitizeControllers = new Map();

  const imagesPanel = app.querySelector("#images-panel");
  const zipPanel = app.querySelector("#zip-panel");

  function renderQueue(items) {
    imageList.replaceChildren();

    for (const item of items) {
      imageList.append(
        createImageCard(item, (id) => { cancelSanitizeItem(id); queue.remove(id); }, sanitizeItem, cancelSanitizeItem, invalidateSanitizedOutput, cropItem)
      );
    }

    const count = items.length;

    countLabel.textContent = count === 0
      ? "No images selected"
      : `${count} image${count === 1 ? "" : "s"} selected`;

    clearButton.hidden = count === 0;
    batchButton.hidden = !items.some((item) => item.sanitizeResult);
  }

  const queue = new ImageQueue({
    onChange: renderQueue,

    onReady: async (item) => {
      item.metadataStatus = "inspecting";
      queue.notify();
      item.metadata = await inspectMetadata(item.file);
      item.metadataStatus = item.metadata.status === "unverified" ? "inspection-warning" : "inspected";
      queue.notify();
    },
  });

  function cancelSanitizeItem(id) {
    sanitizeControllers.get(id)?.abort();
  }

  function invalidateSanitizedOutput(id) {
    const item = queue.getItems().find((entry) => entry.id === id);
    if (!item) return;
    if (item.sanitizeResult?.url) URL.revokeObjectURL(item.sanitizeResult.url);
    item.sanitizeResult = null;
    item.sanitizeError = null;
    queue.notify();
  }

  async function cropItem(id) {
    const item = queue.getItems().find((entry) => entry.id === id);
    if (!item || item.sanitizing) return;
    try {
      const { createCropEditor } = await import("./components/crop-editor.js");
      const crop = await createCropEditor(item.file, item.format);
      if (!crop || !queue.getItems().includes(item)) return;
      item.cropBlob = crop.blob;
      item.cropDimensions = { width: crop.width, height: crop.height };
      invalidateSanitizedOutput(id);
    } catch (error) {
      item.sanitizeError = error.message || "Could not open the crop editor.";
      queue.notify();
    }
  }

  async function sanitizeItem(id) {
    const item = queue.getItems().find((entry) => entry.id === id);
    if (!item || item.sanitizing) return;
    const controller = new AbortController();
    sanitizeControllers.set(id, controller);
    item.sanitizing = true; item.sanitizeError = null; queue.notify();
    try {
      const result = await sanitizeImageInWorker(new Uint8Array(await item.file.arrayBuffer()), item.format, { signal: controller.signal });
      if (controller.signal.aborted) return;
      let outputBytes = result.bytes;
      const hasCrop = Boolean(item.cropBlob);
      const requestedFormat = item.outputFormat ?? "original";
      if (hasCrop) {
        outputBytes = new Uint8Array(await item.cropBlob.arrayBuffer());
        result.preserved = ["cropped image pixels after browser re-encoding"];
        result.warnings = [...(result.warnings ?? []), "Cropping re-encoded pixels and may affect image quality or color profile."];
      }
      if (requestedFormat !== "original") {
        const source = URL.createObjectURL(hasCrop
          ? new Blob([outputBytes], { type: item.file.type || `image/${item.format}` })
          : item.file);
        try {
          const image = new Image(); image.src = source;
          await image.decode();
          if (controller.signal.aborted) return;
          const canvas = document.createElement("canvas"); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
          const context = canvas.getContext("2d");
          if (requestedFormat === "jpeg") { context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height); }
          context.drawImage(image, 0, 0);
          const quality = Math.min(1, Math.max(0.1, Number(item.outputQuality ?? 0.92)));
          const converted = await new Promise((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Format conversion failed.")), `image/${requestedFormat}`, quality));
          outputBytes = new Uint8Array(await converted.arrayBuffer());
          result.preserved = ["pixels after browser re-encoding"];
          result.warnings = [...(result.warnings ?? []), "Format conversion re-encoded image pixels and may affect quality, transparency, or color profile."];
        } finally { URL.revokeObjectURL(source); }
      }
      const outputFormat = requestedFormat === "original" ? item.format : requestedFormat;
      const blob = new Blob([outputBytes], { type: `image/${outputFormat}` });
      const outputMetadata = await inspectMetadata(blob);
      if (controller.signal.aborted) return;
      if (outputMetadata.status === "found") throw new Error("Output verification found readable metadata; no download was offered.");
      if (outputMetadata.warnings?.length) {
        result.warnings = [...(result.warnings ?? []), ...outputMetadata.warnings.map((warning) => `Output inspection: ${warning}`)];
        result.verification = "partial";
        result.verified = false;
      }
      if (requestedFormat !== "original") {
        const actualFormat = detectImageFormat(outputBytes);
        if (actualFormat !== outputFormat) throw new Error(`Browser produced ${actualFormat ?? "an unknown format"} instead of ${outputFormat}.`);
      }
      result.comparison = diffMetadata(item.metadata, outputMetadata);
      // The card may have been removed while worker processing or inspection ran.
      if (!queue.getItems().includes(item)) return;
      result.blob = blob;
      result.url = URL.createObjectURL(blob);
      item.sanitizeResult = result;
      item.outputName = item.name.replace(/(\.[^.]+)?$/, `-clean.${outputFormat === "jpeg" ? "jpg" : outputFormat}`);
    } catch (error) { if (error.name !== "AbortError") item.sanitizeError = error.message || "Sanitization failed."; }
    finally { sanitizeControllers.delete(id); item.sanitizing = false; if (queue.getItems().includes(item)) queue.notify(); }
  }

  async function handleFiles(files) {
    try {
      await queue.addFiles(files);
    } catch (error) {
      window.alert(error.message);
    }
  }

  dropzone.addEventListener("click", () => {
    input.click();
  });

  dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      input.click();
    }
  });

  input.addEventListener("change", async () => {
    await handleFiles(input.files);
    input.value = "";
  });

  dropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropzone.classList.add("dragging");
  });

  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("dragging");
  });

  dropzone.addEventListener("drop", async (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragging");
    await handleFiles(event.dataTransfer.files);
  });

  clearButton.addEventListener("click", () => {
    for (const controller of sanitizeControllers.values()) controller.abort();
    queue.clear();
  });

  batchButton.addEventListener("click", async () => {
    if (batchButton.disabled) return;
    const sanitizedItems = queue.getItems().filter((item) => item.sanitizeResult);
    if (!sanitizedItems.length) return;
    batchButton.disabled = true;
    batchStatus.textContent = `Building archive for ${sanitizedItems.length} image${sanitizedItems.length === 1 ? "" : "s"}…`;
    try {
      const zip = new JSZip();
      const usedNames = new Set();
      for (const item of sanitizedItems) zip.file(uniqueFilename(item.outputName, usedNames), item.sanitizeResult.blob);
      const blob = await zip.generateAsync({ type: "blob" }, ({ percent }) => {
        batchStatus.textContent = `Building archive… ${Math.round(percent)}%`;
      });
      const url = URL.createObjectURL(blob); const link = document.createElement("a");
      link.href = url; link.download = "cleanframe-sanitized.zip"; document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      batchStatus.textContent = `Downloaded archive with ${sanitizedItems.length} sanitized image${sanitizedItems.length === 1 ? "" : "s"}.`;
    } catch (error) {
      batchStatus.textContent = error.message || "Could not build the sanitized archive.";
    } finally {
      batchButton.disabled = false;
    }
  });

  zipInput.addEventListener("change", () => {
    zipFile = zipInput.files[0] ?? null;
    zipProcess.disabled = !zipFile || Boolean(zipController);
    zipStatus.textContent = zipFile ? "Ready to process locally." : "";
    zipResults.replaceChildren();
    zipDownload.hidden = true;
    zipDownload.removeAttribute("href");
    if (zipUrl) URL.revokeObjectURL(zipUrl);
    zipUrl = null;
  });
  zipCancel.addEventListener("click", () => {
    if (!zipController) return;
    zipController.abort();
    zipStatus.textContent = "Cancellation requested; waiting for the current archive operation to finish…";
  });
  zipProcess.addEventListener("click", async () => {
    if (!zipFile || zipController) return;
    zipProcess.disabled = true; zipInput.disabled = true; zipStatus.textContent = "Processing locally…"; zipResults.replaceChildren();
    zipController = new AbortController(); zipCancel.hidden = false;
    if (zipUrl) URL.revokeObjectURL(zipUrl);
    zipUrl = null; zipDownload.hidden = true; zipDownload.removeAttribute("href");
    try {
      const { processZipInWorker } = await import("./processors/zip-worker-client.js");
      const result = await processZipInWorker(zipFile, {
        recursive: app.querySelector("#zip-recursive").checked,
        signal: zipController.signal,
        onProgress: ({ phase, completed, total, percent, path }) => {
          zipStatus.textContent = phase === "entry"
            ? `Processing ${completed + 1} of ${total}: ${path}`
            : phase === "generating" ? `Building output archive…${Number.isFinite(percent) ? ` ${Math.round(percent)}%` : ""}` : zipStatus.textContent;
        },
      });
      zipUrl = URL.createObjectURL(result.blob); zipDownload.href = zipUrl; zipDownload.download = result.name; zipDownload.hidden = false;
      zipStatus.textContent = `Finished: ${result.summary.processed} processed, ${result.summary.failed} failed, ${result.summary.unsupported} unsupported images preserved, ${result.summary.preserved} other files preserved.`;
      for (const entry of result.entries) {
        const row = document.createElement("p");
        const metadata = entry.metadata;
        const metadataSummary = metadata
          ? `; metadata found: ${metadata.discovered.length ? metadata.discovered.join(", ") : "none readable"}; fields removed: ${metadata.removed.length ? metadata.removed.join(", ") : "none"}; preserved: ${metadata.preserved.length ? metadata.preserved.join(", ") : "none"}; changed: ${metadata.changed.length ? metadata.changed.join(", ") : "none"}; remaining: ${metadata.remaining.length ? metadata.remaining.join(", ") : "none"}`
          : "";
        row.textContent = `${entry.path}: ${entry.status}${entry.message ? ` — ${entry.message}` : ""}${entry.removed?.length ? `; removed chunks: ${entry.removed.join(", ")}` : ""}${metadataSummary}${entry.warnings?.length ? `; warning: ${entry.warnings.join(" ")}` : ""}`;
        zipResults.append(row);
      }
    } catch (error) { zipStatus.textContent = error.name === "AbortError" ? "Archive processing cancelled." : error.message || "Archive processing failed."; }
    finally { zipController = null; zipCancel.hidden = true; zipInput.disabled = false; zipProcess.disabled = !zipFile; }
  });

  app.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const mode = tab.dataset.mode;

      app.querySelectorAll(".tab").forEach((button) => {
        button.classList.toggle("active", button === tab);
        button.setAttribute("aria-selected", button === tab ? "true" : "false");
        button.tabIndex = button === tab ? 0 : -1;
      });

      imagesPanel.hidden = mode !== "images";
      zipPanel.hidden = mode !== "zip";
    });
    tab.addEventListener("keydown", (event) => {
      const tabs = [...app.querySelectorAll(".tab")];
      const index = tabs.indexOf(tab);
      const next = event.key === "ArrowRight" || event.key === "Home" ?
        (event.key === "Home" ? 0 : (index + 1) % tabs.length) :
        event.key === "ArrowLeft" || event.key === "End" ?
          (event.key === "End" ? tabs.length - 1 : (index - 1 + tabs.length) % tabs.length) : -1;
      if (next >= 0) { event.preventDefault(); tabs[next].focus(); tabs[next].click(); }
    });
  });

  // Release previews if the app is explicitly torn down.
  return () => {
    for (const controller of sanitizeControllers.values()) controller.abort();
    zipController?.abort();
    queue.destroy();
    if (zipUrl) URL.revokeObjectURL(zipUrl);
  };
}
