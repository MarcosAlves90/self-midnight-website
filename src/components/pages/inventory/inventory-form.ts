import type {
  CharacterAsset,
  CharacterAssetKind,
  CharacterAssetOperationalProfile,
  EquipmentVehicleMovementMode,
  EquipmentVehicleProfile,
  EquipmentVehicleSize,
} from "@/modules/character-assets";
import {
  getCharacterAssetOperationalProfileViolations,
  getVehicleSizeBaseline,
} from "@/modules/character-assets/domain/asset-budget";

export interface VehicleMovementDraft {
  mode: EquipmentVehicleMovementMode;
  effectId: string;
  rank: string;
}

export interface VehicleProfileDraft {
  kind: "vehicle";
  size: EquipmentVehicleSize;
  strength: string;
  speed: VehicleMovementDraft[];
  defense: string;
  toughness: string;
  features: string;
}

type PreservedAssetProfile = Exclude<
  CharacterAssetOperationalProfile,
  EquipmentVehicleProfile
>;

export interface AssetDraft {
  kind: CharacterAssetKind;
  name: string;
  pointCost: string;
  descriptors: string;
  notes: string;
  linkedPowerIds: string[];
  vehicleProfile?: VehicleProfileDraft | null;
  preservedProfile?: PreservedAssetProfile;
}

export type AssetDraftErrors = Partial<
  Record<"name" | "pointCost" | "linkedPowerIds" | "profile", string>
>;

export function createEmptyAssetDraft(
  kind: CharacterAssetKind = "equipment",
): AssetDraft {
  return {
    kind,
    name: "",
    pointCost: "0",
    descriptors: "",
    notes: "",
    linkedPowerIds: [],
    vehicleProfile: null,
  };
}

export function validateAssetDraft(draft: AssetDraft): AssetDraftErrors {
  const errors: AssetDraftErrors = {};
  if (!draft.name.trim()) errors.name = "Informe um nome para o ativo.";

  const pointCost = Number(draft.pointCost);
  if (!Number.isInteger(pointCost) || pointCost < 0) {
    errors.pointCost = "Informe um custo inteiro não negativo.";
  }

  if (draft.kind === "device" && draft.linkedPowerIds.length === 0) {
    errors.linkedPowerIds = "Selecione ao menos um poder para o dispositivo.";
  }

  const profile = draft.vehicleProfile
    ? buildVehicleProfile(draft.vehicleProfile)
    : draft.preservedProfile;
  if (profile !== undefined) {
    const violations = getCharacterAssetOperationalProfileViolations(
      { kind: draft.kind, profile },
      "asset",
    );
    if (violations.length > 0) {
      errors.profile = violations[0].message;
    }
  }

  return errors;
}

export function createCharacterAssetFromDraft(
  draft: AssetDraft,
  id: string,
): CharacterAsset {
  const descriptors = uniqueNonEmpty(
    draft.descriptors.split(",").map((descriptor) => descriptor.trim()),
  );
  const notes = draft.notes.trim();
  const profile = draft.vehicleProfile
    ? buildVehicleProfile(draft.vehicleProfile)
    : draft.preservedProfile;

  return {
    id,
    name: draft.name.trim(),
    kind: draft.kind,
    pointCost: Number(draft.pointCost),
    ...(descriptors.length > 0 ? { descriptors } : {}),
    ...(notes ? { notes } : {}),
    ...(draft.kind === "device"
      ? { linkedPowerIds: uniqueNonEmpty(draft.linkedPowerIds) }
      : {}),
    ...(profile !== undefined ? { profile } : {}),
  };
}

export function assetToDraft(asset: CharacterAsset): AssetDraft {
  const vehicleProfile =
    asset.profile?.kind === "vehicle"
      ? vehicleProfileToDraft(asset.profile)
      : null;
  const preservedProfile =
    asset.profile !== undefined && asset.profile.kind !== "vehicle"
      ? asset.profile
      : undefined;

  return {
    kind: asset.kind,
    name: asset.name,
    pointCost: String(asset.pointCost),
    descriptors: asset.descriptors?.join(", ") ?? "",
    notes: asset.notes ?? "",
    linkedPowerIds: [...(asset.linkedPowerIds ?? [])],
    vehicleProfile,
    ...(preservedProfile !== undefined ? { preservedProfile } : {}),
  };
}

export function createEmptyVehicleProfileDraft(
  size: EquipmentVehicleSize = "medium",
): VehicleProfileDraft {
  const baseline = getVehicleSizeBaseline(size);
  return {
    kind: "vehicle",
    size,
    strength: String(baseline.strength),
    speed: [{ mode: "ground", effectId: "", rank: "0" }],
    defense: String(baseline.defense),
    toughness: String(baseline.toughness),
    features: "",
  };
}

function buildVehicleProfile(
  draft: VehicleProfileDraft,
): EquipmentVehicleProfile {
  const features = uniqueNonEmpty(
    draft.features.split(",").map((feature) => feature.trim()),
  );

  return {
    kind: "vehicle",
    size: draft.size,
    strength: Number(draft.strength),
    speed: draft.speed.map((movement) => ({
      mode: movement.mode,
      effectId: movement.effectId.trim(),
      rank: Number(movement.rank),
    })),
    defense: Number(draft.defense),
    toughness: Number(draft.toughness),
    ...(features.length > 0 ? { features } : {}),
  };
}

function vehicleProfileToDraft(
  profile: EquipmentVehicleProfile,
): VehicleProfileDraft {
  return {
    kind: "vehicle",
    size: profile.size,
    strength: String(profile.strength),
    speed: profile.speed.map((movement) => ({
      mode: movement.mode,
      effectId: movement.effectId,
      rank: String(movement.rank),
    })),
    defense: String(profile.defense),
    toughness: String(profile.toughness),
    features: profile.features?.join(", ") ?? "",
  };
}

function uniqueNonEmpty(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}
