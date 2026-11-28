
import { ImageQueue } from "./components/image-queue.js";
import { createImageCard } from "./components/image-card.js";
import { inspectMetadata } from "./processors/metadata-inspector.js";

export function initializeApp() {
  const app = document.querySelector("#app");

  app.innerHTML = `
    <main class="app-shell">
      <header class="topbar">
        <div class="brand">
          <div class="brand-icon">✦</div>
          <span>CleanFrame</span>
        </div>
        <span class="privacy-label">
          ● Processing stays on your device
        </span>
      </header>

      <section class="hero">
        <p class="eyebrow">PRIVATE BY DESIGN</p>
        <h1>Your images.<br><span>Your privacy.</span></h1>
        <p class="subtitle">
          Remove hidden metadata from your images before sharing them.
          Everything happens locally in your browser.
        </p>
      </section>

      <section class="workspace">
        <nav class="tabs" aria-label="Processing mode">
          <button class="tab active" data-mode="images">
            Images
          </button>
          <button class="tab" data-mode="zip">
            ZIP archive
          </button>
        </nav>

        <div id="images-panel">
          <div class="upload-panel">
            <input
              id="file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              hidden
            />

            <div id="dropzone" class="dropzone"
              tabindex="0" role="button"
              aria-label="Choose or drop images">

              <div class="upload-icon">↑</div>
              <h2>Drop your images here</h2>
              <p>or <span>browse files</span> from your device</p>
              <small>JPEG, PNG, WebP and GIF · Maximum 50 MB each</small>
            </div>
          </div>

          <section class="queue-section">
            <div class="queue-heading">
              <div>
                <h2>Your images</h2>
                <p id="queue-count">No images selected</p>
              </div>

              <button id="clear-queue" class="clear-button"
                type="button" hidden>
                Clear all
              </button>
            </div>

            <div id="image-list" class="image-grid"></div>
          </section>
        </div>

        <div id="zip-panel" hidden>
          <div class="upload-panel">
            <p>ZIP archive processing will be implemented in a later phase.</p>
          </div>
        </div>
      </section>

      <footer>
        No uploads. No accounts. No tracking.
      </footer>
    </main>
  `;

  const input = app.querySelector("#file-input");
  const dropzone = app.querySelector("#dropzone");
  const imageList = app.querySelector("#image-list");
  const countLabel = app.querySelector("#queue-count");
  const clearButton = app.querySelector("#clear-queue");

  const imagesPanel = app.querySelector("#images-panel");
  const zipPanel = app.querySelector("#zip-panel");

  function renderQueue(items) {
    imageList.replaceChildren();

    for (const item of items) {
      imageList.append(
        createImageCard(item, (id) => queue.remove(id))
      );
    }

    const count = items.length;

    countLabel.textContent = count === 0
      ? "No images selected"
      : `${count} image${count === 1 ? "" : "s"} selected`;

    clearButton.hidden = count === 0;
  }

  const queue = new ImageQueue({
    onChange: renderQueue,

    onReady: async (item) => {
      item.metadataStatus = "inspecting";
      queue.notify();
      item.metadata = await inspectMetadata(item.file);
      item.metadataStatus = "inspected";
      queue.notify();
    },
  });

  async function handleFiles(files) {
    try {
      await queue.addFiles(files);
    } catch (error) {
      window.alert(error.message);
    }
  }

  dropzone.addEventListener("click", () => {
    input.click();
  });

  dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      input.click();
    }
  });

  input.addEventListener("change", async () => {
    await handleFiles(input.files);
    input.value = "";
  });

  dropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropzone.classList.add("dragging");
  });

  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("dragging");
  });

  dropzone.addEventListener("drop", async (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragging");
    await handleFiles(event.dataTransfer.files);
  });

  clearButton.addEventListener("click", () => {
    queue.clear();
  });

  app.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const mode = tab.dataset.mode;

      app.querySelectorAll(".tab").forEach((button) => {
        button.classList.toggle("active", button === tab);
      });

      imagesPanel.hidden = mode !== "images";
      zipPanel.hidden = mode !== "zip";
    });
  });

  // Release previews if the app is explicitly torn down.
  return () => queue.destroy();
}
