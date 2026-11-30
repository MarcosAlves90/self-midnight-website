import type {
  CharacterAsset,
  EquipmentWeaponProfile,
  EquipmentArmorProfile,
} from "./types";
import type { SessionState } from "../../session-state";
import { getEquipmentEffectiveCondition } from "../../equipment-lifecycle/domain/equipment-lifecycle";

export type SessionEquipmentPreset = "light-pistol" | "leather" | "chain-mail";

export const SESSION_EQUIPMENT_IDS = [
  "light-pistol",
  "leather",
  "chain-mail",
] as const;

interface Preset {
  label: string;
  pointCost: number;
  profile: EquipmentWeaponProfile | EquipmentArmorProfile;
}

export const SESSION_EQUIPMENT_PRESETS: Readonly<
  Record<SessionEquipmentPreset, Preset>
> = {
  "light-pistol": {
    label: "Pistola leve",
    pointCost: 6,
    profile: {
      kind: "weapon",
      category: "ranged",
      effect: { effectId: "dano", rank: 3 },
      criticalRange: 20,
      sessionPreset: "light-pistol",
    },
  },
  leather: {
    label: "Armadura de couro",
    pointCost: 1,
    profile: {
      kind: "armor",
      category: "archaic",
      protectionRank: 1,
      sessionPreset: "leather",
    },
  },
  "chain-mail": {
    label: "Cota de malha",
    pointCost: 3,
    profile: {
      kind: "armor",
      category: "archaic",
      protectionRank: 3,
      sessionPreset: "chain-mail",
    },
  },
};

export type SessionEquipmentMode =
  | "ready"
  | "put-away"
  | "out-of-ammo"
  | "resupply";

export interface SessionEquipmentState {
  readyWeaponIds?: readonly string[];
  stowedWeaponIds?: readonly string[];
  depletedWeaponIds?: readonly string[];
  equippedArmorId?: string;
}

export function getSessionEquipmentPreset(
  asset: CharacterAsset,
): SessionEquipmentPreset | undefined {
  if (asset.kind !== "equipment") return;
  const p = asset.profile;
  if (
    p?.kind === "weapon" &&
    p.sessionPreset === "light-pistol" &&
    asset.pointCost === 6 &&
    p.category === "ranged" &&
    p.effect?.effectId === "dano" &&
    p.effect.rank === 3 &&
    p.effect.strengthBased !== true &&
    !p.effect.descriptors?.length &&
    p.criticalRange === 20
  )
    return p.sessionPreset;
  if (
    p?.kind === "armor" &&
    (p.sessionPreset === "leather" || p.sessionPreset === "chain-mail") &&
    p.category === "archaic" &&
    !p.limitedTo &&
    !p.impervious &&
    !p.activeDefenseBonus &&
    asset.pointCost === SESSION_EQUIPMENT_PRESETS[p.sessionPreset].pointCost &&
    p.protectionRank === asset.pointCost
  )
    return p.sessionPreset;
}

/** Broken or missing gear cannot supply an effect. Repairs use the existing equipment lifecycle. */
export function isOperationalGearIntact(
  session: SessionState,
  participantId: string,
  assetId: string,
): boolean {
  const lifecycle = session.equipmentLifecycle?.[participantId];
  return (
    !lifecycle ||
    getEquipmentEffectiveCondition(lifecycle, participantId, assetId) ===
      "intact"
  );
}

export function listUsableSessionWeapons(
  session: SessionState,
  participantId: string,
): readonly CharacterAsset[] {
  const row = session.participants[participantId];
  if (!row || row.kind === "object") return [];
  return (row.equipmentAssets ?? []).filter(
    (asset) =>
      getSessionEquipmentPreset(asset) === "light-pistol" &&
      (row.sessionEquipment?.readyWeaponIds?.includes(asset.id) ||
        row.onHandAssetIds?.includes(asset.id)) &&
      !row.sessionEquipment?.depletedWeaponIds?.includes(asset.id) &&
      !row.sessionEquipment?.stowedWeaponIds?.includes(asset.id) &&
      isOperationalGearIntact(session, participantId, asset.id),
  );
}

export function listDrawableSessionWeapons(
  session: SessionState,
  participantId: string,
): readonly CharacterAsset[] {
  const participant = Object.hasOwn(session.participants, participantId)
    ? session.participants[participantId]
    : undefined;
  if (participant?.kind !== "character") return [];
  const gear = participant.sessionEquipment;
  return (participant.equipmentAssets ?? []).filter(
    (asset) =>
      asset.profile?.kind === "weapon" &&
      getSessionEquipmentPreset(asset) !== undefined &&
      gear?.stowedWeaponIds?.includes(asset.id) &&
      !gear.readyWeaponIds?.includes(asset.id) &&
      isOperationalGearIntact(session, participantId, asset.id),
  );
}

export function getSessionArmorRank(
  session: SessionState | undefined,
  participantId: string | undefined,
): number {
  if (!session || participantId === undefined) return 0;
  const row = session.participants[participantId];
  const id = row?.sessionEquipment?.equippedArmorId;
  if (
    !row ||
    !id ||
    row.kind === "object" ||
    !isOperationalGearIntact(session, participantId, id)
  )
    return 0;
  const asset = row.equipmentAssets?.find((item) => item.id === id);
  if (asset?.profile?.kind !== "armor" || !getSessionEquipmentPreset(asset))
    return 0;
  return asset.profile.protectionRank ?? 0;
}

export function adjudicateSessionEquipment(
  session: SessionState,
  participantId: string,
  assetId: string,
  mode: SessionEquipmentMode,
): SessionEquipmentState {
  const participant = Object.hasOwn(session.participants, participantId)
    ? session.participants[participantId]
    : undefined;
  if (!participant || participant.kind === "object")
    throw new Error("Participante de equipamento inválido.");
  const asset = participant.equipmentAssets?.find(
    (candidate) => candidate.id === assetId,
  );
  const preset = asset && getSessionEquipmentPreset(asset);
  if (!asset || !preset)
    throw new Error(
      "Equipamento operacional não consta no registro do participante.",
    );
  if (!["ready", "put-away", "out-of-ammo", "resupply"].includes(mode))
    throw new Error("Operação de equipamento inválida.");
  const current = participant.sessionEquipment ?? {};
  const weapon = preset === "light-pistol";
  if ((mode === "out-of-ammo" || mode === "resupply") && !weapon) {
    throw new Error("Apenas arma com munição admite esta operação.");
  }
  if (
    mode === "ready" &&
    !isOperationalGearIntact(session, participantId, assetId)
  ) {
    throw new Error("Equipamento indisponível até reparo ou recuperação.");
  }
  if (!weapon) {
    const next = { ...current };
    if (mode === "ready") next.equippedArmorId = assetId;
    if (mode === "put-away" && next.equippedArmorId === assetId)
      delete next.equippedArmorId;
    return next;
  }
  const ready = new Set(current.readyWeaponIds ?? []);
  const depleted = new Set(current.depletedWeaponIds ?? []);
  const stowed = new Set(current.stowedWeaponIds ?? []);
  if (mode === "ready") {
    ready.add(assetId);
    stowed.delete(assetId);
  }
  if (mode === "put-away") {
    ready.delete(assetId);
    stowed.add(assetId);
  }
  if (mode === "out-of-ammo") depleted.add(assetId);
  if (mode === "resupply") depleted.delete(assetId);
  return {
    ...current,
    readyWeaponIds: [...ready],
    depletedWeaponIds: [...depleted],
    stowedWeaponIds: [...stowed],
  };
}
