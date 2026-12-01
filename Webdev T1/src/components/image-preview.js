
/**
 * Creates a browser-local preview for an image.
 *
 * The original file is never modified.
 * The returned object URL must be revoked when the image is removed.
 */
export function createImagePreview(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();

    image.decoding = "async";

    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) {
        URL.revokeObjectURL(url);
        reject(new Error("Image has invalid dimensions."));
        return;
      }

      resolve({
        url,
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      const isHeic = file?.name?.toLowerCase().endsWith(".heic") || file?.type?.includes("heic");
      if (isHeic) {
        reject(
          new Error("This browser does not support HEIC image decoding natively (codec missing in your browser/OS). Metadata inspection & sanitization are still supported.")
        );
      } else {
        reject(
          new Error("The browser could not decode this image.")
        );
      }
    };

    image.src = url;
  });
}

/**
 * Releases the browser's reference to a preview.
 */
export function releaseImagePreview(preview) {
  if (preview?.url) {
    URL.revokeObjectURL(preview.url);
  }
}
