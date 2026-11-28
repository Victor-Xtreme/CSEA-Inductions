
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

  return null;
}

export async function detectFileFormat(file) {
  if (!(file instanceof Blob)) {
    throw new TypeError("Expected a File or Blob.");
  }

  const buffer = await file.slice(0, 16).arrayBuffer();

  return detectImageFormat(buffer);
}
