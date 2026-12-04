import { describe, it, expect } from "vitest";
import { inspectMetadata } from "../src/processors/metadata-inspector.js";
import { readFile } from "node:fs/promises";

describe("inspectMetadata", () => {
  it("reports no metadata for a valid PNG without changing its bytes", async () => {
    const bytes = await readFile("tests/fixtures/plain.png");
    const file = new File([bytes], "plain.png", { type: "text/plain" });
    const before = new Uint8Array(await file.arrayBuffer());
    const result = await inspectMetadata(file);
    expect(result.status).toBe("none-found");
    expect(result.groups).toEqual({});
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(before);
  });

  it("finds known EXIF fields and GPS coordinates in a real JPEG fixture", async () => {
    const bytes = await readFile("tests/fixtures/metadata-gps.jpg");
    const file = new File([bytes], "metadata-gps.jpg", { type: "image/jpeg" });
    const report = await inspectMetadata(file);
    expect(report.status).toBe("found");
    expect(report.groups.exif.fields.ImageDescription).toBe("CleanFrame test description");
    expect(report.groups.exif.fields.Artist).toBe("Fixture Author");
    expect(report.groups.gps.fields.latitude).toBeCloseTo(37.7803, 3);
    expect(report.groups.gps.fields.longitude).toBeCloseTo(-122.4193, 3);
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(new Uint8Array(bytes));
  });

  it("reports IPTC and XMP in separate metadata groups", async () => {
    const bytes = await readFile("tests/fixtures/iptc-xmp.jpg");
    const report = await inspectMetadata(new File([bytes], "iptc-xmp.jpg", { type: "image/jpeg" }));
    expect(report.status).toBe("found");
    expect(report.groups.iptc.fields.ObjectName).toBe("Test");
    expect(report.groups.xmp.fields.title).toBe("Test title");
  });
});
