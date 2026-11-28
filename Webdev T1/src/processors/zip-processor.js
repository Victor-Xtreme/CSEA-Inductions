import JSZip from "jszip";
import { LIMITS } from "../config/limits.js";
import { detectImageFormat, detectUnsupportedImageFormat } from "../utils/file-detector.js";
import { sanitizeImageInWorker } from "./image-worker-client.js";
import { inspectMetadata } from "./metadata-inspector.js";
import { diffMetadata } from "./metadata-diff.js";

const MAX_ENTRIES = 1000;
const MAX_UNCOMPRESSED = 250 * 1024 * 1024;
const MAX_ENTRY_RATIO = 500;

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); }
  return (crc ^ 0xffffffff) >>> 0;
}

function safePath(path) {
  if (typeof path !== "string" || path.length === 0 || /[\u0000-\u001f\u007f]/.test(path)) return false;
  const normalized = path.replaceAll("\\", "/");
  return !normalized.startsWith("/") && !/^[a-zA-Z]:/.test(normalized) && normalized.split("/").every(part => part !== ".." && part !== ".");
}

export async function processZip(file, { name = file?.name ?? "archive.zip", recursive = false, sanitize = sanitizeImageInWorker, onProgress = () => {}, signal } = {}) {
  if (!(file instanceof Blob) || file.size > LIMITS.maxFileSizeBytes * 4) throw new Error("ZIP file is missing or exceeds the archive size limit.");
  // Do not ask JSZip to eagerly decompress every entry for CRC checking.
  // Central-directory limits are checked before calling entry.async below.
  const zip = await JSZip.loadAsync(file, { checkCRC32: false, createFolders: false });
  if (signal?.aborted) throw new DOMException("Archive processing cancelled.", "AbortError");
  const allEntries = Object.values(zip.files);
  const files = allEntries.filter(entry => !entry.dir);
  if (allEntries.length > MAX_ENTRIES) throw new Error(`Archive contains more than ${MAX_ENTRIES} entries.`);
  let total = 0;
  for (const entry of files) {
    const size = entry._data?.uncompressedSize;
    const compressedSize = entry._data?.compressedSize;
    if (!Number.isSafeInteger(size) || size < 0) throw new Error(`Archive entry has an invalid uncompressed size: ${entry.name}`);
    if (!Number.isSafeInteger(compressedSize) || compressedSize < 0) throw new Error(`Archive entry has an invalid compressed size: ${entry.name}`);
    if (size > 1024 * 1024 && (compressedSize === 0 || size / compressedSize > MAX_ENTRY_RATIO)) throw new Error(`Archive entry exceeds the allowed compression ratio: ${entry.name}`);
    total += size;
    if (total > MAX_UNCOMPRESSED) throw new Error("Archive exceeds the uncompressed size limit.");
  }
  const out = new JSZip(); const entries = []; let processed = 0, failed = 0, preserved = 0, unsupported = 0;
  let completedFiles = 0;
  for (const entry of allEntries) {
    if (signal?.aborted) throw new DOMException("Archive processing cancelled.", "AbortError");
    if (!safePath(entry.name) || (entry.unsafeOriginalName && !safePath(entry.unsafeOriginalName))) { entries.push({ path: entry.unsafeOriginalName ?? entry.name, status: "rejected", message: "Unsafe archive path." }); failed++; continue; }
    if (entry.dir) {
      out.folder(entry.name);
      entries.push({ path: entry.name, status: "directory preserved" });
      continue;
    }
    onProgress({ phase: "entry", completed: completedFiles, total: files.length, path: entry.name });
    completedFiles++;
    if (signal?.aborted) throw new DOMException("Archive processing cancelled.", "AbortError");
    const declaredSize = entry._data?.uncompressedSize;
    if (Number.isFinite(declaredSize) && declaredSize > LIMITS.maxFileSizeBytes) { entries.push({ path: entry.name, status: "failed", message: "Entry exceeds the per-file size limit." }); failed++; continue; }
    let data;
    try {
      data = await entry.async("uint8array");
      if (signal?.aborted) throw new DOMException("Archive processing cancelled.", "AbortError");
      if (data.byteLength > LIMITS.maxFileSizeBytes) throw new Error("Entry exceeds the per-file size limit after decompression.");
      if (crc32(data) !== (entry._data.crc32 >>> 0)) throw new Error("Archive entry CRC validation failed.");
    } catch (error) {
      if (signal?.aborted || error.name === "AbortError") throw error;
      entries.push({ path: entry.name, status: "failed", message: error.message || "Could not read archive entry." }); failed++; continue;
    }
    const inSubfolder = entry.name.includes("/");
    const format = (!inSubfolder || recursive) ? detectImageFormat(data) : null;
    if (!format) {
      const unsupportedFormat = detectUnsupportedImageFormat(data);
      out.file(entry.name, data, { date: entry.date });
      if (unsupportedFormat && (!inSubfolder || recursive)) {
        unsupported++;
        entries.push({ path: entry.name, status: "unsupported", format: unsupportedFormat, message: `The ${unsupportedFormat.toUpperCase()} format is preserved unchanged and is not sanitized.` });
      } else { preserved++; entries.push({ path: entry.name, status: "preserved" }); }
      continue;
    }
    try {
      if (data.byteLength > LIMITS.maxFileSizeBytes) throw new Error("Image exceeds per-file size limit.");
      const originalReport = await inspectMetadata(new Blob([data], { type: `image/${format}` }));
      if (signal?.aborted) throw new DOMException("Archive processing cancelled.", "AbortError");
      const sanitized = await sanitize(data, format, { signal });
      if (signal?.aborted) throw new DOMException("Archive processing cancelled.", "AbortError");
      const blob = new Blob([sanitized.bytes], { type: `image/${format}` });
      const outputReport = await inspectMetadata(blob);
      if (signal?.aborted) throw new DOMException("Archive processing cancelled.", "AbortError");
      if (outputReport.status === "found") throw new Error("Output metadata verification failed.");
      const warnings = [
        ...(sanitized.warnings ?? []),
        ...(originalReport.warnings ?? []).map((warning) => `Original inspection: ${warning}`),
        ...(outputReport.warnings ?? []).map((warning) => `Output inspection: ${warning}`),
      ];
      const comparison = diffMetadata(originalReport, outputReport);
      const discovered = Object.entries(originalReport.groups ?? {}).flatMap(([group, value]) => Object.keys(value.fields).map((field) => `${group}.${field}`));
      const partial = sanitized.verification === "partial" || warnings.length > 0 || originalReport.status === "unverified";
      out.file(entry.name, sanitized.bytes, { date: entry.date }); processed++;
      entries.push({ path: entry.name, status: partial ? "partially verified" : "sanitized", removed: sanitized.removed, warnings, metadata: { discovered, ...comparison } });
    } catch (error) {
      if (signal?.aborted || error.name === "AbortError") throw error;
      out.file(entry.name, data, { date: entry.date }); failed++; entries.push({ path: entry.name, status: "failed", message: error.message });
    }
  }
  onProgress({ phase: "generating", completed: files.length, total: files.length, path: null });
  if (signal?.aborted) throw new DOMException("Archive processing cancelled.", "AbortError");
  const blob = await out.generateAsync({ type: "blob" }, ({ percent }) => {
    onProgress({ phase: "generating", completed: files.length, total: files.length, percent, path: null });
  });
  if (signal?.aborted) throw new DOMException("Archive processing cancelled.", "AbortError");
  onProgress({ phase: "complete", completed: files.length, total: files.length, path: null });
  return { blob, name: name.replace(/\.zip$/i, "") + "-clean.zip", entries, summary: { processed, failed, preserved, unsupported } };
}
