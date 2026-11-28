import { sanitizePng } from "./png-sanitizer.js";
import { detectImageFormat } from "../utils/file-detector.js";

function ascii(bytes, start, end) { return String.fromCharCode(...bytes.subarray(start, end)); }
function u32le(bytes, i) { return (bytes[i] | bytes[i+1] << 8 | bytes[i+2] << 16 | bytes[i+3] << 24) >>> 0; }

function sanitizeJpeg(bytes) {
  if (bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216) throw new Error("Invalid JPEG.");
  const parts = [bytes.subarray(0, 2)]; let i = 2; const removed = []; let sawScan = false, sawFrameHeader = false, inScan = false, ended = false, unknownApp = false, hasIcc = false;
  while (i < bytes.length) {
    let start = i;
    let marker;
    if (inScan) {
      const entropyStart = i;
      let markerStart = -1;
      while (i < bytes.length) {
        if (bytes[i++] !== 0xff) continue;
        markerStart = i - 1;
        while (bytes[i] === 0xff) i++;
        if (i >= bytes.length) throw new Error("Truncated JPEG scan.");
        const code = bytes[i++];
        if (code === 0 || (code >= 0xd0 && code <= 0xd7)) continue;
        marker = code; break;
      }
      if (marker === undefined) throw new Error("JPEG is missing EOI marker.");
      parts.push(bytes.subarray(entropyStart, markerStart));
      start = markerStart;
      inScan = false;
    } else {
      if (bytes[i++] !== 255) throw new Error("Malformed JPEG marker stream.");
      while (bytes[i] === 255) i++;
      marker = bytes[i++];
    }
    if (marker === 217) { parts.push(bytes.subarray(start, i)); ended = true; break; }
    if (marker === 0 || marker === 1 || (marker >= 208 && marker <= 215)) { parts.push(bytes.subarray(start, i)); continue; }
    if (i + 2 > bytes.length) throw new Error("Truncated JPEG segment length.");
    const length = bytes[i] * 256 + bytes[i + 1];
    if (length < 2 || i + length > bytes.length) throw new Error("Invalid JPEG segment length.");
    const end = i + length; const payloadStart = i + 2;
    const payload = ascii(bytes, payloadStart, Math.min(end, payloadStart + 64));
    const isFrameHeader = [0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker);
    if (isFrameHeader) {
      const componentCount = bytes[payloadStart + 5];
      if (length !== 8 + 3 * componentCount || componentCount === 0 || bytes[payloadStart + 3] === 0 && bytes[payloadStart + 4] === 0) throw new Error("Invalid JPEG frame header.");
      sawFrameHeader = true;
    }
    if (marker === 218) {
      const componentCount = bytes[payloadStart];
      if (!sawFrameHeader || componentCount === 0 || length !== 6 + 2 * componentCount) throw new Error("Invalid JPEG scan header.");
    }
    const isExif = marker === 225 && payload.startsWith("Exif\0\0");
    const isXmp = marker === 225 && (
      payload.startsWith("http://ns.adobe.com/xap/1.0/\0") ||
      payload.startsWith("http://ns.adobe.com/xmp/extension/\0")
    );
    const isIptc = marker === 237;
    const isComment = marker === 254;
    if (marker === 226 && payload.startsWith("ICC_PROFILE\0")) hasIcc = true;
    const isKnownApp = (marker === 224 && payload.startsWith("JFIF\0")) || (marker === 226 && payload.startsWith("ICC_PROFILE\0")) || (marker === 238 && payload.startsWith("Adobe"));
    if (isExif || isXmp || isIptc || isComment) removed.push(isExif ? "EXIF" : isXmp ? "XMP" : isIptc ? "IPTC/APP13" : "COM");
    else {
      parts.push(bytes.subarray(start, end));
      if (marker >= 224 && marker <= 239 && !isKnownApp) unknownApp = true;
    }
    i = end;
    if (marker === 218) { sawScan = true; inScan = true; }
  }
  if (!sawFrameHeader || !sawScan || !ended || bytes[bytes.length - 2] !== 255 || bytes[bytes.length - 1] !== 217) throw new Error("JPEG is missing a valid frame, image scan, or EOI marker.");
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return { bytes: out, removed, preserved: ["compressed image scans", ...(hasIcc ? ["ICC color profile"] : [])], warnings: unknownApp ? ["Unknown JPEG APP segments are retained and may contain unsupported metadata."] : [] };
}

function sanitizeWebp(bytes) {
  if (bytes.length < 12 || ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 12) !== "WEBP") throw new Error("Invalid WebP RIFF header.");
  const end = 8 + u32le(bytes, 4); if (end !== bytes.length) throw new Error("WebP RIFF size does not match file length.");
  const chunks = []; let i = 12; const removed = []; let hasExif = false, hasXmp = false, hasIcc = false, unknownChunks = [];
  while (i < end) {
    if (i + 8 > end) throw new Error("Truncated WebP chunk header.");
    const type = ascii(bytes, i, i + 4), size = u32le(bytes, i + 4), next = i + 8 + size + (size & 1);
    if (next > end) throw new Error(`Truncated WebP ${type} chunk.`);
    if (type === "EXIF" || type === "XMP ") { removed.push(type.trim()); if (type === "EXIF") hasExif = true; else hasXmp = true; }
    else {
      if (type === "ICCP") hasIcc = true;
      // VP8X flags need updating when metadata chunks are removed. Copy that
      // chunk before editing so sanitization never mutates the caller's bytes.
      chunks.push(type === "VP8X" ? bytes.slice(i, next) : bytes.subarray(i, next));
      if (!["VP8X", "VP8 ", "VP8L", "ALPH", "ANIM", "ANMF", "ICCP"].includes(type)) unknownChunks.push(type);
    }
    i = next;
  }
  if ((hasExif || hasXmp) && !chunks.some((chunk) => ascii(chunk, 0, 4) === "VP8X")) throw new Error("WebP metadata chunks require a VP8X feature header; refusing unsafe rewrite.");
  if (hasExif || hasXmp) {
    const extended = chunks.find((chunk) => ascii(chunk, 0, 4) === "VP8X");
    if (extended.length < 18) throw new Error("Invalid WebP VP8X feature header.");
    const flags = extended[8];
    if ((hasExif && !(flags & 0x08)) || (hasXmp && !(flags & 0x04))) throw new Error("WebP metadata chunks disagree with VP8X feature flags.");
    // Feature flags live in the first byte of VP8X payload.
    extended[8] &= ~(0x08 | 0x04);
  }
  const bodyLength = 4 + chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(8 + bodyLength); out.set(bytes.subarray(0, 4)); out.set([bodyLength & 255, bodyLength >>> 8 & 255, bodyLength >>> 16 & 255, bodyLength >>> 24 & 255], 4); out.set(bytes.subarray(8, 12), 8);
  let at = 12; for (const chunk of chunks) { out.set(chunk, at); at += chunk.length; }
  const hasAnimation = chunks.some((chunk) => ["ANIM", "ANMF"].includes(ascii(chunk, 0, 4)));
  return { bytes: out, removed, preserved: ["image chunks", ...(hasAnimation ? ["animation chunks"] : []), ...(hasIcc ? ["ICC color profile"] : [])], warnings: unknownChunks.length ? [`Unknown WebP RIFF chunks are retained and may contain unsupported metadata: ${[...new Set(unknownChunks)].join(", ")}.`] : [] };
}

function sanitizeGif(bytes) {
  if (bytes.length < 13 || !["GIF87a", "GIF89a"].includes(ascii(bytes, 0, 6))) throw new Error("Invalid GIF header.");
  let i = 13; const packed = bytes[10];
  if (packed & 128) i += 3 * (1 << ((packed & 7) + 1));
  if (i > bytes.length) throw new Error("Truncated GIF color table.");
  const parts = [bytes.subarray(0, i)]; const removed = []; let trailer = false; const warnings = [];
  const subblocksEnd = (at) => { while (true) { if (at >= bytes.length) throw new Error("Truncated GIF sub-blocks."); const n = bytes[at++]; if (!n) return at; at += n; if (at > bytes.length) throw new Error("Truncated GIF sub-block data."); } };
  while (i < bytes.length) {
    const start = i, b = bytes[i++];
    if (b === 0x3b) { parts.push(bytes.subarray(start, i)); trailer = true; break; }
    if (b === 0x21) {
      if (i >= bytes.length) throw new Error("Truncated GIF extension.");
      const label = bytes[i++], dataStart = i, end = subblocksEnd(i);
      if (label === 0xfe) removed.push("GIF comment extension"); else parts.push(bytes.subarray(start, end));
      if (label === 0xff) {
        const appId = bytes[dataStart] === 11 ? ascii(bytes, dataStart + 1, dataStart + 12) : "";
        if (!["NETSCAPE2.0", "ANIMEXTS1.0"].includes(appId)) warnings.push(`GIF application extension ${appId || "with an unknown identifier"} was retained and may contain metadata.`);
      } else if (label === 0x01) warnings.push("A GIF plain-text extension was retained and may contain text metadata.");
      i = end; continue;
    }
    if (b === 0x2c) {
      if (i + 9 > bytes.length) throw new Error("Truncated GIF image descriptor.");
      const flags = bytes[i + 8]; i += 9;
      if (flags & 128) i += 3 * (1 << ((flags & 7) + 1));
      if (i >= bytes.length) throw new Error("Truncated GIF image data.");
      i++; i = subblocksEnd(i); parts.push(bytes.subarray(start, i)); continue;
    }
    throw new Error("Unexpected GIF block marker.");
  }
  if (!trailer || i !== bytes.length) throw new Error("GIF missing trailer or contains trailing data.");
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return { bytes: out, removed, preserved: ["animation frames", "frame delays", "looping and control extensions"], warnings: [...new Set(warnings)] };
}

export function sanitizeImage(input, format = detectImageFormat(input)) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  let result;
  if (format === "png") result = sanitizePng(bytes);
  else if (format === "jpeg") result = sanitizeJpeg(bytes);
  else if (format === "webp") result = sanitizeWebp(bytes);
  else if (format === "gif") result = sanitizeGif(bytes);
  else throw new Error("Unsupported image format.");
  if (detectImageFormat(result.bytes) !== format) throw new Error("Output format verification failed.");
  const warnings = result.warnings ?? [];
  return { ...result, warnings, verification: warnings.length ? "partial" : "verified", verified: warnings.length === 0 };
}
