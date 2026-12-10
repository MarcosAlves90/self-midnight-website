import type { CharacterAsset } from "@/modules/character-assets";

export type InventorySheetSnapshot = {
  userId: string;
  id: string;
  version: number;
};

export type InventoryImage = Pick<CharacterAsset, "imageUrl" | "imageMediaId">;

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
    uploadedMediaId?: string;
    displacedMediaId?: string;
  }>;
  persist: (
    sheet: InventorySheetSnapshot,
    assets: CharacterAsset[],
  ) => Promise<Receipt>;
  cleanup: (id: string, commitMayStillBePending?: boolean) => void;
}): Promise<Receipt> {
  const assertCurrent = () => {
    if (currentSheet() !== sheet) {
      throw new Error("A ficha mudou. Revise o item e tente novamente.");
    }
  };

  assertCurrent();
  const { assets, uploadedMediaId, displacedMediaId } = await prepare();
  let commitAttempted = false;
  try {
    // Snapshot identity changes even on A → B → A, and the repository checks
    // this snapshot's stored version if another client writes after this check.
    assertCurrent();
    commitAttempted = true;
    const result = await persist(sheet, assets);
    if (
      displacedMediaId &&
      !assets.some((item) => item.imageMediaId === displacedMediaId)
    ) {
      cleanup(displacedMediaId);
    }
    return result;
  } catch (error) {
    // An ambiguous save failure can still commit after the response is lost.
    // Leave that upload for the ownership ledger’s quarantined reference check.
    if (uploadedMediaId) cleanup(uploadedMediaId, commitAttempted);
    throw error;
  }
}
