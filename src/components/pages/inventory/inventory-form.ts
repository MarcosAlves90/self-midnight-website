import { quoteVehicleConstruction } from "@/modules/character-assets/domain/vehicle-construction";
import { parseEquipmentCatalogSource } from "@/modules/character-assets/domain/equipment-catalog";
import { getMountedAfflictionVehicleCost } from "@/modules/character-assets/domain/asset-budget";
import type {
  CharacterAsset,
  CharacterAssetKind,
  CharacterAssetOperationalProfile,
  EquipmentHeadquartersProfile,
  EquipmentHeadquartersSize,
  HeadquartersConstruction,
  EquipmentVehicleMovementMode,
  EquipmentVehicleProfile,
  EquipmentVehicleSize,
  VehicleConstruction,
} from "@/modules/character-assets";
import {
  getCharacterAssetOperationalProfileViolations,
  getVehicleSizeBaseline,
} from "@/modules/character-assets/domain/asset-budget";
import { getAlternateVehicleViolation as validateAlternateVehicle } from "@/modules/character-assets/domain/alternate-vehicles";

export { getHeadquartersSizeEquipmentCost } from "@/modules/character-assets/domain/asset-budget";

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
  passengerCapacity?: string;
  mountedAfflictionRank?: string;
  features: string;
  construction?: VehicleConstruction;
}

export interface HeadquartersProfileDraft {
  kind: "headquarters";
  size: EquipmentHeadquartersSize;
  toughness: string;
  features: string;
  construction?: HeadquartersConstruction;
}

type PreservedAssetProfile = Exclude<
  CharacterAssetOperationalProfile,
  EquipmentVehicleProfile | EquipmentHeadquartersProfile
>;

export interface AssetDraft {
  catalogSource?: CharacterAsset["catalogSource"];
  kind: CharacterAssetKind;
  name: string;
  pointCost: string;
  descriptors: string;
  notes: string;
  linkedPowerIds: string[];
  deviceRemovability?: CharacterAsset["deviceRemovability"];
  deviceIndestructible?: boolean;
  vehicleProfile?: VehicleProfileDraft | null;
  alternateVehicleBaseAssetId?: string;
  alternateVehicleFullPointCost?: string;
  headquartersProfile?: HeadquartersProfileDraft | null;
  preservedProfile?: PreservedAssetProfile;
}

export type AssetDraftErrors = Partial<
  Record<
    "name" | "pointCost" | "linkedPowerIds" | "profile" | "alternateVehicle",
    string
  >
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
    alternateVehicleBaseAssetId: "",
    alternateVehicleFullPointCost: "",
    headquartersProfile: null,
  };
}

export function validateAssetDraft(
  draft: AssetDraft,
  assets: readonly CharacterAsset[] = [],
  editingAssetId?: string,
): AssetDraftErrors {
  const errors: AssetDraftErrors = {};
  if (!draft.name.trim()) errors.name = "Informe um nome para o ativo.";

  const alternateBaseAssetId = draft.alternateVehicleBaseAssetId?.trim();
  const pointCost = alternateBaseAssetId ? 1 : Number(draft.pointCost);
  if (!Number.isInteger(pointCost) || pointCost < 0) {
    errors.pointCost = "Informe um custo inteiro não negativo.";
  }
  if (alternateBaseAssetId && !draft.vehicleProfile?.construction && !draft.alternateVehicleFullPointCost?.trim()) {
    errors.alternateVehicle = "Informe o custo normal do veículo alternativo.";
  }

  if (draft.kind === "device" && draft.linkedPowerIds.length === 0) {
    errors.linkedPowerIds = "Selecione ao menos um poder para o dispositivo.";
  }

  const profile = draft.vehicleProfile
    ? buildVehicleProfile(draft.vehicleProfile)
    : draft.headquartersProfile
      ? buildHeadquartersProfile(draft.headquartersProfile)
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

  const candidate = createCharacterAssetFromDraft(
    draft,
    editingAssetId ?? "inventory-draft",
  );
  const assetsWithCandidate = [
    ...assets.filter((asset) => asset.id !== editingAssetId),
    candidate,
  ];
  if (
    candidate.profile?.kind === "vehicle" &&
    candidate.profile.mountedAfflictionRank !== undefined
  ) {
    const minimum = getMountedAfflictionVehicleCost(candidate.profile);
    if (
      minimum === undefined ||
      candidate.alternateVehicle ||
      candidate.pointCost < minimum
    ) {
      errors.profile =
        minimum !== undefined && !candidate.alternateVehicle
          ? `Aflição montada requer pelo menos ${minimum} pontos de equipamento no total.`
          : "Aflição montada só pode ser instalada em veículo terrestre sem extras e não alternativo.";
    }
  }
  const alternateViolation = validateAlternateVehicle(
    candidate,
    assetsWithCandidate,
  );
  if (alternateViolation !== undefined) {
    errors.alternateVehicle = alternateViolation;
  }
  const dependentAlternateViolation = assetsWithCandidate
    .filter(
      (asset) => asset.alternateVehicle?.baseVehicleAssetId === candidate.id,
    )
    .map((asset) => validateAlternateVehicle(asset, assetsWithCandidate))
    .find((violation) => violation !== undefined);
  if (dependentAlternateViolation !== undefined) {
    errors.alternateVehicle = dependentAlternateViolation;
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
    : draft.headquartersProfile
      ? buildHeadquartersProfile(draft.headquartersProfile)
      : draft.preservedProfile;
  const alternateBaseAssetId = draft.alternateVehicleBaseAssetId?.trim();
  const construction = quoteVehicleConstruction(profile);
  const alternateFullPointCost = construction.status === "priced"
    ? construction.points : Number(draft.alternateVehicleFullPointCost);

  return {
    id,
    name: draft.name.trim(),
    kind: draft.kind,
    pointCost: alternateBaseAssetId ? 1 : Number(draft.pointCost),
    ...(draft.catalogSource ? { catalogSource: { ...draft.catalogSource } } : {}),
    ...(descriptors.length > 0 ? { descriptors } : {}),
    ...(notes ? { notes } : {}),
    ...(draft.kind === "device"
      ? {
          linkedPowerIds: uniqueNonEmpty(draft.linkedPowerIds),
          ...(draft.deviceRemovability === undefined
            ? {}
            : { deviceRemovability: draft.deviceRemovability }),
          ...(draft.deviceIndestructible === undefined
            ? {}
            : { deviceIndestructible: draft.deviceIndestructible }),
        }
      : {}),
    ...(profile !== undefined ? { profile } : {}),
    ...(alternateBaseAssetId
      ? {
          alternateVehicle: {
            baseVehicleAssetId: alternateBaseAssetId,
            fullPointCost: alternateFullPointCost,
          },
        }
      : {}),
  };
}

export function assetToDraft(asset: CharacterAsset): AssetDraft {
  const source = parseEquipmentCatalogSource(asset.catalogSource);
  const vehicleProfile =
    asset.profile?.kind === "vehicle"
      ? vehicleProfileToDraft(asset.profile)
      : null;
  const headquartersProfile =
    asset.profile?.kind === "headquarters"
      ? headquartersProfileToDraft(asset.profile)
      : null;
  const preservedProfile =
    asset.profile !== undefined &&
    asset.profile.kind !== "vehicle" &&
    asset.profile.kind !== "headquarters"
      ? asset.profile
      : undefined;

  return {
    kind: asset.kind,
    name: asset.name,
    pointCost: String(asset.pointCost),
    ...(source ? { catalogSource: source } : {}),
    alternateVehicleBaseAssetId:
      asset.alternateVehicle?.baseVehicleAssetId ?? "",
    alternateVehicleFullPointCost:
      asset.alternateVehicle === undefined
        ? ""
        : String(asset.alternateVehicle.fullPointCost),
    descriptors: asset.descriptors?.join(", ") ?? "",
    notes: asset.notes ?? "",
    linkedPowerIds: [...(asset.linkedPowerIds ?? [])],
    ...(asset.deviceRemovability === undefined
      ? {}
      : { deviceRemovability: asset.deviceRemovability }),
    ...(asset.deviceIndestructible === undefined
      ? {}
      : { deviceIndestructible: asset.deviceIndestructible }),
    vehicleProfile,
    headquartersProfile,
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
    passengerCapacity: "",
    features: "",
  };
}

export function createStructuredVehicleProfileDraft(
  sample: "ground" | "amphibious" | "air" = "ground",
): VehicleProfileDraft {
  const base = createEmptyVehicleProfileDraft();
  return {
    ...base,
    speed: sample === "air" ? [{ mode: "air", effectId: "voo", rank: "4" }]
      : sample === "amphibious" ? [
        { mode: "ground", effectId: "velocidade", rank: "5" },
        { mode: "water", effectId: "natacao", rank: "4" },
      ] : [{ mode: "ground", effectId: "velocidade", rank: "1" }],
    construction: { version: 1, movementBilling: "alternate", features: [] },
  };
}

export function createEmptyHeadquartersProfileDraft(
  size: EquipmentHeadquartersSize = "small",
): HeadquartersProfileDraft {
  return {
    kind: "headquarters",
    size,
    toughness: "6",
    features: "",
  };
}

export function createStructuredHeadquartersDraft(
  sample: "compact" | "team" = "compact",
): HeadquartersProfileDraft {
  return sample === "team" ? {
    kind: "headquarters", size: "medium", toughness: "10", features: "",
    construction: { version: 1, facilities: [{ id: "communications" },
      { id: "computer" }, { id: "library" }, { id: "living-space" }] },
  } : { ...createEmptyHeadquartersProfileDraft(),
    construction: { version: 1, facilities: [] } };
}

export function buildVehicleProfile(
  draft: VehicleProfileDraft,
): EquipmentVehicleProfile {
  const features = uniqueNonEmpty(
    draft.features.split(",").map((feature) => feature.trim()),
  );

  const rank = (value: string) => draft.construction && !value.trim() ? Number.NaN : Number(value);
  return {
    kind: "vehicle",
    size: draft.size,
    ...(draft.construction ? { construction: structuredClone(draft.construction) } : {}),
    strength: rank(draft.strength),
    speed: draft.speed.map((movement) => ({
      mode: movement.mode,
      effectId: movement.effectId.trim(),
      rank: rank(movement.rank),
    })),
    defense: rank(draft.defense),
    toughness: rank(draft.toughness),
    ...(draft.mountedAfflictionRank?.trim()
      ? { mountedAfflictionRank: Number(draft.mountedAfflictionRank) }
      : {}),
    ...(draft.passengerCapacity?.trim()
      ? { passengerCapacity: Number(draft.passengerCapacity) }
      : {}),
    ...(features.length > 0 ? { features } : {}),
  };
}

export function buildHeadquartersProfile(
  draft: HeadquartersProfileDraft,
): EquipmentHeadquartersProfile {
  const features = uniqueNonEmpty(
    draft.features.split(",").map((feature) => feature.trim()),
  );

  return {
    kind: "headquarters",
    size: draft.size,
    toughness: Number(draft.toughness),
    ...(draft.construction ? { construction: structuredClone(draft.construction) } : {}),
    ...(features.length > 0 ? { features } : {}),
  };
}

export function vehicleProfileToDraft(
  profile: EquipmentVehicleProfile,
): VehicleProfileDraft {
  return {
    kind: "vehicle",
    size: profile.size,
    ...(profile.construction ? { construction: structuredClone(profile.construction) } : {}),
    strength: String(profile.strength),
    speed: profile.speed.map((movement) => ({
      mode: movement.mode,
      effectId: movement.effectId,
      rank: String(movement.rank),
    })),
    defense: String(profile.defense),
    toughness: String(profile.toughness),
    ...(profile.mountedAfflictionRank === undefined
      ? {}
      : {
          mountedAfflictionRank: String(profile.mountedAfflictionRank),
        }),
    passengerCapacity:
      profile.passengerCapacity === undefined
        ? ""
        : String(profile.passengerCapacity),
    features: profile.features?.join(", ") ?? "",
  };
}

export function headquartersProfileToDraft(
  profile: EquipmentHeadquartersProfile,
): HeadquartersProfileDraft {
  return {
    kind: "headquarters",
    size: profile.size,
    toughness: String(profile.toughness),
    ...(profile.construction ? { construction: structuredClone(profile.construction) } : {}),
    features: profile.features?.join(", ") ?? "",
  };
}

function uniqueNonEmpty(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}
