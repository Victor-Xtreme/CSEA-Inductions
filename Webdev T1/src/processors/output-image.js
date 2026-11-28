import { diffMetadata } from "./metadata-diff.js";
import { inspectMetadata } from "./metadata-inspector.js";
import { detectImageFormat } from "../utils/file-detector.js";

/** Build and inspect the selected crop/format output from one queued image. */
export async function prepareImageOutput(item, sanitizeResult, signal) {
  let outputBytes = sanitizeResult.bytes;
  const hasCrop = Boolean(item.cropBlob);
  const requestedFormat = item.outputFormat ?? "original";

  if (hasCrop) {
    outputBytes = new Uint8Array(await item.cropBlob.arrayBuffer());
    sanitizeResult.preserved = ["cropped image pixels after browser re-encoding"];
    sanitizeResult.warnings = [...(sanitizeResult.warnings ?? []), "Cropping re-encoded pixels and may affect image quality or color profile."];
  }

  if (requestedFormat !== "original") {
    const sourceBlob = hasCrop
      ? new Blob([outputBytes], { type: item.file.type || `image/${item.format}` })
      : item.file;
    const sourceUrl = URL.createObjectURL(sourceBlob);
    try {
      const image = new Image();
      image.src = sourceUrl;
      await image.decode();
      if (signal.aborted) throw new DOMException("Operation aborted.", "AbortError");

      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (requestedFormat === "jpeg") {
        context.fillStyle = "#fff";
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      context.drawImage(image, 0, 0);
      const quality = Math.min(1, Math.max(0.1, Number(item.outputQuality ?? 0.92)));
      const converted = await new Promise((resolve, reject) => {
        canvas.toBlob(
          (blob) => blob ? resolve(blob) : reject(new Error("Format conversion failed.")),
          `image/${requestedFormat}`,
          quality,
        );
      });
      outputBytes = new Uint8Array(await converted.arrayBuffer());
      sanitizeResult.preserved = ["pixels after browser re-encoding"];
      sanitizeResult.warnings = [...(sanitizeResult.warnings ?? []), "Format conversion re-encoded image pixels and may affect quality, transparency, or color profile."];
    } finally {
      URL.revokeObjectURL(sourceUrl);
    }
  }

  const outputFormat = requestedFormat === "original" ? item.format : requestedFormat;
  const blob = new Blob([outputBytes], { type: `image/${outputFormat}` });
  const outputMetadata = await inspectMetadata(blob);
  if (signal.aborted) throw new DOMException("Operation aborted.", "AbortError");
  if (outputMetadata.status === "found") throw new Error("Output verification found readable metadata; no download was offered.");
  if (outputMetadata.warnings?.length) {
    sanitizeResult.warnings = [...(sanitizeResult.warnings ?? []), ...outputMetadata.warnings.map((warning) => `Output inspection: ${warning}`)];
    sanitizeResult.verification = "partial";
    sanitizeResult.verified = false;
  }
  if (requestedFormat !== "original") {
    const actualFormat = detectImageFormat(outputBytes);
    if (actualFormat !== outputFormat) throw new Error(`Browser produced ${actualFormat ?? "an unknown format"} instead of ${outputFormat}.`);
  }

  sanitizeResult.comparison = diffMetadata(item.metadata, outputMetadata);
  return {
    result: sanitizeResult,
    blob,
    outputName: item.name.replace(/(\.[^.]+)?$/, `-clean.${outputFormat === "jpeg" ? "jpg" : outputFormat}`),
  };
}
