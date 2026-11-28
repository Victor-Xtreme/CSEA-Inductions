
export function initializeApp() {
  const app = document.querySelector("#app");

  app.innerHTML = `
    <main class="app-shell">
      <header class="topbar">
        <div class="brand">
          <div class="brand-icon">✦</div>
          <span>CleanFrame</span>
        </div>
        <span class="privacy-label">● Processing stays on your device</span>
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
          <button class="tab active" data-mode="images">Images</button>
          <button class="tab" data-mode="zip">ZIP archive</button>
        </nav>

        <div class="upload-panel">
          <input
            id="file-input"
            type="file"
            accept="image/*,.zip"
            multiple
            hidden
          />

          <div id="dropzone" class="dropzone" tabindex="0" role="button">
            <div class="upload-icon">↑</div>
            <h2>Drop your files here</h2>
            <p>or <span>browse files</span> from your device</p>
            <small id="file-hint">Select one or more images</small>
          </div>

          <div id="file-list" class="file-list"></div>
        </div>

        <div class="options-panel">
          <div>
            <h3>Processing options</h3>
            <p>These controls will be available once files are selected.</p>
          </div>
          <span class="coming-soon">COMING NEXT</span>
        </div>
      </section>

      <footer>
        No uploads. No accounts. No tracking.
      </footer>
    </main>
  `;

  let mode = "images";
  let selectedFiles = [];

  const input = app.querySelector("#file-input");
  const dropzone = app.querySelector("#dropzone");
  const fileList = app.querySelector("#file-list");
  const hint = app.querySelector("#file-hint");

  function openPicker() {
    input.click();
  }

  function renderFiles() {
    fileList.replaceChildren();

    selectedFiles.forEach((file, index) => {
      const item = document.createElement("div");
      item.className = "file-item";

      const details = document.createElement("div");
      details.className = "file-details";

      const name = document.createElement("strong");
      name.textContent = file.name;

      const size = document.createElement("small");
      size.textContent = `${(file.size / 1024).toFixed(1)} KB`;

      details.append(name, size);

      const remove = document.createElement("button");
      remove.className = "remove-file";
      remove.textContent = "Remove";
      remove.addEventListener("click", () => {
        selectedFiles.splice(index, 1);
        renderFiles();
      });

      item.append(details, remove);
      fileList.append(item);
    });
  }

  function addFiles(files) {
    const accepted = [...files].filter((file) => {
      if (mode === "zip") {
        return file.name.toLowerCase().endsWith(".zip");
      }

      return file.type.startsWith("image/");
    });

    selectedFiles = [...selectedFiles, ...accepted];
    renderFiles();
  }

  dropzone.addEventListener("click", openPicker);

  dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPicker();
    }
  });

  input.addEventListener("change", () => {
    addFiles(input.files);
    input.value = "";
  });

  dropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropzone.classList.add("dragging");
  });

  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("dragging");
  });

  dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragging");
    addFiles(event.dataTransfer.files);
  });

  app.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      mode = tab.dataset.mode;
      selectedFiles = [];

      app.querySelectorAll(".tab").forEach((button) => {
        button.classList.toggle("active", button === tab);
      });

      input.multiple = mode === "images";
      input.accept = mode === "zip" ? ".zip" : "image/*";
      hint.textContent = mode === "zip"
        ? "Select one ZIP archive"
        : "Select one or more images";

      renderFiles();
    });
  });
}
