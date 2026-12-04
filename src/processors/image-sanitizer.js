import { sanitizePng } from "./png-sanitizer.js";
import { sanitizeJpeg } from "./jpeg-sanitizer.js";
import { sanitizeWebp } from "./webp-sanitizer.js";
import { sanitizeGif } from "./gif-sanitizer.js";
import { sanitizeHeic } from "./heic-sanitizer.js";
import { detectImageFormat } from "../utils/file-detector.js";

export function sanitizeImage(input, format = detectImageFormat(input)) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  let result;
  if (format === "png") result = sanitizePng(bytes);
  else if (format === "jpeg") result = sanitizeJpeg(bytes);
  else if (format === "webp") result = sanitizeWebp(bytes);
  else if (format === "gif") result = sanitizeGif(bytes);
  else if (format === "heic") result = sanitizeHeic(bytes);
  else throw new Error("Unsupported image format.");
  if (detectImageFormat(result.bytes) !== format) throw new Error("Output format verification failed.");
  const warnings = result.warnings ?? [];
  return { ...result, warnings, verification: warnings.length ? "partial" : "verified", verified: warnings.length === 0 };
}
