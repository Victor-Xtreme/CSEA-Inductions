import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { processZip } from "../src/processors/zip-processor.js";
import { readFile } from "node:fs/promises";
import { Worker as NodeWorker } from "node:worker_threads";
import { sanitizeImage } from "../src/processors/image-sanitizer.js";
import { inspectMetadata } from "../src/processors/metadata-inspector.js";

describe("processZip", () => {
  it("preserves non-image entries and reports them", async () => {
    const source = new JSZip(); source.file("readme.txt", "hello");
    const file = new File([await source.generateAsync({ type: "uint8array" })], "input.zip");
    const result = await processZip(file);
    const output = await JSZip.loadAsync(result.blob);
    expect(await output.file("readme.txt").async("string")).toBe("hello");
    expect(result.entries[0].status).toBe("preserved");
    expect(result.name).toBe("input-clean.zip");
  });

  it("preserves explicit empty directories", async () => {
    const source = new JSZip(); source.folder("empty/nested"); source.file("note.txt", "kept");
    const file = new File([await source.generateAsync({ type: "uint8array" })], "folders.zip");
    const result = await processZip(file);
    const output = await JSZip.loadAsync(result.blob);
    expect(output.files["empty/nested/"].dir).toBe(true);
    expect(result.entries.some((entry) => entry.status === "directory preserved")).toBe(true);
  });

  it("counts directory entries toward the archive entry limit", async () => {
    const source = new JSZip();
    for (let index = 0; index < 1001; index++) source.folder(`directory-${index}`);
    const file = new File([await source.generateAsync({ type: "uint8array" })], "many-folders.zip");
    await expect(processZip(file)).rejects.toThrow(/more than 1000 entries/);
  });

  it("rejects unsafe traversal paths", async () => {
    const source = new JSZip(); source.file("../outside.txt", "unsafe");
    const file = new File([await source.generateAsync({ type: "uint8array" })], "input.zip");
    const result = await processZip(file);
    expect(result.entries[0].status).toBe("rejected");
  });

  it("rejects NUL and ambiguous dot-segment archive names", async () => {
    const source = new JSZip(); source.file("safe\0name.txt", "nul"); source.file("folder/./note.txt", "dot");
    const file = new File([await source.generateAsync({ type: "uint8array" })], "ambiguous-paths.zip");
    const result = await processZip(file);
    expect(result.entries.filter((entry) => entry.status === "rejected")).toHaveLength(2);
    expect(result.entries.find((entry) => entry.path.includes("\0"))?.status).toBe("rejected");
    expect(result.entries.find((entry) => entry.path === "folder/./note.txt")?.status).toBe("rejected");
  });

  it("reports corrupt entry data through CRC verification", async () => {
    const source = new JSZip(); source.file("note.txt", "integrity check");
    const bytes = new Uint8Array(await source.generateAsync({ type: "uint8array", compression: "STORE" }));
    const payloadAt = 30 + new DataView(bytes.buffer).getUint16(26, true) + new DataView(bytes.buffer).getUint16(28, true);
    bytes[payloadAt] ^= 1;
    const result = await processZip(new File([bytes], "broken.zip"));
    expect(result.entries[0].status).toBe("failed");
    expect(result.entries[0].message).toMatch(/CRC/);
  });

  it("sanitizes top-level images and only processes nested images in recursive mode", async () => {
    const image = await readFile("tests/fixtures/metadata-gps.jpg");
    const source = new JSZip(); source.file("top.jpg", image); source.file("folder/nested.jpg", image);
    const file = new File([await source.generateAsync({ type: "uint8array" })], "photos.zip");
    const run = (recursive) => processZip(file, { recursive, sanitize: async (bytes, format) => sanitizeImage(bytes, format) });
    const topOnly = await run(false);
    expect(topOnly.summary.processed).toBe(1);
    expect(topOnly.entries.find((entry) => entry.path === "folder/nested.jpg").status).toBe("preserved");
    const recursive = await run(true);
    expect(recursive.summary.processed).toBe(2);
    expect(recursive.entries.filter((entry) => entry.metadata).map((entry) => entry.status)).toEqual(["sanitized", "sanitized"]);
    expect(recursive.entries[0].metadata.discovered).toContain("gps.latitude");
    expect(recursive.entries[0].metadata.removed).toContain("gps.latitude");
    expect(recursive.entries[0].metadata.remaining).toEqual([]);
    const output = await JSZip.loadAsync(recursive.blob);
    expect(await output.file("folder/nested.jpg").async("uint8array")).not.toEqual(new Uint8Array(image));
  });

  it("continues after an image fails and preserves that entry unchanged", async () => {
    const broken = await readFile("tests/fixtures/tiny.png");
    const good = await readFile("tests/fixtures/metadata-gps.jpg");
    const source = new JSZip(); source.file("broken.png", broken); source.file("good.jpg", good);
    const file = new File([await source.generateAsync({ type: "uint8array" })], "mixed.zip");
    const result = await processZip(file, { sanitize: async (bytes, format) => sanitizeImage(bytes, format) });
    expect(result.summary).toMatchObject({ processed: 1, failed: 1 });
    expect(result.entries.find((entry) => entry.path === "broken.png").status).toBe("failed");
    expect(result.entries.find((entry) => entry.path === "good.jpg").status).toBe("sanitized");
    const output = await JSZip.loadAsync(result.blob);
    expect(await output.file("broken.png").async("uint8array")).toEqual(new Uint8Array(broken));
    expect(await output.file("good.jpg").async("uint8array")).not.toEqual(new Uint8Array(good));
  });

  it("reports TIFF and SVG entries as unsupported while preserving their bytes", async () => {
    const tiff = new Uint8Array([0x49,0x49,0x2a,0,0,0,0,0]);
    const svg = new TextEncoder().encode("<?xml version=\"1.0\"?><!DOCTYPE svg [<!ENTITY test \"x\">]><svg xmlns=\"http://www.w3.org/2000/svg\"></svg>");
    const source = new JSZip(); source.file("scan.tif", tiff); source.file("art.svg", svg);
    const file = new File([await source.generateAsync({ type: "uint8array" })], "formats.zip");
    const result = await processZip(file);
    expect(result.summary.unsupported).toBe(2);
    expect(result.entries.map((entry) => entry.format).sort()).toEqual(["svg", "tiff"]);
    const output = await JSZip.loadAsync(result.blob);
    expect(await output.file("scan.tif").async("uint8array")).toEqual(tiff);
    expect(await output.file("art.svg").async("uint8array")).toEqual(svg);
  });

  it("reports archive entry and generation progress", async () => {
    const source = new JSZip(); source.file("a.txt", "a"); source.file("b.txt", "b");
    const file = new File([await source.generateAsync({ type: "uint8array" })], "progress.zip");
    const progress = [];
    await processZip(file, { onProgress: (event) => progress.push(event) });
    expect(progress.filter(({ phase }) => phase === "entry")).toHaveLength(2);
    expect(progress.some(({ phase, percent }) => phase === "generating" && Number.isFinite(percent))).toBe(true);
    expect(progress.at(-1).phase).toBe("complete");
    expect(progress[1]).toMatchObject({ completed: 1, total: 2, path: "b.txt" });
  });

  it("does not return an archive when cancelled during JSZip generation", async () => {
    const source = new JSZip(); source.file("large.txt", "archive generation cancellation".repeat(1000));
    const file = new File([await source.generateAsync({ type: "uint8array" })], "cancel-generation.zip");
    const controller = new AbortController();
    await expect(processZip(file, {
      signal: controller.signal,
      onProgress: ({ phase, percent }) => { if (phase === "generating" && Number.isFinite(percent)) controller.abort(); },
    })).rejects.toMatchObject({ name: "AbortError" });
  });

  it("stops archive work when its signal is aborted between entries", async () => {
    const source = new JSZip(); source.file("a.txt", "a"); source.file("b.txt", "b");
    const file = new File([await source.generateAsync({ type: "uint8array" })], "cancel.zip");
    const controller = new AbortController();
    await expect(processZip(file, { signal: controller.signal, onProgress: ({ completed }) => { if (completed === 0) controller.abort(); } })).rejects.toMatchObject({ name: "AbortError" });
  });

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
