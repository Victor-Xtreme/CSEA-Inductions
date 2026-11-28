let nextId = 1;

export async function processZipInWorker(file, { recursive = false, onProgress = () => {}, signal } = {}) {
  if (typeof Worker === "undefined") throw new Error("Web Workers are unavailable in this browser.");
  if (signal?.aborted) throw new DOMException("Operation aborted.", "AbortError");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (signal?.aborted) throw new DOMException("Operation aborted.", "AbortError");

  const worker = new Worker(new URL("../workers/zip.worker.js", import.meta.url), { type: "module" });
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      signal?.removeEventListener("abort", abort);
      worker.terminate();
    };
    const abort = () => {
      cleanup();
      reject(new DOMException("Operation aborted.", "AbortError"));
    };
    signal?.addEventListener("abort", abort, { once: true });
    worker.addEventListener("message", ({ data }) => {
      if (data.id !== id) return;
      if (data.type === "progress") {
        onProgress(data.progress);
        return;
      }
      cleanup();
      if (data.error) {
        const error = new Error(data.error.message || "ZIP processing failed.");
        error.name = data.error.name || "Error";
        reject(error);
        return;
      }
      resolve({ ...data.result, blob: new Blob([data.blob], { type: "application/zip" }) });
    });
    worker.addEventListener("error", (event) => {
      cleanup();
      reject(new Error(event.message || "ZIP worker failed."));
    }, { once: true });
    worker.postMessage({ id, name: file.name, recursive, bytes: bytes.buffer }, [bytes.buffer]);
  });
}
