import { describe, expect, it, vi } from "vitest";
import type { CharacterAsset } from "@/modules/character-assets";
import {
  commitInventoryEdit,
  type InventorySheetSnapshot,
} from "./inventory-edit";

const imageId =
  "midnight-blue/account-media/1d04fed0-45a6-46b3-abd7-b8ddafcb4c18";
const originalId =
  "midnight-blue/account-media/1d04fed0-45a6-46b3-abd7-b8ddafcb4c19";
const asset: CharacterAsset = {
  id: "item",
  kind: "equipment",
  name: "Example",
  pointCost: 1,
  imageMediaId: imageId,
};
const a = { userId: "owner", id: "sheet-a", version: 4 };

describe("version-pinned inventory save", () => {
  it.each<[string, InventorySheetSnapshot | null]>([
    ["different sheet", { userId: "owner", id: "sheet-b", version: 4 }],
    ["same sheet after concurrent write", { ...a, version: 5 }],
    ["reselection of the formerly active sheet", { ...a }],
    ["unmounted editor", null],
  ])(
    "discards a deferred upload after %s without writing a sheet",
    async (_, target) => {
      let current: typeof a | null = a;
      let uploaded!: () => void;
      const transfer = new Promise<void>((resolve) => {
        uploaded = resolve;
      });
      const persist = vi.fn();
      const cleanup = vi.fn();
      const result = commitInventoryEdit({
        sheet: a,
        currentSheet: () => current,
        prepare: async () => {
          await transfer;
          return {
            assets: [asset],
            uploadedMediaId: imageId,
            displacedMediaId: originalId,
          };
        },
        persist,
        cleanup,
      });
      current = target;
      uploaded();
      await expect(result).rejects.toThrow("A ficha mudou");
      expect(persist).not.toHaveBeenCalled();
      expect(cleanup.mock.calls).toEqual([[imageId, false]]);
    },
  );

  it("retains the old image on a rejected or ambiguous versioned save", async () => {
    const persist = vi.fn().mockRejectedValue(new Error("version error"));
    const cleanup = vi.fn();
    await expect(
      commitInventoryEdit({
        sheet: a,
        currentSheet: () => a,
        prepare: async () => ({
          assets: [asset],
          displacedMediaId: originalId,
          uploadedMediaId: imageId,
        }),
        persist,
        cleanup,
      }),
    ).rejects.toThrow("version error");
    expect(persist).toHaveBeenCalledWith(a, [asset]);
    expect(cleanup.mock.calls).toEqual([[imageId, true]]);
  });

  it("requests displaced-image cleanup after (not before) the exact sheet saves", async () => {
    const cleanup = vi.fn();
    const persist = vi.fn(async (sheet, assets) => {
      expect(sheet).toEqual(a);
      expect(assets).toEqual([asset]);
      expect(cleanup).not.toHaveBeenCalled();
      return { version: 5 };
    });
    await expect(
      commitInventoryEdit({
        sheet: a,
        currentSheet: () => a,
        prepare: async () => ({
          assets: [asset],
          displacedMediaId: originalId,
          uploadedMediaId: imageId,
        }),
        persist,
        cleanup,
      }),
    ).resolves.toEqual({ version: 5 });
    expect(cleanup.mock.calls).toEqual([[originalId]]);
  });

  it("does not request disposal of an image still present in the edited sheet", async () => {
    const cleanup = vi.fn();
    await commitInventoryEdit({
      sheet: a,
      currentSheet: () => a,
      prepare: async () => ({ assets: [asset], displacedMediaId: imageId }),
      persist: vi.fn().mockResolvedValue(true),
      cleanup,
    });
    expect(cleanup).not.toHaveBeenCalled();
  });
});
