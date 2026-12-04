
import { describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { validateImageFile } from "../src/utils/file-validator.js";

describe("validateImageFile", () => {
  it("accepts a file with a valid JPEG signature", async () => {
    const file = new File(
      [new Uint8Array([0xff, 0xd8, 0xff, 0xdb])],
      "photo.jpg",
      { type: "text/plain" }
    );

    const result = await validateImageFile(file);

    expect(result.valid).toBe(true);
    expect(result.format).toBe("jpeg");
  });

  it("rejects a renamed text file", async () => {
    const file = new File(
      ["This is not an image"],
      "photo.jpg",
      { type: "image/jpeg" }
    );

    const result = await validateImageFile(file);

    expect(result.valid).toBe(false);
    expect(result.format).toBeNull();
  });

  it("rejects an empty file", async () => {
    const file = new File([], "empty.jpg");

    const result = await validateImageFile(file);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("The file is empty.");
  });

   it("recognizes a real PNG file", async () => {
    const bytes = await readFile("tests/fixtures/tiny.png");

    const file = new File([bytes], "tiny.png", {
      type: "image/png",
    });

    const result = await validateImageFile(file);

    expect(result.valid).toBe(true);
    expect(result.format).toBe("png");
  });
});
