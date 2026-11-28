import { describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { sanitizePng } from "../src/processors/png-sanitizer.js";

function crc32(bytes) { let c=0xffffffff; for (const b of bytes) { c^=b; for(let i=0;i<8;i++) c=(c>>>1)^(c&1?0xedb88320:0); } return (c^0xffffffff)>>>0; }
function chunk(type, data) { const body = new Uint8Array([...new TextEncoder().encode(type), ...data]); const out=new Uint8Array(12+data.length); new DataView(out.buffer).setUint32(0,data.length); out.set(body,4); new DataView(out.buffer).setUint32(8+data.length,crc32(body)); return out; }
function pngWithText() {
  const ihdr = chunk("IHDR", new Uint8Array([0,0,0,1,0,0,0,1,8,2,0,0,0]));
  const text = chunk("tEXt", new TextEncoder().encode("Author\0Secret"));
  const exif = chunk("eXIf", new Uint8Array([1,2,3]));
  const iccp = chunk("iCCP", new Uint8Array([1,2,3]));
  const idat = chunk("IDAT", new Uint8Array([120,156,99,0,0,0,2,0,1]));
  const iend = chunk("IEND", new Uint8Array());
  return new Uint8Array([137,80,78,71,13,10,26,10, ...ihdr, ...text, ...exif, ...iccp, ...idat, ...iend]);
}

describe("sanitizePng", () => {
  it("rejects PNG data with invalid chunk CRCs", async () => {
    const input = new Uint8Array(await readFile("tests/fixtures/tiny.png"));
    expect(() => sanitizePng(input)).toThrow(/Invalid CRC/);
  });

  it("rejects truncated or corrupt chunks", () => {
    expect(() => sanitizePng(new Uint8Array([137,80,78,71,13,10,26,10,0]))).toThrow(/Truncated/);
  });

  it("rejects structurally incomplete PNGs even when chunk CRCs are valid", () => {
    const validHeader = new Uint8Array([0,0,0,1,0,0,0,1,8,2,0,0,0]);
    const ihdr = chunk("IHDR", validHeader);
    const iend = chunk("IEND", new Uint8Array());
    const missingData = new Uint8Array([137,80,78,71,13,10,26,10, ...ihdr, ...iend]);
    expect(() => sanitizePng(missingData)).toThrow(/image data/);
    const invalidHeader = new Uint8Array([137,80,78,71,13,10,26,10, ...chunk("IHDR", new Uint8Array(12)), ...iend]);
    expect(() => sanitizePng(invalidHeader)).toThrow(/13-byte IHDR/);
    const invalidParameters = new Uint8Array([137,80,78,71,13,10,26,10, ...chunk("IHDR", new Uint8Array(13)), ...chunk("IDAT", new Uint8Array([0])), ...iend]);
    expect(() => sanitizePng(invalidParameters)).toThrow(/IHDR dimensions or encoding/);
  });

  it("removes textual metadata while preserving image and color chunks", () => {
    const input = pngWithText(); const result = sanitizePng(input);
    expect(result.removed).toEqual(["tEXt", "eXIf"]);
    expect(result.preserved).toEqual(["image data", "iCCP"]);
    expect(new TextDecoder().decode(result.bytes)).not.toContain("Secret");
    expect(new TextDecoder().decode(result.bytes)).not.toContain("eXIf");
    expect(result.verified).toBe(true);
  });

  it("marks retained unknown ancillary and critical chunks as partially verified", () => {
    const input = pngWithText();
    const unknown = chunk("vpAg", new TextEncoder().encode("private payload"));
    const body = input.subarray(8, input.length - 12);
    const end = chunk("IEND", new Uint8Array());
    const bytes = new Uint8Array(8 + body.length + unknown.length + end.length);
    bytes.set(input.subarray(0, 8)); bytes.set(body, 8); bytes.set(unknown, 8 + body.length); bytes.set(end, 8 + body.length + unknown.length);
    const result = sanitizePng(bytes);
    expect(result.warnings[0]).toMatch(/vpAg/);

    const unknownCritical = chunk("ABCD", new TextEncoder().encode("unverified chunk"));
    const criticalBytes = new Uint8Array(8 + body.length + unknownCritical.length + end.length);
    criticalBytes.set(input.subarray(0, 8)); criticalBytes.set(body, 8); criticalBytes.set(unknownCritical, 8 + body.length); criticalBytes.set(end, 8 + body.length + unknownCritical.length);
    expect(sanitizePng(criticalBytes).warnings[0]).toMatch(/ABCD/);
  });
});
