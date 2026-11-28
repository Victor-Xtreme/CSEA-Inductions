import { describe, it, expect, vi } from "vitest";
import { ImageQueue } from "../src/components/image-queue.js";

describe("ImageQueue resource cleanup", () => {
  it("revokes preview and sanitized-output URLs when an item is removed", () => {
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const queue = new ImageQueue();
    queue.items.push({ id: 90001, preview: { url: "blob:preview" }, sanitizeResult: { url: "blob:output" } });
    queue.remove(90001);
    expect(revoke.mock.calls).toEqual([["blob:preview"], ["blob:output"]]);
    revoke.mockRestore();
  });

  it("revokes preview and output URLs when cleared", () => {
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const queue = new ImageQueue();
    queue.items.push({ id: 90002, preview: { url: "blob:preview" }, sanitizeResult: { url: "blob:output" } });
    queue.clear();
    expect(revoke.mock.calls).toEqual([["blob:preview"], ["blob:output"]]);
    revoke.mockRestore();
  });
});
