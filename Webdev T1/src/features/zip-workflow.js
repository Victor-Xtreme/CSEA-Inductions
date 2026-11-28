import { createZipEntryResult } from "../components/zip-entry-result.js";

export function initializeZipWorkflow(app) {
  const input = app.querySelector("#zip-input");
  const processButton = app.querySelector("#zip-process");
  const cancelButton = app.querySelector("#zip-cancel");
  const status = app.querySelector("#zip-status");
  const download = app.querySelector("#zip-download");
  const results = app.querySelector("#zip-results");
  let file = null;
  let outputUrl = null;
  let controller = null;

  input.addEventListener("change", () => {
    file = input.files[0] ?? null;
    processButton.disabled = !file || Boolean(controller);
    status.textContent = file ? "Ready to process locally." : "";
    results.replaceChildren();
    resetDownload();
  });
  cancelButton.addEventListener("click", cancelProcessing);
  processButton.addEventListener("click", processArchive);

  return () => {
    controller?.abort();
    if (outputUrl) URL.revokeObjectURL(outputUrl);
  };

  function resetDownload() {
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    outputUrl = null;
    download.hidden = true;
    download.removeAttribute("href");
  }

  function cancelProcessing() {
    if (!controller) return;
    controller.abort();
    status.textContent = "Cancellation requested; waiting for the current archive operation to finish…";
  }

  async function processArchive() {
    if (!file || controller) return;
    processButton.disabled = true;
    input.disabled = true;
    status.textContent = "Processing locally…";
    results.replaceChildren();
    controller = new AbortController();
    cancelButton.hidden = false;
    resetDownload();
    try {
      const { processZipInWorker } = await import("../processors/zip-worker-client.js");
      const result = await processZipInWorker(file, {
        recursive: app.querySelector("#zip-recursive").checked,
        signal: controller.signal,
        onProgress: updateProgress,
      });
      outputUrl = URL.createObjectURL(result.blob);
      download.href = outputUrl;
      download.download = result.name;
      download.hidden = false;
      const summary = result.summary;
      status.textContent = `Finished: ${summary.processed} processed, ${summary.failed} failed, ${summary.unsupported} unsupported images preserved, ${summary.preserved} other files preserved.`;
      results.append(...result.entries.map(createZipEntryResult));
    } catch (error) {
      status.textContent = error.name === "AbortError" ? "Archive processing cancelled." : error.message || "Archive processing failed.";
    } finally {
      controller = null;
      cancelButton.hidden = true;
      input.disabled = false;
      processButton.disabled = !file;
    }
  }

  function updateProgress({ phase, completed, total, percent, path }) {
    if (phase === "entry") status.textContent = `Processing ${completed + 1} of ${total}: ${path}`;
    else if (phase === "generating") status.textContent = `Building output archive…${Number.isFinite(percent) ? ` ${Math.round(percent)}%` : ""}`;
  }
}
