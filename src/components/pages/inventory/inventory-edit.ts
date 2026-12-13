import type { CharacterAsset } from "@/modules/character-assets";
import type { InventoryItemWriteRequest } from "@/lib/inventory-item-client";

export type InventorySheetSnapshot = {
  userId: string;
  id: string;
  version: number;
};
export type InventoryImage = { imageUrl?: string; managedUploadId?: string };

export async function commitInventoryEdit<Receipt>({
  sheet,
  currentSheet,
  prepare,
  persist,
  cleanup,
}: {
  sheet: InventorySheetSnapshot;
  currentSheet: () => InventorySheetSnapshot | null;
  prepare: () => Promise<{
    assets: CharacterAsset[];
    mutation?: InventoryItemWriteRequest;
    uploadedMediaId?: string;
  }>;
  persist: (
    sheet: InventorySheetSnapshot,
    assets: CharacterAsset[],
    mutation?: InventoryItemWriteRequest,
  ) => Promise<Receipt>;
  cleanup: (id: string, commitMayStillBePending?: boolean) => void;
}): Promise<Receipt> {
  const assertCurrent = () => {
    if (currentSheet() !== sheet)
      throw new Error("A ficha mudou. Revise o item e tente novamente.");
  };
  assertCurrent();
  const { assets, mutation, uploadedMediaId } = await prepare();
  let commitAttempted = false;
  try {
    assertCurrent();
    commitAttempted = true;
    return await persist(sheet, assets, mutation);
  } catch (error) {
    // Pending writes may still commit. A trusted, delayed ledger recheck
    // handles those; the browser only performs immediate pre-write cleanup.
    if (uploadedMediaId) cleanup(uploadedMediaId, commitAttempted);
    throw error;
  }
}
