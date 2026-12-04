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
});
