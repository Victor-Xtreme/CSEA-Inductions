import { parentPort } from "node:worker_threads";

globalThis.self = {
  addEventListener(type, listener) {
    if (type === "message") parentPort.on("message", (data) => listener({ data }));
  },
  postMessage(message, transfer = []) {
    if (Array.isArray(transfer)) parentPort.postMessage(message, transfer);
    else parentPort.postMessage(message);
  },
};

await import("../../src/workers/zip.worker.js");
