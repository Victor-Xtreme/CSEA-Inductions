import { createImageCardControls } from "./image-card-controls.js";
import { createImageMetadataReport } from "./image-metadata-report.js";

export function createImageCard(item, onRemove, onSanitize, onCancel, onOptionsChanged, onCropRequested) {
  const card = document.createElement("article");
  card.className = "image-card";
  card.append(createPreview(item), createContent(item, onSanitize, onCancel, onOptionsChanged, onCropRequested, onRemove));
  return card;
}

function createPreview(item) {
  const preview = document.createElement("div");
  preview.className = "image-card-preview";
  if (item.preview) {
    const image = document.createElement("img");
    image.src = item.preview.url;
    image.alt = `Preview of ${item.name}`;
    image.loading = "lazy";
    preview.append(image);
  } else {
    const placeholder = document.createElement("div");
    placeholder.className = "preview-placeholder";
    placeholder.textContent = item.status === "error" ? "Preview unavailable" : "Loading preview…";
    preview.append(placeholder);
  }
  return preview;
}

function createContent(item, onSanitize, onCancel, onOptionsChanged, onCropRequested, onRemove) {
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
  content.append(heading, createDetails(item));
  if (item.error) content.append(createMessage(item.error, "image-card-error"));
  content.append(createImageCardControls(item, onSanitize, onCancel, onOptionsChanged, onCropRequested));
  const footer = document.createElement("div");
  footer.className = "image-card-footer";
  if (item.status === "ready") {
    footer.append(createImageMetadataReport(item));
    if (onSanitize) footer.append(createSanitizeButton(item, onSanitize, onCancel));
  }
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "remove-file";
  remove.textContent = "Remove";
  remove.addEventListener("click", () => onRemove(item.id));
  footer.append(remove);
  content.append(footer);
  return content;
}

function createDetails(item) {
  const details = document.createElement("p");
  details.className = "image-card-details";
  const size = formatBytes(item.size);
  details.textContent = item.preview
    ? `${item.format.toUpperCase()} · ${item.preview.width} × ${item.preview.height} · ${size}`
    : `${item.format ? `${item.format.toUpperCase()} · ` : ""}${size}`;
  return details;
}

function createMessage(text, className) {
  const message = document.createElement("p");
  message.className = className;
  message.textContent = text;
  return message;
}

function createSanitizeButton(item, onSanitize, onCancel) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "clear-button";
  button.textContent = item.sanitizing ? "Cancel sanitize" : "Sanitize";
  button.disabled = Boolean(item.sanitizeResult);
  button.addEventListener("click", () => item.sanitizing ? onCancel?.(item.id) : onSanitize(item.id));
  return button;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
