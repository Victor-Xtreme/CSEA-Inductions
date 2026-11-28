function ascii(bytes, start, end) { return String.fromCharCode(...bytes.subarray(start, end)); }

export function sanitizeJpeg(bytes) {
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

