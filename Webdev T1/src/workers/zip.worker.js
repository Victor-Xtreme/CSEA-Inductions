import { processZip } from "../processors/zip-processor.js";
import { sanitizeImage } from "../processors/image-sanitizer.js";

self.addEventListener("message", async ({ data }) => {
  const { id, name, recursive, bytes } = data;
  try {
    const file = new Blob([bytes], { type: "application/zip" });
    const result = await processZip(file, {
      name,
      recursive,
      sanitize: async (input, format, { signal } = {}) => {
        if (signal?.aborted) throw new DOMException("Operation aborted.", "AbortError");
        return sanitizeImage(input, format);
      },
      onProgress: (progress) => self.postMessage({ id, type: "progress", progress }),
    });
    const blob = await result.blob.arrayBuffer();
    const { blob: _ignored, ...metadata } = result;
    self.postMessage({ id, type: "result", result: metadata, blob }, [blob]);
  } catch (error) {
    self.postMessage({ id, type: "result", error: { name: error?.name || "Error", message: error?.message || "ZIP processing failed." } });
  }
});
