export function renderAppShell(app) {
  app.innerHTML = `
    <main class="app-shell">
      <header class="topbar">
        <div class="brand">
          <br>
          <span>we❤️img <small class="brand-sub">(trademark not taken)</small></span>
        </div>
        <span class="privacy-label">
          ● 100% Free &amp; Definitely Local Tool
        </span>
      </header>

      <section class="hero">
        <p class="eyebrow">THE DEFINITELY LEGITIMATE IMAGE PRIVACY SUITE</p>
        <h1>Every tool you need to sanitize images.<br><span>All in one place.</span></h1>
        <p class="subtitle">
          Strip hidden EXIF, GPS, and intrusive metadata with our tools!
          Works right in your browser.
        </p>
        <p class="codec-notice">
          ⚠️ <strong>HEIC format notice:</strong> HEIC images are supported for metadata inspection and sanitization. Note that visual in-browser previews for HEIC depend on your browser &amp; operating system having native HEIC decoding codecs (e.g. Safari or OS with HEVC extension).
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
              accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.heic,.heif"
              multiple
              hidden
            />

            <div id="dropzone" class="dropzone"
              tabindex="0" role="button"
              aria-label="Choose or drop images">

              <div class="upload-icon">📁</div>
              <h2>Select IMAGE files</h2>
              <p>or <span>drop images</span> here</p>
              <small>JPEG, PNG, WebP, GIF &amp; HEIC · Maximum 50 MB each</small>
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
        we❤️img (trademark not taken) · Totally not related to iLovePDF · No server uploads · 100% in-browser
      </footer>
    </main>
  `;
}
