import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { processZip } from "../src/processors/zip-processor.js";
import { readFile } from "node:fs/promises";
import { Worker as NodeWorker } from "node:worker_threads";
import { sanitizeImage } from "../src/processors/image-sanitizer.js";
import { inspectMetadata } from "../src/processors/metadata-inspector.js";

describe("processZip", () => {
  it("runs ZIP inspection and sanitization inside the ZIP worker and returns a valid archive", async () => {
    const image = await readFile("tests/fixtures/metadata-gps.jpg");
    const source = new JSZip(); source.file("photo.jpg", image);
    const input = new Uint8Array(await source.generateAsync({ type: "uint8array" }));
    const worker = new NodeWorker(new URL("./fixtures/node-zip-worker-harness.js", import.meta.url), { type: "module" });
    const progress = [];
    try {
      const response = new Promise((resolve, reject) => {
        worker.on("message", (message) => {
          if (message.type === "progress") progress.push(message.progress);
          else if (message.id === 29) resolve(message);
        });
        worker.once("error", reject);
      });
      worker.postMessage({ id: 29, name: "worker-input.zip", recursive: true, bytes: input.buffer }, [input.buffer]);
      const result = await response;
      expect(result.error).toBeUndefined();
      expect(result.result.name).toBe("worker-input-clean.zip");
      expect(progress.some(({ phase }) => phase === "entry")).toBe(true);
      expect(progress.some(({ phase, percent }) => phase === "generating" && Number.isFinite(percent))).toBe(true);
      const output = await JSZip.loadAsync(result.blob);
      const sanitized = await output.file("photo.jpg").async("uint8array");
      expect(sanitized).not.toEqual(new Uint8Array(image));
      expect((await inspectMetadata(new Blob([sanitized], { type: "image/jpeg" }))).status).toBe("none-found");
    } finally {
      await worker.terminate();
    }
  });
});
