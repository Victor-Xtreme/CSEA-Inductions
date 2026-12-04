function ascii(bytes, start, end) { return String.fromCharCode(...bytes.subarray(start, end)); }

export function sanitizeGif(bytes) {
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

