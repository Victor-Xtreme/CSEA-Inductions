
export function createImageCard(item, onRemove, onSanitize, onCancel, onOptionsChanged, onCropRequested) {
  const card = document.createElement("article");
  card.className = "image-card";

  const previewArea = document.createElement("div");
  previewArea.className = "image-card-preview";

  if (item.preview) {
    const image = document.createElement("img");
    image.src = item.preview.url;
    image.alt = `Preview of ${item.name}`;
    image.loading = "lazy";
    previewArea.append(image);
  } else {
    const placeholder = document.createElement("div");
    placeholder.className = "preview-placeholder";

    placeholder.textContent =
      item.status === "error" ? "Preview unavailable" : "Loading preview…";

    previewArea.append(placeholder);
  }

  const content = document.createElement("div");
  content.className = "image-card-content";

  const heading = document.createElement("div");
  heading.className = "image-card-heading";

  const name = document.createElement("strong");
  name.className = "image-card-name";
  name.textContent = item.name;

  const status = document.createElement("span");
  status.className = `image-status ${item.status}`;
  status.textContent = item.status;

  heading.append(name, status);

  const details = document.createElement("p");
  details.className = "image-card-details";

  if (item.preview) {
    details.textContent =
      `${item.format.toUpperCase()} · ` +
      `${item.preview.width} × ${item.preview.height} · ` +
      formatBytes(item.size);
  } else {
    details.textContent =
      item.format
        ? `${item.format.toUpperCase()} · ${formatBytes(item.size)}`
        : formatBytes(item.size);
  }

  content.append(heading, details);

  if (item.error) {
    const error = document.createElement("p");
    error.className = "image-card-error";
    error.textContent = item.error;
    content.append(error);
  }
  if (item.sanitizeError) {
    const error = document.createElement("p"); error.className = "image-card-error";
    error.textContent = item.sanitizeError; content.append(error);
  }
  if (item.sanitizeResult) {
    const result = document.createElement("p"); result.className = "image-card-details";
    result.textContent = `${item.sanitizeResult.verification === "partial" ? "Partially verified output" : "Verified output"} · ${item.sanitizeResult.removed.length ? `removed ${item.sanitizeResult.removed.join(", ")}` : "no supported metadata chunks found"}`;
    content.append(result);
    if (item.sanitizeResult.preserved?.length) {
      const preserved = document.createElement("p"); preserved.className = "image-card-details";
      preserved.textContent = `Preserved format data: ${item.sanitizeResult.preserved.join(", ")}`;
      content.append(preserved);
    }
    for (const warning of item.sanitizeResult.warnings ?? []) {
      const warningNode = document.createElement("p"); warningNode.className = "image-card-error"; warningNode.textContent = warning; content.append(warningNode);
    }
    const download = document.createElement("a"); download.className = "clear-button";
    download.href = item.sanitizeResult.url; download.download = item.outputName; download.textContent = "Download sanitized";
    content.append(download);
  }
  if (item.status === "ready" && item.format !== "gif") {
    const convert = document.createElement("div"); convert.className = "image-card-details";
    const label = document.createElement("label"); label.textContent = "Convert output format ";
    const select = document.createElement("select");
    select.disabled = Boolean(item.sanitizing);
    for (const format of ["original", "jpeg", "png", "webp"]) { const option = document.createElement("option"); option.value = format; option.textContent = format; select.append(option); }
    select.value = item.outputFormat ?? "original";
    select.addEventListener("change", () => { item.outputFormat = select.value; onOptionsChanged?.(item.id); });
    label.append(select); convert.append(label); content.append(convert);
    if (["jpeg", "webp"].includes(select.value)) {
      const qualityLabel = document.createElement("label");
      qualityLabel.className = "quality-control";
      const quality = document.createElement("input"); quality.type = "range"; quality.min = "0.1"; quality.max = "1"; quality.step = "0.01";
      quality.value = item.outputQuality ?? 0.92; quality.disabled = Boolean(item.sanitizing);
      quality.setAttribute("aria-label", `${select.value.toUpperCase()} output quality for ${item.name}`);
      const value = document.createElement("output"); value.textContent = `${Math.round(Number(quality.value) * 100)}%`;
      quality.addEventListener("input", () => { value.textContent = `${Math.round(Number(quality.value) * 100)}%`; });
      quality.addEventListener("change", () => { item.outputQuality = Number(quality.value); onOptionsChanged?.(item.id); });
      qualityLabel.append(document.createTextNode("Quality "), quality, value); convert.append(qualityLabel);
    }
    const crop = document.createElement("div"); crop.className = "image-card-details crop-controls";
    const cropButton = document.createElement("button"); cropButton.type = "button"; cropButton.className = "clear-button";
    cropButton.textContent = item.cropBlob ? "Adjust crop" : "Crop image";
    cropButton.disabled = Boolean(item.sanitizing);
    cropButton.addEventListener("click", () => onCropRequested?.(item.id));
    crop.append(cropButton);
    if (item.cropBlob) {
      const state = document.createElement("span"); state.textContent = `Crop selected · ${item.cropDimensions.width} × ${item.cropDimensions.height}`; crop.append(state);
      const clearCrop = document.createElement("button"); clearCrop.type = "button"; clearCrop.className = "remove-file"; clearCrop.textContent = "Clear crop";
      clearCrop.disabled = Boolean(item.sanitizing);
      clearCrop.addEventListener("click", () => { item.cropBlob = null; item.cropDimensions = null; onOptionsChanged?.(item.id); });
      crop.append(clearCrop);
    }
    content.append(crop);
  }

  const footer = document.createElement("div");
  footer.className = "image-card-footer";

  if (item.status === "ready") {
    const report = document.createElement("details");
    report.className = "metadata-report";
    const summary = document.createElement("summary");
    summary.textContent = item.metadataStatus === "inspecting" ? "Inspecting metadata…" :
      item.metadataStatus === "inspection-error" ? "Metadata inspection failed" :
      item.metadataStatus === "inspection-warning" ? "Metadata inspection incomplete" :
      item.metadata?.status === "found" ? "Original metadata found" :
      item.metadataStatus === "inspected" ? "No readable metadata found" : "Metadata pending";
    report.append(summary);
    if (item.metadataError) {
      const error = document.createElement("p"); error.textContent = item.metadataError; report.append(error);
    }
    for (const warning of item.metadata?.warnings ?? []) {
      const warningNode = document.createElement("p"); warningNode.className = "image-card-error"; warningNode.textContent = warning; report.append(warningNode);
    }
    for (const group of Object.values(item.metadata?.groups ?? {})) {
      const title = document.createElement("h4"); title.textContent = group.label; report.append(title);
      const list = document.createElement("dl");
      for (const [key, value] of Object.entries(group.fields)) {
        const term = document.createElement("dt"); term.textContent = key;
        const description = document.createElement("dd");
        description.textContent = typeof value === "string" ? value : JSON.stringify(value);
        list.append(term, description);
      }
      report.append(list);
    }
    if (item.sanitizeResult?.comparison) {
      const comparison = document.createElement("div");
      const title = document.createElement("h4"); title.textContent = "Output comparison"; comparison.append(title);
      for (const [label, values] of Object.entries(item.sanitizeResult.comparison)) {
        const row = document.createElement("p"); row.textContent = `${label}: ${values.length ? values.join(", ") : "none"}`; comparison.append(row);
      }
      report.append(comparison);
    }
    footer.append(report);
    if (onSanitize) {
      const button = document.createElement("button"); button.type = "button";
      button.className = "clear-button"; button.textContent = item.sanitizing ? "Cancel sanitize" : "Sanitize";
      button.disabled = Boolean(item.sanitizeResult);
      button.addEventListener("click", () => item.sanitizing ? onCancel?.(item.id) : onSanitize(item.id)); footer.append(button);
    }
  }

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "remove-file";
  remove.textContent = "Remove";
  remove.addEventListener("click", () => onRemove(item.id));

  footer.append(remove);
  content.append(footer);

  card.append(previewArea, content);

  return card;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
