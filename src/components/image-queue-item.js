import { releaseImagePreview } from "./image-preview.js";

let nextId = 1;

export function createImageQueueItem(file) {
  return {
    id: nextId++,
    file,
    name: file.name,
    size: file.size,
    format: null,
    status: "validating",
    preview: null,
    error: null,
    metadata: null,
    metadataStatus: "not-inspected",
  };
}

export function releaseQueueItem(item) {
  releaseImagePreview(item.preview);
  if (item.sanitizeResult?.url) URL.revokeObjectURL(item.sanitizeResult.url);
  item.preview = null;
}
