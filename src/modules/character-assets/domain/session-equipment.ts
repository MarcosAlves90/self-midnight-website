import type { CharacterAsset } from "./types";
import type { SessionState } from "../../session-state";
import { getEquipmentEffectiveCondition } from "../../equipment-lifecycle/domain/equipment-lifecycle";
import { getSessionEquipmentPreset } from "./session-equipment-presets";
import { type EquipmentCapability, resolveEquipmentCapability } from "./operational-equipment-capability";
export {
  getSessionEquipmentPreset, SESSION_EQUIPMENT_IDS, SESSION_EQUIPMENT_PRESETS,
  type SessionEquipmentPreset,
} from "./session-equipment-presets";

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
  equippedShieldId?: string;
  readyRepairToolId?: string;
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

export function getSessionEquipmentCapability(
  session: SessionState | undefined, participantId: string, asset: CharacterAsset,
): EquipmentCapability {
  const capability = resolveEquipmentCapability(asset);
  if (capability.status === "assisted" || getSessionEquipmentPreset(asset)) return capability;
  const participant = session && Object.hasOwn(session.participants, participantId)
    ? session.participants[participantId] : undefined;
  return participant && Object.hasOwn(participant, "equipmentBudgetVerified") && participant.equipmentBudgetVerified === true
    ? capability : { status: "assisted", reason: "unverified-budget" };
}

export function listUsableSessionWeapons(
  session: SessionState,
  participantId: string,
): readonly CharacterAsset[] {
  const row = Object.hasOwn(session.participants, participantId) ? session.participants[participantId] : undefined;
  if (!row || row.kind === "object") return [];
  return (row.equipmentAssets ?? []).filter(
    (asset) => {
      const capability = getSessionEquipmentCapability(session, participantId, asset);
      if (!uniqueAsset(row.equipmentAssets, asset.id)) return false;
      return capability.status === "certified" && capability.kind === "damage" &&
      (row.sessionEquipment?.readyWeaponIds?.includes(asset.id) ||
        row.onHandAssetIds?.includes(asset.id)) &&
      !row.sessionEquipment?.depletedWeaponIds?.includes(asset.id) &&
      !row.sessionEquipment?.stowedWeaponIds?.includes(asset.id) &&
      isOperationalGearIntact(session, participantId, asset.id);
    },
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
    (asset) => {
      const capability = getSessionEquipmentCapability(session, participantId, asset);
      if (!uniqueAsset(participant.equipmentAssets, asset.id)) return false;
      return capability.status === "certified" && capability.kind === "damage" &&
      gear?.stowedWeaponIds?.includes(asset.id) &&
      !gear.readyWeaponIds?.includes(asset.id) &&
      isOperationalGearIntact(session, participantId, asset.id);
    },
  );
}

function uniqueAsset(assets: readonly CharacterAsset[] | undefined, id: string) {
  const matches = assets?.filter((asset) => asset.id === id);
  return matches?.length === 1 ? matches[0] : undefined;
}

type OperationalSlot = "equippedArmorId" | "equippedShieldId" | "readyRepairToolId";
function findEquipped(
  session: SessionState | undefined, participantId: string | undefined, slot: OperationalSlot,
) {
  if (!session || participantId === undefined || !Object.hasOwn(session.participants, participantId)) return;
  const row = session.participants[participantId];
  const id = row?.sessionEquipment?.[slot];
  if (!row || !id || row.kind === "object" || !isOperationalGearIntact(session, participantId, id)) return;
  const asset = uniqueAsset(row.equipmentAssets, id);
  if (!asset) return;
  const capability = getSessionEquipmentCapability(session, participantId, asset);
  if (capability.status === "certified") return { asset, capability };
}

export function getEquippedSessionProtection(session: SessionState | undefined, participantId: string | undefined) {
  const item = findEquipped(session, participantId, "equippedArmorId");
  if (item?.capability.kind === "protection") return { asset: item.asset, ...item.capability };
}

export function getSessionArmorRank(session: SessionState | undefined, participantId: string | undefined): number {
  return getEquippedSessionProtection(session, participantId)?.rank ?? 0;
}

export function getEquippedSessionShield(session: SessionState | undefined, participantId: string | undefined) {
  const item = findEquipped(session, participantId, "equippedShieldId");
  if (item?.capability.kind === "active-defense") return { asset: item.asset, ...item.capability };
}

export function getReadySessionRepairTool(session: SessionState | undefined, participantId: string | undefined) {
  const item = findEquipped(session, participantId, "readyRepairToolId");
  if (item?.capability.kind === "repair-assistance") return { asset: item.asset, ...item.capability };
}

export class SessionEquipmentRejected extends Error {}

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
    throw new SessionEquipmentRejected("Participante de equipamento inválido.");
  const asset = uniqueAsset(participant.equipmentAssets, assetId);
  const capability = asset && getSessionEquipmentCapability(session, participantId, asset);
  if (capability?.status === "assisted" && capability.reason === "unverified-budget")
    throw new SessionEquipmentRejected("O orçamento de PE não foi confirmado; este equipamento é assistido.");
  if (!capability || capability.status !== "certified")
    throw new SessionEquipmentRejected(
      "Equipamento operacional não consta no registro do participante.",
    );
  if (!["ready", "put-away", "out-of-ammo", "resupply"].includes(mode))
    throw new SessionEquipmentRejected("Operação de equipamento inválida.");
  const current = participant.sessionEquipment ?? {};
  const weapon = capability.kind === "damage";
  if ((mode === "out-of-ammo" || mode === "resupply") &&
      !(capability.kind === "damage" && capability.tracksNarrativeDepletion)) {
    throw new SessionEquipmentRejected("Apenas arma com munição admite esta operação.");
  }
  if (
    mode === "ready" &&
    !isOperationalGearIntact(session, participantId, assetId)
  ) {
    throw new SessionEquipmentRejected("Equipamento indisponível até reparo ou recuperação.");
  }
  if (!weapon) {
    const next = { ...current };
    const slot = capability.kind === "active-defense" ? "equippedShieldId"
      : capability.kind === "repair-assistance" ? "readyRepairToolId" : "equippedArmorId";
    if (mode === "ready") next[slot] = assetId;
    if (mode === "put-away" && next[slot] === assetId) delete next[slot];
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
