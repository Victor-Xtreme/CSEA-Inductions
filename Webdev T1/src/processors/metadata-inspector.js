import exifr from "exifr";

const parsers = [
  ["exif", "EXIF", () => exifr.parse],
];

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
  const [exif, gps, iptc, xmp] = await Promise.all([
    exifr.parse(file, { tiff: true, exif: true, gps: false, iptc: false, xmp: false, icc: false, thumbnail: false }),
    exifr.gps(file).catch(() => null),
    exifr.parse(file, { tiff: false, exif: false, gps: false, iptc: true, xmp: false, icc: false }),
    exifr.parse(file, { tiff: false, exif: false, gps: false, iptc: false, xmp: true, icc: false }),
  ]);

  const groups = {};
  for (const [key, label, value] of [["exif", "EXIF", exif], ["gps", "GPS", gps], ["iptc", "IPTC", iptc], ["xmp", "XMP", xmp]]) {
    if (value && Object.keys(value).length) groups[key] = { label, fields: clean(value) };
  }
  return { status: Object.keys(groups).length ? "found" : "none-found", groups, warnings: [] };
}
