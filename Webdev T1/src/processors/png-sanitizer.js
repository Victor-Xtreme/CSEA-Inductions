const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const STRIP = new Set(["eXIf", "tEXt", "zTXt", "iTXt"]);

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function readChunks(bytes) {
  if (bytes.length < 8 || !SIGNATURE.every((v, i) => bytes[i] === v)) throw new Error("Invalid PNG signature.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks = [];
  let offset = 8;
  let ended = false;
  let sawImageData = false;
  let imageDataEnded = false;
  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) throw new Error("Truncated PNG chunk header.");
    const length = view.getUint32(offset);
    const end = offset + 12 + length;
    if (end > bytes.length) throw new Error("Truncated PNG chunk data.");
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (!/^[A-Za-z]{4}$/.test(type)) throw new Error("Invalid PNG chunk type.");
    if (chunks.length === 0 && (type !== "IHDR" || length !== 13)) throw new Error("PNG must start with a 13-byte IHDR chunk.");
    if (chunks.length > 0 && type === "IHDR") throw new Error("PNG contains more than one IHDR chunk.");
    if (type === "IDAT") {
      if (imageDataEnded) throw new Error("PNG IDAT chunks must be consecutive.");
      sawImageData = true;
    } else if (sawImageData && type !== "IEND") imageDataEnded = true;
    if (type === "IEND" && length !== 0) throw new Error("PNG IEND chunk must be empty.");
    const expected = view.getUint32(offset + 8 + length);
    const actual = crc32(bytes.subarray(offset + 4, offset + 8 + length));
    if (expected !== actual) throw new Error(`Invalid CRC in PNG ${type} chunk.`);
    if (type === "IHDR") {
      const width = view.getUint32(offset + 8);
      const height = view.getUint32(offset + 12);
      const bitDepth = bytes[offset + 16];
      const colorType = bytes[offset + 17];
      const compression = bytes[offset + 18];
      const filter = bytes[offset + 19];
      const interlace = bytes[offset + 20];
      const validDepths = { 0: [1,2,4,8,16], 2: [8,16], 3: [1,2,4,8], 4: [8,16], 6: [8,16] };
      if (!width || !height || !validDepths[colorType]?.includes(bitDepth) || compression !== 0 || filter !== 0 || ![0,1].includes(interlace)) {
        throw new Error("Invalid PNG IHDR dimensions or encoding parameters.");
      }
    }
    chunks.push({ type, bytes: bytes.subarray(offset, end) });
    offset = end;
    if (type === "IEND") { ended = true; break; }
  }
  if (!ended || offset !== bytes.length) throw new Error("PNG is missing IEND or contains trailing data.");
  if (!sawImageData) throw new Error("PNG does not contain image data.");
  return chunks;
}

export function sanitizePng(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const chunks = readChunks(bytes);
  const removed = chunks.filter(({ type }) => STRIP.has(type)).map(({ type }) => type);
  const known = new Set(["IHDR", "PLTE", "IDAT", "IEND", "cHRM", "gAMA", "iCCP", "sBIT", "sRGB", "bKGD", "hIST", "tRNS", "pHYs", "sPLT", "acTL", "fcTL", "fdAT"]);
  const unknownChunks = chunks.filter(({ type }) => !known.has(type)).map(({ type }) => type);
  const kept = chunks.filter(({ type }) => !STRIP.has(type));
  const output = new Uint8Array(8 + kept.reduce((sum, chunk) => sum + chunk.bytes.length, 0));
  output.set(SIGNATURE);
  let offset = 8;
  for (const chunk of kept) { output.set(chunk.bytes, offset); offset += chunk.bytes.length; }
  // Reparse output to verify structural integrity and CRCs before returning it.
  readChunks(output);
  const preserved = [];
  if (chunks.some(({ type }) => type === "IDAT")) preserved.push("image data");
  for (const type of ["iCCP", "sRGB", "gAMA", "cHRM", "sBIT", "pHYs"]) {
    if (chunks.some((chunk) => chunk.type === type)) preserved.push(type);
  }
  return {
    bytes: output,
    removed,
    preserved,
    warnings: unknownChunks.length ? [`Unknown PNG chunks were retained: ${unknownChunks.join(", ")}.`] : [],
    verified: true,
  };
}
