import { describe, it, expect } from "vitest";
import { sanitizeImage } from "../src/processors/image-sanitizer.js";
import { readFile } from "node:fs/promises";
import { inspectMetadata } from "../src/processors/metadata-inspector.js";

describe("sanitizeImage", () => {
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
