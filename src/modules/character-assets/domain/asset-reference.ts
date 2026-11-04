import type { CharacterAsset } from "./types";

export function findCharacterAsset(
  assets: readonly CharacterAsset[],
  assetId: string,
): CharacterAsset {
  if (!Array.isArray(assets)) {
    throw new Error("character assets must be a list");
  }
  const asset = assets.find((candidate) => candidate.id === assetId);
  if (asset === undefined) {
    throw new Error("asset must exist");
  }
  return asset;
}
