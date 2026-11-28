import { sanitizeImageInWorker } from "../processors/image-worker-client.js";
import { prepareImageOutput } from "../processors/output-image.js";

/** Own per-image crop, sanitize, cancel, and stale-output behavior. */
export function createImageActions(queue) {
  const controllers = new Map();

  function cancelSanitizeItem(id) {
    controllers.get(id)?.abort();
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
      const { createCropEditor } = await import("../components/crop-editor.js");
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
    controllers.set(id, controller);
    item.sanitizing = true;
    item.sanitizeError = null;
    queue.notify();

    try {
      const bytes = new Uint8Array(await item.file.arrayBuffer());
      const sanitizerResult = await sanitizeImageInWorker(bytes, item.format, { signal: controller.signal });
      if (controller.signal.aborted) return;
      const output = await prepareImageOutput(item, sanitizerResult, controller.signal);
      if (!queue.getItems().includes(item)) return;
      output.result.blob = output.blob;
      output.result.url = URL.createObjectURL(output.blob);
      item.sanitizeResult = output.result;
      item.outputName = output.outputName;
    } catch (error) {
      if (error.name !== "AbortError") item.sanitizeError = error.message || "Sanitization failed.";
    } finally {
      controllers.delete(id);
      item.sanitizing = false;
      if (queue.getItems().includes(item)) queue.notify();
    }
  }

  function abortAll() {
    for (const controller of controllers.values()) controller.abort();
  }

  return { cancelSanitizeItem, invalidateSanitizedOutput, cropItem, sanitizeItem, abortAll };
}
