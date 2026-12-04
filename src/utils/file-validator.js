
import { LIMITS, SUPPORTED_IMAGE_FORMATS } from "../config/limits.js";
import { detectFileFormat } from "./file-detector.js";

export async function validateImageFile(file, options = {}) {
  const {
    maxSize = LIMITS.maxFileSizeBytes,
  } = options;

  const errors = [];

  if (!(file instanceof File)) {
    return {
      valid: false,
      format: null,
      errors: ["Invalid file object."],
    };
  }

  if (file.size === 0) {
    errors.push("The file is empty.");
  }

  if (file.size > maxSize) {
    errors.push(
      `File exceeds the ${formatBytes(maxSize)} size limit.`
    );
  }

  if (errors.length > 0) {
    return { valid: false, format: null, errors };
  }

  let format;

  try {
    format = await detectFileFormat(file);
  } catch {
    errors.push("Could not read the file.");
  }

  if (!format) {
    errors.push("Unrecognized or unsupported image format.");
  } else if (!SUPPORTED_IMAGE_FORMATS.includes(format)) {
    errors.push(`The ${format} format is not supported.`);
  }

  return {
    valid: errors.length === 0,
    format,
    errors,
  };
}

export function validateFileCount(
  currentCount,
  incomingCount,
  maxFiles = LIMITS.maxFiles
) {
  const total = currentCount + incomingCount;

  return {
    valid: total <= maxFiles,
    total,
    maxFiles,
    remaining: Math.max(0, maxFiles - currentCount),
    error:
      total > maxFiles
        ? `You can add only ${maxFiles} images in total.`
        : null,
  };
}

function formatBytes(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
}
