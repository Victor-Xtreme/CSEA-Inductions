
export const LIMITS = Object.freeze({
  maxFileSizeBytes: 50 * 1024 * 1024, // 50 MB per image
  maxFiles: 100,
  signatureBytes: 16,
});

export const SUPPORTED_IMAGE_FORMATS = Object.freeze([
  "jpeg",
  "png",
  "webp",
  "gif",
  "heic",
]);
