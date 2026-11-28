import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { processZip } from "../src/processors/zip-processor.js";
import { readFile } from "node:fs/promises";
import { Worker as NodeWorker } from "node:worker_threads";
import { sanitizeImage } from "../src/processors/image-sanitizer.js";
import { inspectMetadata } from "../src/processors/metadata-inspector.js";

describe("processZip", () => {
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
});
