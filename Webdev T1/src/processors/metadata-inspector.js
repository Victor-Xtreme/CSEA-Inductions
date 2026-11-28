import exifr from "exifr";
import { detectImageFormat } from "../utils/file-detector.js";

function clean(value) {
  if (value instanceof Date) return value.toISOString();
  if (value instanceof ArrayBuffer) return `[${value.byteLength} bytes]`;
  if (ArrayBuffer.isView(value)) return `[${value.byteLength} bytes]`;
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, clean(entry)]));
  }
  if (typeof value === "bigint") return value.toString();
  return value;
}

/** Read metadata from the original File. This function never writes to it. */
export async function inspectMetadata(file) {
  const warnings = [];
  // Read the original bytes once. Passing the buffer works consistently with
  // browser Blob/File inputs and Node's test File implementation.
  const input = await file.arrayBuffer();
  const format = detectImageFormat(input);
  const parse = async (options, label) => {
    try {
      const result = await exifr.parse(input, options);
      if (result?.errors?.length) warnings.push(...result.errors.map((error) => `${label} metadata warning: ${error.message || String(error)}`));
      return result;
    }
    catch (error) { warnings.push(`${label} metadata could not be read: ${error.message || "parse error"}`); return null; }
  };
  const [exif, gps, iptc, xmp] = await Promise.all([
    parse({ tiff: true, exif: true, gps: false, iptc: false, xmp: false, icc: false, ihdr: false, thumbnail: false }, "EXIF"),
    exifr.gps(input).catch(() => null),
    parse({ tiff: false, exif: false, gps: false, iptc: true, xmp: false, icc: false, ihdr: false }, "IPTC"),
    parse({ tiff: false, exif: false, gps: false, iptc: false, xmp: true, icc: false, ihdr: false }, "XMP"),
  ]);

  const groups = {};
  const structuralPngFields = new Set(["ImageWidth", "ImageHeight", "BitDepth", "ColorType", "Compression", "Filter", "Interlace"]);
  for (const [key, label, value] of [["exif", "EXIF", exif], ["gps", "GPS", gps], ["iptc", "IPTC", iptc], ["xmp", "XMP", xmp]]) {
    const fields = clean(value ?? {});
    delete fields.errors;
    if (format === "png") for (const field of structuralPngFields) delete fields[field];
    if (Object.keys(fields).length) groups[key] = { label, fields };
  }
  return { status: warnings.length ? "unverified" : Object.keys(groups).length ? "found" : "none-found", groups, warnings };
}
