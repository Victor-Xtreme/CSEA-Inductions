import Cropper from "cropperjs";
import { detectImageFormat } from "../utils/file-detector.js";

/** Open a local Cropper.js editor and resolve to a re-encoded crop Blob. */
export function createCropEditor(file, format) {
  const url = URL.createObjectURL(file);
  const dialog = document.createElement("dialog");
  dialog.className = "crop-dialog";
  const title = document.createElement("h2");
  title.textContent = "Crop image";
  const help = document.createElement("p");
  help.textContent = "Drag the image to adjust the crop area, then choose Apply crop.";
  const stage = document.createElement("div");
  stage.className = "crop-stage";
  const image = document.createElement("img");
  image.src = url;
  image.alt = "Image being cropped";
  stage.append(image);
  const error = document.createElement("p");
  error.className = "image-card-error";
  error.setAttribute("role", "status");
  const actions = document.createElement("div");
  actions.className = "crop-actions";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "clear-button";
  cancel.textContent = "Cancel";
  const apply = document.createElement("button");
  apply.type = "button";
  apply.className = "clear-button";
  apply.textContent = "Apply crop";
  apply.disabled = true;
  actions.append(cancel, apply);
  dialog.append(title, help, stage, error, actions);
  document.body.append(dialog);

  let cropper;
  let settled = false;
  let observer;
  const cleanup = () => {
    observer?.disconnect();
    cropper?.destroy();
    URL.revokeObjectURL(url);
    dialog.remove();
  };

  return new Promise((resolve) => {
    const finish = (blob) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(blob);
    };

    cancel.addEventListener("click", () => finish(null));
    dialog.addEventListener("cancel", (event) => { event.preventDefault(); finish(null); });
    apply.addEventListener("click", async () => {
      apply.disabled = true;
      error.textContent = "";
      try {
        const selection = cropper?.getCropperSelection();
        if (!selection) throw new Error("The crop area is not ready yet.");
        const canvas = await selection.$toCanvas();
        const blob = await new Promise((resolveBlob, rejectBlob) => {
          canvas.toBlob((value) => value ? resolveBlob(value) : rejectBlob(new Error("Could not encode the crop.")), `image/${format}`);
        });
        const actualFormat = detectImageFormat(await blob.arrayBuffer());
        if (actualFormat !== format) throw new Error(`Browser produced ${actualFormat ?? "an unknown format"} instead of ${format}.`);
        finish({ blob, width: canvas.width, height: canvas.height });
      } catch (cause) {
        error.textContent = cause.message || "Cropping failed.";
        apply.disabled = false;
      }
    });

    try {
      cropper = new Cropper(image, { container: stage });
      observer = new MutationObserver(() => {
        if (cropper?.getCropperSelection()) {
          apply.disabled = false;
          observer.disconnect();
        }
      });
      observer.observe(stage, { childList: true, subtree: true });
      if (cropper.getCropperSelection()) apply.disabled = false;
      dialog.showModal();
    } catch (cause) {
      error.textContent = cause.message || "Could not open the crop editor.";
      apply.disabled = true;
      cancel.textContent = "Close";
      cancel.focus();
    }
  });
}
