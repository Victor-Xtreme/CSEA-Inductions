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

  it("removes APP1 after a JPEG scan while preserving scan bytes and later markers", () => {
    const segment = (marker, data) => new Uint8Array([255, marker, 0, data.length + 2, ...data]);
    const frame = segment(0xc0,[8,0,1,0,1,1,1,17,0]);
    const scan = segment(0xda,[1,1,0,0,63,0]);
    const bytes = new Uint8Array([255,216, ...segment(0xdb,[1]), ...frame, ...scan, 0x11,0x22, 255,0xc4,0,3,9, ...segment(0xe1,[69,120,105,102,0,0]), ...scan, 0x33, 255,217]);
    const result = sanitizeImage(bytes, "jpeg");
    expect(result.removed).toEqual(["EXIF"]);
    expect(Array.from(result.bytes)).toContain(0xc4);
    expect(result.bytes.filter((byte, index) => byte === 255 && result.bytes[index + 1] === 0xda)).toHaveLength(2);
    expect(result.bytes.at(-2)).toBe(255);
    expect(result.bytes.at(-1)).toBe(217);
  });

  it("retains and reports a JPEG ICC profile only when an ICC segment exists", () => {
    const segment = (marker, data) => new Uint8Array([255, marker, 0, data.length + 2, ...data]);
    const iccPayload = [...new TextEncoder().encode("ICC_PROFILE\0"), 1, 1, 0x49, 0x43, 0x43];
    const frame = segment(0xc0,[8,0,1,0,1,1,1,17,0]);
    const scan = segment(218,[1,1,0,0,63,0]);
    const input = new Uint8Array([255,216, ...frame, ...segment(226, iccPayload), ...scan, 0x55, 255,217]);
    const before = input.slice();
    const result = sanitizeImage(input, "jpeg");
    expect(result.preserved).toEqual(["compressed image scans", "ICC color profile"]);
    expect(input).toEqual(before);
    expect(new TextDecoder().decode(result.bytes)).toContain("ICC_PROFILE");
  });

  it("removes Adobe extended XMP APP1 segments", () => {
    const segment = (marker, data) => {
      const length = data.length + 2;
      return new Uint8Array([255, marker, length >> 8, length & 255, ...data]);
    };
    const frame = segment(0xc0,[8,0,1,0,1,1,1,17,0]);
    const scan = segment(0xda,[1,1,0,0,63,0]);
    const extension = new TextEncoder().encode("http://ns.adobe.com/xmp/extension/\0");
    const payload = new Uint8Array(extension.length + 40);
    payload.set(extension); payload.set(new TextEncoder().encode("0123456789abcdef0123456789abcdef"), extension.length);
    const input = new Uint8Array([255,216, ...frame, ...segment(0xe1,payload), ...scan, 0x55,255,217]);
    const result = sanitizeImage(input, "jpeg");
    expect(result.removed).toEqual(["XMP"]);
    expect(result.warnings).toEqual([]);
    expect(new TextDecoder().decode(result.bytes)).not.toContain("xmp/extension");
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

  it("removes real EXIF and GPS fields from a JPEG and confirms them absent in the output", async () => {
    const input = new Uint8Array(await readFile("tests/fixtures/metadata-gps.jpg"));
    const original = await inspectMetadata(new Blob([input], { type: "image/jpeg" }));
    const result = sanitizeImage(input, "jpeg");
    const output = await inspectMetadata(new Blob([result.bytes], { type: "image/jpeg" }));
    expect(original.groups.exif.fields.ImageDescription).toBe("CleanFrame test description");
    expect(original.groups.gps.fields.latitude).toBeCloseTo(37.7803, 3);
    expect(output.status).toBe("none-found");
    expect(output.groups).toEqual({});
    expect(result.removed).toContain("EXIF");
    expect(result.preserved).toEqual(["compressed image scans"]);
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

  it("removes IPTC and XMP APP segments from a JPEG fixture", async () => {
    const input = new Uint8Array(await readFile("tests/fixtures/iptc-xmp.jpg"));
    const original = await inspectMetadata(new Blob([input], { type: "image/jpeg" }));
    const result = sanitizeImage(input, "jpeg");
    const output = await inspectMetadata(new Blob([result.bytes], { type: "image/jpeg" }));
    expect(original.groups.iptc.fields.ObjectName).toBe("Test");
    expect(original.groups.xmp.fields.title).toBe("Test title");
    expect(result.removed).toContain("IPTC/APP13");
    expect(result.removed).toContain("XMP");
    expect(output.status).toBe("none-found");
  });
});
