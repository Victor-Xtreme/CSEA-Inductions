import JSZip from "jszip";
import { uniqueFilename } from "../utils/filename.js";

export function bindBatchDownload(button, status, queue) {
  button.addEventListener("click", async () => {
    const items = queue.getItems().filter((item) => item.sanitizeResult);
    if (button.disabled || !items.length) return;
    button.disabled = true;
    status.textContent = `Building archive for ${items.length} image${items.length === 1 ? "" : "s"}…`;
    try {
      const zip = new JSZip();
      const usedNames = new Set();
      for (const item of items) zip.file(uniqueFilename(item.outputName, usedNames), item.sanitizeResult.blob);
      const blob = await zip.generateAsync({ type: "blob" }, ({ percent }) => {
        status.textContent = `Building archive… ${Math.round(percent)}%`;
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "cleanframe-sanitized.zip";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      status.textContent = `Downloaded archive with ${items.length} sanitized image${items.length === 1 ? "" : "s"}.`;
    } catch (error) {
      status.textContent = error.message || "Could not build the sanitized archive.";
    } finally {
      button.disabled = false;
    }
  });
}
