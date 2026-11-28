function ascii(bytes, start, end) { return String.fromCharCode(...bytes.subarray(start, end)); }
function u32le(bytes, i) { return (bytes[i] | bytes[i+1] << 8 | bytes[i+2] << 16 | bytes[i+3] << 24) >>> 0; }

export function sanitizeWebp(bytes) {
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

