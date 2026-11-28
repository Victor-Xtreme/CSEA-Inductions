import { describe, it, expect } from "vitest";
import { sanitizeImage } from "../src/processors/image-sanitizer.js";
import { readFile } from "node:fs/promises";
import { inspectMetadata } from "../src/processors/metadata-inspector.js";

describe("sanitizeImage", () => {
  it("rejects malformed JPEG, WebP, and GIF inputs", () => {
    expect(() => sanitizeImage(new Uint8Array([255,216,255,217]), "jpeg")).toThrow();
    const segment = (marker, data) => new Uint8Array([255, marker, 0, data.length + 2, ...data]);
    const scanWithoutFrame = new Uint8Array([255,216, ...segment(218,[1,1,0,0,63,0]), 0x11,255,217]);
    expect(() => sanitizeImage(scanWithoutFrame, "jpeg")).toThrow(/scan header/);
    expect(() => sanitizeImage(new Uint8Array([82,73,70,70,0,0,0,0,87,69,66,80]), "webp")).toThrow();
    expect(() => sanitizeImage(new Uint8Array([71,73,70,56,57,97]), "gif")).toThrow();
  });
  it("rejects unsupported formats", () => {
    expect(() => sanitizeImage(new Uint8Array(), "tiff")).toThrow(/Unsupported/);
  });
  it("removes WebP metadata chunks and clears VP8X metadata flags", () => {
    const chunk = (name, payload) => { const result = new Uint8Array(8 + payload.length + (payload.length & 1)); result.set(new TextEncoder().encode(name)); new DataView(result.buffer).setUint32(4, payload.length, true); result.set(payload, 8); return result; };
    const vp8x = chunk("VP8X", new Uint8Array([0x0c,0,0,0,0,0,0,0,0,0]));
    const image = chunk("VP8 ", new Uint8Array([1,2,3,4]));
    const exif = chunk("EXIF", new Uint8Array([69,120,105,102]));
    const xmp = chunk("XMP ", new Uint8Array([120,109,112]));
    const bodyLength = 4 + vp8x.length + image.length + exif.length + xmp.length;
    const bytes = new Uint8Array(8 + bodyLength); bytes.set(new TextEncoder().encode("RIFF")); new DataView(bytes.buffer).setUint32(4, bodyLength, true); bytes.set(new TextEncoder().encode("WEBP"), 8);
    let offset=12; for (const value of [vp8x,image,exif,xmp]) { bytes.set(value,offset); offset+=value.length; }
    const originalBytes = bytes.slice();
    const result = sanitizeImage(bytes, "webp");
    expect(result.removed).toEqual(["EXIF","XMP"]);
    expect(bytes).toEqual(originalBytes);
    expect(result.bytes[20] & 0x0c).toBe(0);
    expect(result.bytes.length).toBe(8 + 4 + vp8x.length + image.length);
  });
  it("removes a real animated GIF comment while preserving both frames and timing blocks", async () => {
    const input = new Uint8Array(await readFile("tests/fixtures/animated-comment.gif"));
    const result = sanitizeImage(input, "gif");
    const count = (bytes, value) => Array.from(bytes).filter((byte) => byte === value).length;
    expect(result.removed).toEqual(["GIF comment extension"]);
    expect(result.verification).toBe("verified");
    expect(result.warnings).toEqual([]);
    expect(count(input, 0x2c)).toBe(2);
    expect(count(result.bytes, 0x2c)).toBe(2);
    expect(count(input, 0x21)).toBe(count(result.bytes, 0x21) + 1);
    const controls = (bytes) => Array.from(bytes).flatMap((byte, index) => bytes[index] === 0x21 && bytes[index + 1] === 0xf9 ? [Array.from(bytes.subarray(index, index + 8))] : []);
    expect(controls(result.bytes)).toEqual(controls(input));
    expect(result.bytes.at(-1)).toBe(0x3b);
  });
  it("sanitizes a real metadata-bearing WebP fixture and retains its VP8 image chunk", async () => {
    const input = new Uint8Array(await readFile("tests/fixtures/metadata.webp"));
    const result = sanitizeImage(input, "webp");
    const view = new DataView(result.bytes.buffer, result.bytes.byteOffset, result.bytes.byteLength);
    expect(result.removed).toEqual(["EXIF", "XMP"]);
    expect(result.verification).toBe("verified");
    expect(result.warnings).toEqual([]);
    expect(result.preserved).not.toContain("ICC color profile");
    expect(view.getUint32(4, true) + 8).toBe(result.bytes.length);
    expect(new TextDecoder().decode(result.bytes)).toContain("VP8 ");
    expect(new TextDecoder().decode(result.bytes)).not.toContain("EXIF");
    expect(new TextDecoder().decode(result.bytes)).not.toContain("XMP ");
    expect(result.bytes[20] & 0x0c).toBe(0);
  });
});
