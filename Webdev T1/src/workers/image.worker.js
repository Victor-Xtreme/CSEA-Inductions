import { sanitizeImage } from "../processors/image-sanitizer.js";

self.addEventListener("message", ({ data }) => {
  const { id, bytes, format } = data;
  try {
    const result = sanitizeImage(new Uint8Array(bytes), format);
    self.postMessage({ id, result: { ...result, bytes: result.bytes.buffer } }, [result.bytes.buffer]);
  } catch (error) {
    self.postMessage({ id, error: error?.message || "Image sanitization failed." });
  }
});
