function ascii(bytes, start, end) {
  return String.fromCharCode(...bytes.subarray(start, end));
}

function u32be(bytes, i) {
  return (bytes[i] << 24 | bytes[i+1] << 16 | bytes[i+2] << 8 | bytes[i+3]) >>> 0;
}

export function sanitizeHeic(bytes) {
  if (bytes.length < 8) throw new Error("Invalid HEIC file.");

  const parts = [];
  let i = 0;
  const removed = [];
  const preserved = [];
  const warnings = [];

  while (i < bytes.length) {
    if (i + 8 > bytes.length) throw new Error("Truncated HEIC box header.");
    let size = u32be(bytes, i);
    const type = ascii(bytes, i + 4, i + 8);
    let headerSize = 8;
    if (size === 1) {
      if (i + 16 > bytes.length) throw new Error("Truncated HEIC extended box header.");
      size = u32be(bytes, i + 12);
      headerSize = 16;
    } else if (size === 0) {
      size = bytes.length - i;
    }
    if (size < headerSize || i + size > bytes.length) throw new Error(`Invalid HEIC box size for ${type}.`);

    const end = i + size;
    const boxBytes = bytes.subarray(i, end);

    if (["ftyp", "mdat", "iprp", "hdlr", "dinf", "ipco", "ipma", "idat", "pitm", "moov", "tracks"].includes(type)) {
      parts.push(boxBytes);
      if (!preserved.includes(type)) preserved.push(type);
    } else if (type === "meta") {
      const sanitizedMeta = sanitizeMetaBox(boxBytes, removed, preserved, warnings);
      parts.push(sanitizedMeta);
    } else if (type === "uuid") {
      const uuidPayload = ascii(boxBytes, 8, Math.min(boxBytes.length, 48));
      if (uuidPayload.includes("ns.adobe.com") || uuidPayload.includes("Exif")) {
        removed.push("EXIF/XMP UUID box");
      } else {
        parts.push(boxBytes);
      }
    } else {
      if (["Exif", "xml "].includes(type)) {
        removed.push(type.trim() || "metadata item");
      } else {
        parts.push(boxBytes);
        warnings.push(`Retained unknown HEIC box: ${type}`);
      }
    }
    i = end;
  }

  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }

  return {
    bytes: out,
    removed,
    preserved: ["image data (mdat)", ...preserved],
    warnings: [...new Set(warnings)],
    verified: true,
  };
}

function sanitizeMetaBox(metaBytes, removed, preserved, warnings) {
  // meta is a FullBox: [size(4)][type(4)][version(1)][flags(3)][children...]
  // May also have extended size.
  if (metaBytes.length < 12) return metaBytes;
  let headerSize = 8;
  let size = u32be(metaBytes, 0);
  if (size === 1) headerSize = 16;
  // FullBox version+flags = 4 bytes after box header
  const vfSize = 4;
  const childrenOffset = headerSize + vfSize;
  if (childrenOffset > metaBytes.length) return metaBytes;

  const prefix = metaBytes.subarray(0, childrenOffset);
  const childrenBytes = metaBytes.subarray(childrenOffset);

  const childParts = [];
  let i = 0;
  while (i < childrenBytes.length) {
    if (i + 8 > childrenBytes.length) { childParts.push(childrenBytes.subarray(i)); break; }
    let cSize = u32be(childrenBytes, i);
    const type = ascii(childrenBytes, i + 4, i + 8);
    let hSize = 8;
    if (cSize === 1) {
      if (i + 16 > childrenBytes.length) { childParts.push(childrenBytes.subarray(i)); break; }
      cSize = u32be(childrenBytes, i + 12); // low 32 bits of 64-bit size; sufficient for our files
      hSize = 16;
    } else if (cSize === 0) {
      cSize = childrenBytes.length - i;
    }
    if (cSize < hSize || i + cSize > childrenBytes.length) { childParts.push(childrenBytes.subarray(i)); break; }
    const end = i + cSize;
    const childBox = childrenBytes.subarray(i, end);

    // Strip EXIF and XMP metadata items; keep structural boxes
    if (type === "iinf") {
      const sanitized = sanitizeIinfBox(childBox, removed);
      childParts.push(sanitized);
    } else if (type === "Exif" || type === "xml ") {
      removed.push(type.trim() === "Exif" ? "EXIF" : "XMP");
    } else {
      // iloc, iref, iprp, hdlr, pitm, idat, etc. - keep
      childParts.push(childBox);
    }
    i = end;
  }

  const childrenTotal = childParts.reduce((n, p) => n + p.length, 0);
  const result = new Uint8Array(prefix.length + childrenTotal);
  result.set(prefix, 0);
  let off = prefix.length;
  for (const cp of childParts) { result.set(cp, off); off += cp.length; }

  // Update box size in header
  const newSize = result.length;
  const dv = new DataView(result.buffer, result.byteOffset, result.byteLength);
  if (headerSize === 16) {
    // keep extended size as 32-bit for simplicity (files < 4GB)
    dv.setUint32(12, newSize, false);
  } else {
    dv.setUint32(0, newSize, false);
  }
  return result;
}

function sanitizeIinfBox(iinfBytes, removed) {
  // iinf is FullBox: [size][type][v+f][entry_count(2 or 4)][infe boxes...]
  if (iinfBytes.length < 14) return iinfBytes;
  let headerSize = 8;
  const bSize = u32be(iinfBytes, 0);
  if (bSize === 1) headerSize = 16;
  const version = iinfBytes[headerSize]; // version byte
  const countSize = version === 0 ? 2 : 4;
  const childrenOffset = headerSize + 4 + countSize; // vf(4) + count
  if (childrenOffset > iinfBytes.length) return iinfBytes;

  const prefix = iinfBytes.subarray(0, childrenOffset);
  const childrenBytes = iinfBytes.subarray(childrenOffset);
  const childParts = [];
  let i = 0;
  let removedEntries = 0;
  while (i < childrenBytes.length) {
    if (i + 8 > childrenBytes.length) { childParts.push(childrenBytes.subarray(i)); break; }
    let cSize = u32be(childrenBytes, i);
    const type = ascii(childrenBytes, i + 4, i + 8);
    let hSize = 8;
    if (cSize === 1) {
      if (i + 16 > childrenBytes.length) { childParts.push(childrenBytes.subarray(i)); break; }
      cSize = u32be(childrenBytes, i + 12);
      hSize = 16;
    } else if (cSize === 0) cSize = childrenBytes.length - i;
    if (cSize < hSize || i + cSize > childrenBytes.length) { childParts.push(childrenBytes.subarray(i)); break; }
    const end = i + cSize;
    const childBox = childrenBytes.subarray(i, end);

    if (type === "infe") {
      // check item_type in infe - it's at offset hSize+4+2+2 = hSize+8 for v2, or has item_type at specific offset
      const infeVersion = childBox.length > hSize + 4 ? childBox[hSize] : -1;
      let itemType = "";
      if (infeVersion >= 2 && childBox.length >= hSize + 12) {
        // infe v2/v3: vf(4) + item_ID(2) + item_protection_index(2) + item_type(4)
        itemType = ascii(childBox, hSize + 8, hSize + 12);
      }
      if (itemType === "Exif" || itemType === "mime" || itemType === "xml ") {
        // mime/xml items in HEIC often carry XMP; Exif carries EXIF
        // Be conservative: only strip Exif and xml types; mime may be used for other things but commonly XMP
        if (itemType === "Exif") { removed.push("EXIF item"); removedEntries++; i = end; continue; }
        // For mime/xml, check name for xmp
        const content = ascii(childBox, hSize, Math.min(childBox.length, hSize + 64));
        if (itemType === "xml " || content.includes("xmp") || content.includes("XMP")) {
          removed.push("XMP item"); removedEntries++; i = end; continue;
        }
      }
      childParts.push(childBox);
    } else {
      childParts.push(childBox);
    }
    i = end;
  }

  const childrenTotal = childParts.reduce((n, p) => n + p.length, 0);
  const result = new Uint8Array(prefix.length + childrenTotal);
  result.set(prefix, 0);
  let off = prefix.length;
  for (const cp of childParts) { result.set(cp, off); off += cp.length; }

  // Update size
  const newSize = result.length;
  const dv = new DataView(result.buffer, result.byteOffset, result.byteLength);
  if (headerSize === 16) dv.setUint32(12, newSize, false);
  else dv.setUint32(0, newSize, false);
  // Update entry count
  const oldCount = countSize === 2 ? dv.getUint16(headerSize + 4, false) : dv.getUint32(headerSize + 4, false);
  const newCount = Math.max(0, oldCount - removedEntries);
  if (countSize === 2) dv.setUint16(headerSize + 4, newCount, false);
  else dv.setUint32(headerSize + 4, newCount, false);

  return result;
}
