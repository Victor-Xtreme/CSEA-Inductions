import { ImageQueue } from "../components/image-queue.js";
import { createImageCard } from "../components/image-card.js";
import { inspectMetadata } from "../processors/metadata-inspector.js";
import { createImageActions } from "./image-actions.js";
import { bindBatchDownload } from "./batch-download.js";

export function initializeImageWorkflow(app) {
  const input = app.querySelector("#file-input");
  const dropzone = app.querySelector("#dropzone");
  const imageList = app.querySelector("#image-list");
  const countLabel = app.querySelector("#queue-count");
  const clearButton = app.querySelector("#clear-queue");
  const batchButton = app.querySelector("#batch-download");
  const batchStatus = app.querySelector("#batch-status");
  let actions;

  const queue = new ImageQueue({
    onChange: (items) => renderQueue(items),
    onReady: async (item) => {
      item.metadataStatus = "inspecting";
      queue.notify();
      item.metadata = await inspectMetadata(item.file);
      item.metadataStatus = item.metadata.status === "unverified" ? "inspection-warning" : "inspected";
      queue.notify();
    },
  });
  actions = createImageActions(queue);
  bindUpload(input, dropzone, queue);
  clearButton.addEventListener("click", () => { actions.abortAll(); queue.clear(); });
  bindBatchDownload(batchButton, batchStatus, queue);

  function renderQueue(items) {
    imageList.replaceChildren();
    for (const item of items) {
      imageList.append(createImageCard(
        item,
        (id) => { actions.cancelSanitizeItem(id); queue.remove(id); },
        actions.sanitizeItem,
        actions.cancelSanitizeItem,
        actions.invalidateSanitizedOutput,
        actions.cropItem,
      ));
    }
    countLabel.textContent = items.length === 0 ? "No images selected" :
      `${items.length} image${items.length === 1 ? "" : "s"} selected`;
    clearButton.hidden = items.length === 0;
    batchButton.hidden = !items.some((item) => item.sanitizeResult);
  }

  return () => { actions.abortAll(); queue.destroy(); };
}

function bindUpload(input, dropzone, queue) {
  const handleFiles = async (files) => {
    try { await queue.addFiles(files); }
    catch (error) { window.alert(error.message); }
  };
  dropzone.addEventListener("click", () => input.click());
  dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); input.click(); }
  });
  input.addEventListener("change", async () => { await handleFiles(input.files); input.value = ""; });
  dropzone.addEventListener("dragover", (event) => { event.preventDefault(); dropzone.classList.add("dragging"); });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragging"));
  dropzone.addEventListener("drop", async (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragging");
    await handleFiles(event.dataTransfer.files);
  });
}
