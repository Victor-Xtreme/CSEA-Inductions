
const SIGNATURES = {
  jpeg(bytes) {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  },

  png(bytes) {
    const signature = [
      0x89, 0x50, 0x4e, 0x47,
      0x0d, 0x0a, 0x1a, 0x0a,
    ];

    return signature.every((value, index) => bytes[index] === value);
  },

  gif(bytes) {
    const header = String.fromCharCode(...bytes.slice(0, 6));
    return header === "GIF87a" || header === "GIF89a";
  },

  webp(bytes) {
    return (
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
    );
  },

  heic(bytes) {
    if (bytes.length < 12 || String.fromCharCode(...bytes.subarray(4, 8)) !== "ftyp") return false;
    const brands = String.fromCharCode(...bytes.subarray(8, Math.min(bytes.length, 32)));
    return /heic|heix|hevc|hevx|mif1|msf1/.test(brands);
  },
};

function toBytes(input) {
  if (input instanceof Uint8Array) {
    return input;
  }

  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }

  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(
      input.buffer,
      input.byteOffset,
      input.byteLength
    );
  }

  throw new TypeError(
    "Expected a File, Blob, ArrayBuffer, or typed array."
  );
}

export function detectImageFormat(input) {
  const bytes = toBytes(input);

  if (SIGNATURES.jpeg(bytes)) return "jpeg";
  if (SIGNATURES.png(bytes)) return "png";
  if (SIGNATURES.gif(bytes)) return "gif";
  if (SIGNATURES.webp(bytes)) return "webp";
  if (SIGNATURES.heic(bytes)) return "heic";

  return null;
}

/** Detect recognized but currently unsupported image/container formats. */
export function detectUnsupportedImageFormat(input) {
  const bytes = toBytes(input);
  const header = bytes.subarray(0, Math.min(bytes.length, 512));
  let text;
  if (header[0] === 0xff && header[1] === 0xfe) text = new TextDecoder("utf-16le").decode(header.subarray(2));
  else if (header[0] === 0xfe && header[1] === 0xff) text = new TextDecoder("utf-16be").decode(header.subarray(2));
  else text = new TextDecoder("utf-8").decode(header);
  text = text.replace(/^\uFEFF/, "").trimStart();
  if ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0) ||
      (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0 && bytes[3] === 0x2a)) return "tiff";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.subarray(4, 8)) === "ftyp") {
    const brands = String.fromCharCode(...bytes.subarray(8, Math.min(bytes.length, 32)));
    if (/avif|avis/.test(brands)) return "avif";
  }
  // SVG can be preceded by an XML declaration, comments, or a DOCTYPE. Search
  // the short decoded header for the root tag so such files aren't presented
  // as ordinary non-image documents and silently overlooked.
  if (/<svg(?:\s|>)/i.test(text)) return "svg";
  return null;
}

export async function detectFileFormat(file) {
  if (!(file instanceof Blob)) {
    throw new TypeError("Expected a File or Blob.");
  }

  const buffer = await file.slice(0, 16).arrayBuffer();

  return detectImageFormat(buffer);
}
