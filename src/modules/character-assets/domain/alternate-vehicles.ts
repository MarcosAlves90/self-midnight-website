import type { CharacterAsset, EquipmentVehicleProfile } from "./types";

export interface AlternateVehicleGroup {
  baseVehicle: CharacterAsset;
  vehicles: readonly CharacterAsset[];
}

export function isEquipmentVehicle(
  asset: CharacterAsset | undefined,
): asset is CharacterAsset & {
  kind: "equipment";
  profile: EquipmentVehicleProfile;
} {
  return asset?.kind === "equipment" && asset.profile?.kind === "vehicle";
}

function hasAlternateMetadata(asset: CharacterAsset): boolean {
  return Object.prototype.hasOwnProperty.call(asset, "alternateVehicle");
}

export function getAlternateVehicleViolation(
  asset: CharacterAsset,
  assets: readonly CharacterAsset[],
): string | undefined {
  if (!hasAlternateMetadata(asset)) return undefined;

  const relation: unknown = asset.alternateVehicle;
  if (
    typeof relation !== "object" ||
    relation === null ||
    Array.isArray(relation)
  ) {
    return "A relação do veículo alternativo é inválida.";
  }
  const candidate = relation as Record<string, unknown>;
  const relationKeys = Object.keys(candidate);
  if (
    relationKeys.length !== 2 ||
    !relationKeys.includes("baseVehicleAssetId") ||
    !relationKeys.includes("fullPointCost")
  ) {
    return "A relação do veículo alternativo contém campos inválidos.";
  }
  const baseVehicleAssetId = candidate.baseVehicleAssetId;
  const fullPointCost = candidate.fullPointCost;
  if (
    typeof baseVehicleAssetId !== "string" ||
    baseVehicleAssetId.trim() === "" ||
    !Number.isInteger(fullPointCost) ||
    (fullPointCost as number) < 0
  ) {
    return "Informe um veículo-base e seu custo normal inteiro e não negativo.";
  }
  if (!isEquipmentVehicle(asset)) {
    return "Um veículo alternativo precisa ser um veículo de Equipment.";
  }
  if (asset.pointCost !== 1) {
    return "Cada veículo alternativo deve custar exatamente 1 ponto de Equipment.";
  }
  if (asset.id === baseVehicleAssetId) {
    return "Um veículo não pode ser alternativo a si mesmo.";
  }

  const baseVehicle = assets.find(
    (candidateAsset) => candidateAsset.id === baseVehicleAssetId,
  );
  if (!isEquipmentVehicle(baseVehicle)) {
    return "O veículo-base precisa existir na mesma ficha e ter perfil de veículo de Equipment.";
  }
  if (hasAlternateMetadata(baseVehicle)) {
    return "O veículo-base não pode ser outro veículo alternativo.";
  }
  if (!Number.isInteger(baseVehicle.pointCost) || baseVehicle.pointCost < 0) {
    return "O custo do veículo-base precisa ser um inteiro não negativo.";
  }
  if ((fullPointCost as number) > baseVehicle.pointCost) {
    return "O custo normal do veículo alternativo não pode superar o custo do veículo-base.";
  }

  return undefined;
}

export function getAlternateVehicleGroup(
  assets: readonly CharacterAsset[],
  assetId: string,
): AlternateVehicleGroup | undefined {
  if (new Set(assets.map((asset) => asset.id)).size !== assets.length) {
    return undefined;
  }
  const selected = assets.find((asset) => asset.id === assetId);
  if (!isEquipmentVehicle(selected)) return undefined;

  const baseVehicle = selected.alternateVehicle
    ? assets.find(
        (asset) => asset.id === selected.alternateVehicle?.baseVehicleAssetId,
      )
    : selected;
  if (!isEquipmentVehicle(baseVehicle)) return undefined;
  if (hasAlternateMetadata(baseVehicle)) return undefined;

  const alternates = assets.filter(
    (asset) => asset.alternateVehicle?.baseVehicleAssetId === baseVehicle.id,
  );
  if (alternates.length === 0) return undefined;
  if (
    alternates.some(
      (asset) => getAlternateVehicleViolation(asset, assets) !== undefined,
    )
  ) {
    return undefined;
  }

  return { baseVehicle, vehicles: [baseVehicle, ...alternates] };
}

export function isAlternateVehicleGroupMember(
  assets: readonly CharacterAsset[],
  assetId: string,
): boolean {
  return getAlternateVehicleGroup(assets, assetId) !== undefined;
}


/** Reject newly invalid dependents of this base without blocking pre-existing
 * legacy errors unrelated to the edit. */
export function getNewDependentAlternateVehicleViolation(
  before: readonly CharacterAsset[],
  after: readonly CharacterAsset[],
  baseAssetId: string,
): string | undefined {
  for (const asset of after) {
    if (asset.alternateVehicle?.baseVehicleAssetId !== baseAssetId) continue;
    const issue = getAlternateVehicleViolation(asset, after);
    if (issue === undefined) continue;
    const previous = before.find(({ id }) => id === asset.id);
    if (previous?.alternateVehicle?.baseVehicleAssetId !== baseAssetId ||
        getAlternateVehicleViolation(previous, before) !== issue) return issue;
  }
}
