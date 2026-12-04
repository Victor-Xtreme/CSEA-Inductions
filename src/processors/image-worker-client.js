let nextId = 1;

export function sanitizeImageInWorker(bytes, format, { signal } = {}) {
  if (typeof Worker === "undefined") return Promise.reject(new Error("Web Workers are unavailable in this browser."));
  if (signal?.aborted) return Promise.reject(new DOMException("Operation aborted.", "AbortError"));
  const worker = new Worker(new URL("../workers/image.worker.js", import.meta.url), { type: "module" });
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const cleanup = () => { signal?.removeEventListener("abort", abort); worker.terminate(); };
    const abort = () => { cleanup(); reject(new DOMException("Operation aborted.", "AbortError")); };
    signal?.addEventListener("abort", abort, { once: true });
    worker.addEventListener("message", ({ data }) => {
      if (data.id !== id) return;
      cleanup();
      if (data.error) reject(new Error(data.error));
      else resolve({ ...data.result, bytes: new Uint8Array(data.result.bytes) });
    });
    worker.addEventListener("error", (event) => {
      cleanup();
      reject(new Error(event.message || "Image worker failed."));
    }, { once: true });
    const transferable = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    worker.postMessage({ id, format, bytes: transferable.buffer }, [transferable.buffer]);
  });
}
