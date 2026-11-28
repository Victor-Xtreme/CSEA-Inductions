export function renderAppShell(app) {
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
        <nav class="tabs" role="tablist" aria-label="Processing mode">
          <button class="tab active" id="images-tab" role="tab" aria-selected="true" aria-controls="images-panel" data-mode="images">
            Images
          </button>
          <button class="tab" id="zip-tab" role="tab" aria-selected="false" aria-controls="zip-panel" tabindex="-1" data-mode="zip">
            ZIP archive
          </button>
        </nav>

        <div id="images-panel" role="tabpanel" aria-labelledby="images-tab" tabindex="0">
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
              <button id="batch-download" class="clear-button" type="button" hidden>Download sanitized images as ZIP</button>
            </div>
            <p id="batch-status" role="status" aria-live="polite"></p>

            <div id="image-list" class="image-grid"></div>
          </section>
        </div>

        <div id="zip-panel" role="tabpanel" aria-labelledby="zip-tab" tabindex="0" hidden>
          <div class="upload-panel">
            <label for="zip-input">Choose a ZIP archive</label>
            <input id="zip-input" type="file" accept=".zip,application/zip" />
            <label><input type="checkbox" id="zip-recursive" /> Include images in subfolders</label>
            <p id="zip-status" role="status"></p>
            <button id="zip-process" class="clear-button" type="button" disabled>Sanitize archive</button>
            <button id="zip-cancel" class="clear-button" type="button" hidden>Cancel processing</button>
            <a id="zip-download" hidden>Download sanitized archive</a>
            <div id="zip-results"></div>
          </div>
        </div>
      </section>

      <footer>
        No uploads. No accounts. No tracking.
      </footer>
    </main>
  `;
}
