
export function createImageCard(item, onRemove) {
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

  const footer = document.createElement("div");
  footer.className = "image-card-footer";

  if (item.status === "ready") {
    const report = document.createElement("span");
    report.className = "metadata-placeholder";
    report.textContent = "Metadata inspection pending";
    footer.append(report);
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
