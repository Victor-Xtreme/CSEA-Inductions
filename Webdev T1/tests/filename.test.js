import { describe, it, expect } from "vitest";
import { uniqueFilename } from "../src/utils/filename.js";

describe("uniqueFilename", () => {
  it("preserves all files when names collide, case-insensitively", () => {
    const used = new Set();
    expect(uniqueFilename("photo-clean.jpg", used)).toBe("photo-clean.jpg");
    expect(uniqueFilename("photo-clean.jpg", used)).toBe("photo-clean (2).jpg");
    expect(uniqueFilename("PHOTO-CLEAN.JPG", used)).toBe("PHOTO-CLEAN (3).JPG");
  });
});
