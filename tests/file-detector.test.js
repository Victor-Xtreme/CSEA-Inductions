
import { describe, it, expect } from "vitest";
import { detectImageFormat, detectUnsupportedImageFormat } from "../src/utils/file-detector.js";

describe("detectImageFormat", () => {
  it("detects JPEG", () => {
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xdb]);
    expect(detectImageFormat(bytes)).toBe("jpeg");
  });

  it("detects PNG", () => {
    const bytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47,
      0x0d, 0x0a, 0x1a, 0x0a,
    ]);

    expect(detectImageFormat(bytes)).toBe("png");
  });

  it("detects GIF", () => {
    const bytes = new TextEncoder().encode("GIF89a");
    expect(detectImageFormat(bytes)).toBe("gif");
  });

  it("detects WebP", () => {
    const bytes = new Uint8Array(12);
    bytes.set(new TextEncoder().encode("RIFF"), 0);
    bytes.set(new TextEncoder().encode("WEBP"), 8);

    expect(detectImageFormat(bytes)).toBe("webp");
  });

  it("detects HEIC", () => {
    const bytes = new Uint8Array(12);
    bytes.set(new TextEncoder().encode("ftyp"), 4);
    bytes.set(new TextEncoder().encode("heic"), 8);
    expect(detectImageFormat(bytes)).toBe("heic");
  });

  it("rejects unknown data", () => {
    const bytes = new TextEncoder().encode("not an image");
    expect(detectImageFormat(bytes)).toBeNull();
  });

  it("recognizes SVG behind XML declarations and UTF-16 encoding", () => {
    const xml = "<?xml version=\"1.0\"?><!DOCTYPE svg><svg xmlns=\"http://www.w3.org/2000/svg\"/>";
    const bytes = new Uint8Array(2 + xml.length * 2); bytes.set([0xff, 0xfe]);
    for (let index = 0; index < xml.length; index++) bytes[2 + index * 2] = xml.charCodeAt(index);
    expect(detectUnsupportedImageFormat(bytes)).toBe("svg");
  });
});
