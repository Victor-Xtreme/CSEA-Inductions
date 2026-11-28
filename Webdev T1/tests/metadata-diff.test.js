import { describe, it, expect } from "vitest";
import { diffMetadata } from "../src/processors/metadata-diff.js";

describe("diffMetadata", () => {
  it("distinguishes removed, unchanged, changed, and new output fields", () => {
    const original = { groups: { exif: { fields: { Make: "Camera", Model: "Old", GPS: "hidden" } } } };
    const output = { groups: { exif: { fields: { Make: "Camera", Model: "New", Software: "Tool" } } } };
    expect(diffMetadata(original, output)).toEqual({
      removed: ["exif.GPS"],
      preserved: ["exif.Make"],
      changed: ["exif.Model"],
      remaining: ["exif.Make", "exif.Model", "exif.Software"],
    });
  });
});
