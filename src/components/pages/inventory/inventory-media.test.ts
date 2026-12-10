import { describe, expect, it } from "vitest";
import { inventoryImageLink, resolveInventoryImage } from "./inventory-media";

describe("inventory item images", () => {
  it("keeps an existing image on unrelated edits and permits clearing it", async () => {
    const existing = "https://example.com/rescue.png";
    await expect(
      resolveInventoryImage({ mode: "keep", link: "" }, { imageUrl: existing }),
    ).resolves.toEqual({ image: { imageUrl: existing } });
    await expect(
      resolveInventoryImage(
        { mode: "remove", link: "" },
        { imageUrl: existing },
      ),
    ).resolves.toEqual({ image: {} });
  });
  it("accepts only direct HTTPS-shaped URLs with no user info", async () => {
    expect(inventoryImageLink("  https://example.com/item.webp?id=1  ")).toBe(
      "https://example.com/item.webp?id=1",
    );
    for (const value of [
      "http://example.com/a.png",
      "/local.png",
      "//example.com/x",
      "javascript:alert(1)",
      "data:image/svg+xml,hello",
      "https://user:pw@example.com/x",
      "https://",
    ]) {
      expect(inventoryImageLink(value)).toBeUndefined();
      await expect(
        resolveInventoryImage({ mode: "link", link: value }),
      ).rejects.toThrow("HTTPS");
    }
  });
  it("rejects unsupported or empty uploads before reading a file", async () => {
    await expect(
      resolveInventoryImage({ mode: "upload", link: "" }),
    ).rejects.toThrow("Selecione");
    await expect(
      resolveInventoryImage({
        mode: "upload",
        link: "",
        file: new File(["<svg/>"], "item.svg", { type: "image/svg+xml" }),
      }),
    ).rejects.toThrow("JPEG");
    await expect(
      resolveInventoryImage({
        mode: "upload",
        link: "",
        file: new File([], "item.png", { type: "image/png" }),
      }),
    ).rejects.toThrow("vazio");
  });
});
