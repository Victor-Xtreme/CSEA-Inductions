# CleanFrame

CleanFrame is a browser-based image metadata inspection and sanitization tool. Image bytes are processed in the browser; the application does not upload them. The interface uses system fonts and does not request remote font assets.

## Run locally

Requirements: Node.js 20.19+ or 22.12+ (Vite 8).

```sh
npm install
npm run dev
```

Run automated checks with `npm test -- --run` and create a production bundle with `npm run build`.

## Current behavior

- JPEG, PNG, WebP, and GIF files are identified from their binary signatures.
- Original files are inspected with exifr and remain unchanged. Expandable metadata reports use tables for field names and values; sensitive original values, including GPS coordinates, stay hidden while reports are collapsed. Sanitized-output comparisons are also shown in tables.
- PNG textual and EXIF chunks are removed. JPEG EXIF, XMP, IPTC APP13, and comments are removed while ICC APP2 segments are retained. WebP EXIF/XMP chunks are removed with the VP8X flags updated. GIF comment extensions are removed while frame and control blocks are copied unchanged.
- Sanitized output is inspected before an individual download or ZIP entry is reported as sanitized. Unknown metadata-bearing segments are reported as partial verification.
- Optional still-image cropping uses Cropper.js and canvas re-encoding; JPEG/PNG/WebP conversion also re-encodes through canvas, with an output quality control for JPEG and WebP. These operations can affect quality, transparency, animation, or color profiles; GIF is excluded from these controls.
- ZIP mode supports top-level images or recursive image processing, preserves other entries where possible, and shows per-entry metadata fields discovered, removed, preserved, changed, and remaining in tables without exposing original metadata values. It applies archive entry, compressed size, expansion ratio, and decompressed size limits.
- Per-image sanitizers and ZIP decompression, metadata inspection, and archive generation run in module Web Workers so large files do not block UI interactions. Cancelling ZIP work terminates its worker; cancellation cannot preserve partial archive work.

The parsers are deliberately conservative with malformed structures. Unsupported or unverified metadata may remain; warnings are shown with results. Automated fixtures cover EXIF/GPS JPEG inspection, PNG text stripping, animated GIF comment stripping, WebP feature-bit handling, malformed data, and ZIP path/CRC handling. This is not yet a substitute for browser testing against a broad corpus of camera and editing-software exports.

## Privacy notes

Processing is local to the browser. The app has no backend, analytics, or remote image service. Keep the browser tab open until downloads finish; large files use browser memory.
