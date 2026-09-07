import type {
  CharacterAsset,
  CharacterAssetKind,
} from "@/modules/character-assets";

export interface AssetDraft {
  kind: CharacterAssetKind;
  name: string;
  pointCost: string;
  descriptors: string;
  notes: string;
  linkedPowerIds: string[];
}

export type AssetDraftErrors = Partial<
  Record<"name" | "pointCost" | "linkedPowerIds", string>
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
  };
}

export function assetToDraft(asset: CharacterAsset): AssetDraft {
  return {
    kind: asset.kind,
    name: asset.name,
    pointCost: String(asset.pointCost),
    descriptors: asset.descriptors?.join(", ") ?? "",
    notes: asset.notes ?? "",
    linkedPowerIds: [...(asset.linkedPowerIds ?? [])],
  };
}

function uniqueNonEmpty(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}
