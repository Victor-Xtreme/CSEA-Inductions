export function createImageCardControls(item, onSanitize, onCancel, onOptionsChanged, onCropRequested) {
  const content = document.createDocumentFragment();
  if (item.sanitizeError) {
    const error = document.createElement("p");
    error.className = "image-card-error";
    error.textContent = item.sanitizeError;
    content.append(error);
  }
  if (item.sanitizeResult) {
    const result = document.createElement("p");
    result.className = "image-card-details";
    result.textContent = `${item.sanitizeResult.verification === "partial" ? "Partially verified output" : "Verified output"} · ${item.sanitizeResult.removed.length ? `removed ${item.sanitizeResult.removed.join(", ")}` : "no supported metadata chunks found"}`;
    content.append(result);
    for (const preserved of item.sanitizeResult.preserved ?? []) {
      const node = document.createElement("p");
      node.className = "image-card-details";
      node.textContent = `Preserved format data: ${preserved}`;
      content.append(node);
    }
    for (const warning of item.sanitizeResult.warnings ?? []) {
      const node = document.createElement("p");
      node.className = "image-card-error";
      node.textContent = warning;
      content.append(node);
    }
    const download = document.createElement("a");
    download.className = "clear-button";
    download.href = item.sanitizeResult.url;
    download.download = item.outputName;
    download.textContent = "Download sanitized";
    content.append(download);
  }
  if (item.status === "ready" && item.format !== "gif") {
    const controls = document.createElement("div");
    controls.className = "image-card-details";
    const label = document.createElement("label");
    label.textContent = "Convert output format ";
    const select = document.createElement("select");
    select.disabled = Boolean(item.sanitizing);
    for (const format of ["original", "jpeg", "png", "webp"]) {
      const option = document.createElement("option");
      option.value = format;
      option.textContent = format;
      select.append(option);
    }
    select.value = item.outputFormat ?? "original";
    select.addEventListener("change", () => {
      item.outputFormat = select.value;
      onOptionsChanged?.(item.id);
    });
    label.append(select);
    controls.append(label);
    if (["jpeg", "webp"].includes(select.value)) controls.append(createQualityControl(item, select.value, onOptionsChanged));
    controls.append(createCropControl(item, onOptionsChanged, onCropRequested));
    content.append(controls);
  }
  return content;
}

function createQualityControl(item, format, onOptionsChanged) {
  const label = document.createElement("label");
  label.className = "quality-control";
  const input = document.createElement("input");
  input.type = "range";
  input.min = "0.1";
  input.max = "1";
  input.step = "0.01";
  input.value = item.outputQuality ?? 0.92;
  input.disabled = Boolean(item.sanitizing);
  input.setAttribute("aria-label", `${format.toUpperCase()} output quality for ${item.name}`);
  const output = document.createElement("output");
  output.textContent = `${Math.round(Number(input.value) * 100)}%`;
  input.addEventListener("input", () => { output.textContent = `${Math.round(Number(input.value) * 100)}%`; });
  input.addEventListener("change", () => {
    item.outputQuality = Number(input.value);
    onOptionsChanged?.(item.id);
  });
  label.append(document.createTextNode("Quality "), input, output);
  return label;
}

function createCropControl(item, onOptionsChanged, onCropRequested) {
  const crop = document.createElement("div");
  crop.className = "image-card-details crop-controls";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "clear-button";
  button.textContent = item.cropBlob ? "Adjust crop" : "Crop image";
  button.disabled = Boolean(item.sanitizing);
  button.addEventListener("click", () => onCropRequested?.(item.id));
  crop.append(button);
  if (item.cropBlob) {
    const state = document.createElement("span");
    state.textContent = `Crop selected · ${item.cropDimensions.width} × ${item.cropDimensions.height}`;
    crop.append(state);
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "remove-file";
    clear.textContent = "Clear crop";
    clear.disabled = Boolean(item.sanitizing);
    clear.addEventListener("click", () => {
      item.cropBlob = null;
      item.cropDimensions = null;
      onOptionsChanged?.(item.id);
    });
    crop.append(clear);
  }
  return crop;
}
