
import {
  validateImageFile,
  validateFileCount,
} from "../utils/file-validator.js";

import {
  createImagePreview,
  releaseImagePreview,
} from "./image-preview.js";

let nextId = 1;

export class ImageQueue {
  constructor({ onChange, onReady } = {}) {
    this.items = [];
    this.onChange = onChange ?? (() => {});
    this.onReady = onReady ?? (() => {});
  }

  getItems() {
    return [...this.items];
  }

  notify() {
    this.onChange(this.getItems());
  }

  async addFiles(files) {
    const incoming = [...files];

    const countCheck = validateFileCount(
      this.items.length,
      incoming.length
    );

    if (!countCheck.valid) {
      throw new Error(countCheck.error);
    }

    for (const file of incoming) {
      const item = {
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

      this.items.push(item);
      this.notify();

      try {
        const validation = await validateImageFile(file);

        if (!this.items.includes(item)) continue;

        if (!validation.valid) {
          item.status = "error";
          item.error = validation.errors.join(" ");
          this.notify();
          continue;
        }

        item.format = validation.format;
        item.status = "previewing";
        this.notify();

        const preview = await createImagePreview(file);

        // The image might have been removed while decoding.
        if (!this.items.includes(item)) {
          releaseImagePreview(preview);
          continue;
        }

        item.preview = preview;
        item.status = "ready";

        this.notify();

        // Optional integration point for the metadata inspector.
        try {
          await this.onReady(item);
        } catch (error) {
          item.metadataStatus = "inspection-error";
          item.metadataError = error.message;
          this.notify();
        }
      } catch (error) {
        if (!this.items.includes(item)) continue;

        item.status = "error";
        item.error = error.message || "Could not process this image.";
        this.notify();
      }
    }
  }

  remove(id) {
    const index = this.items.findIndex(
      (item) => item.id === id
    );

    if (index === -1) return;

    const [item] = this.items.splice(index, 1);

    releaseImagePreview(item.preview);
    if (item.sanitizeResult?.url) URL.revokeObjectURL(item.sanitizeResult.url);
    item.preview = null;

    this.notify();
  }

  clear() {
    for (const item of this.items) {
      releaseImagePreview(item.preview);
      if (item.sanitizeResult?.url) URL.revokeObjectURL(item.sanitizeResult.url);
      item.preview = null;
    }

    this.items = [];
    this.notify();
  }

  destroy() {
    this.clear();
    this.onChange = () => {};
    this.onReady = () => {};
  }
}
