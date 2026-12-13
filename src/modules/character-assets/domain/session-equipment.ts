import { readAlternateEquipmentGroup } from "./alternate-equipment";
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
  alternateChoices?: readonly { groupId: string; activeAssetId?: string; lastSwitchTurnKey?: string }[];
}

/** Broken or missing gear cannot supply an effect. Repairs use the existing equipment lifecycle. */
export function isOperationalGearIntact(
  session: SessionState,
  participantId: string,
  assetId: string,
): boolean {
  const lifecycle = session.equipmentLifecycle?.[participantId];
  if (!lifecycle) return true;
  if (getEquipmentEffectiveCondition(lifecycle, participantId, assetId) !== "intact") return false;
  const assets = Object.hasOwn(session.participants, participantId)
    ? session.participants[participantId].equipmentAssets : undefined;
  const membership = uniqueAsset(assets, assetId)?.alternateEquipment;
  if (!assets || membership?.kind !== "item-modes") return true;
  // Several modes of a single object share availability. Independent items in
  // a utility belt do not inherit each other's damage.
  return readAlternateEquipmentGroup(assets, membership.groupId)?.members.every(({ assetId: modeId }) =>
    getEquipmentEffectiveCondition(lifecycle, participantId, modeId) === "intact",
  ) === true;
}

export function getSessionEquipmentCapability(
  session: SessionState | undefined, participantId: string, asset: CharacterAsset,
): EquipmentCapability {
  const capability = resolveEquipmentCapability(asset);
  if (capability.status === "assisted") return capability;
  const participant = session && Object.hasOwn(session.participants, participantId)
    ? session.participants[participantId] : undefined;
  const grouped = Object.hasOwn(asset, "alternateEquipment");
  if (grouped && (!asset.alternateEquipment || !participant?.equipmentAssets ||
      !Array.isArray(participant.verifiedAlternateEquipmentGroupIds) ||
      !participant.verifiedAlternateEquipmentGroupIds.includes(asset.alternateEquipment.groupId) ||
      !readAlternateEquipmentGroup(participant.equipmentAssets, asset.alternateEquipment.groupId)
        ?.members.some(({ assetId }) => assetId === asset.id)))
    return { status: "assisted", reason: "invalid-alternate-group" };
  if (!grouped && getSessionEquipmentPreset(asset)) return capability;
  return participant && Object.hasOwn(participant, "equipmentBudgetVerified") && participant.equipmentBudgetVerified === true
    ? capability : { status: "assisted", reason: "unverified-budget" };
}

export function isActiveSessionEquipmentOption(
  state: SessionEquipmentState | undefined, asset: CharacterAsset,
): boolean {
  if (!Object.hasOwn(asset, "alternateEquipment")) return true;
  const groupId = asset.alternateEquipment?.groupId;
  return !!groupId && state?.alternateChoices?.some(
    (choice) => choice.groupId === groupId && choice.activeAssetId === asset.id,
  ) === true;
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
      if (!uniqueAsset(row.equipmentAssets, asset.id) || !isActiveSessionEquipmentOption(row.sessionEquipment, asset)) return false;
      return capability.status === "certified" && capability.kind === "damage" &&
      (row.sessionEquipment?.readyWeaponIds?.includes(asset.id) ||
        row.onHandAssetIds?.includes(asset.id)) &&
      !row.sessionEquipment?.depletedWeaponIds?.includes(asset.id) &&
      !row.sessionEquipment?.stowedWeaponIds?.includes(asset.id) &&
      isOperationalGearIntact(session, participantId, asset.id);
    },
  );
}

export function listSwitchableSessionEquipment(
  session: SessionState, participantId: string, turnKey: string,
): readonly { assetId: string; name: string; groupLabel: string }[] {
  const row = Object.hasOwn(session.participants, participantId) ? session.participants[participantId] : undefined;
  const assets = row?.equipmentAssets;
  if (!assets || row.kind === "object") return [];
  return (row.sessionEquipment?.alternateChoices ?? []).flatMap((choice) => {
    if (!choice.activeAssetId || choice.lastSwitchTurnKey === turnKey) return [];
    const group = readAlternateEquipmentGroup(assets, choice.groupId);
    if (!group?.members.some(({ assetId }) => assetId === choice.activeAssetId)) return [];
    return group.members.flatMap(({ assetId }) => {
      const asset = uniqueAsset(assets, assetId);
      if (!asset || assetId === choice.activeAssetId ||
          row.sessionEquipment?.depletedWeaponIds?.includes(assetId) ||
          !isOperationalGearIntact(session, participantId, assetId) ||
          getSessionEquipmentCapability(session, participantId, asset).status !== "certified")
        return [];
      return [{ assetId, name: asset.name, groupLabel: group.label }];
    });
  });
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
      if (!uniqueAsset(participant.equipmentAssets, asset.id) || Object.hasOwn(asset, "alternateEquipment")) return false;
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
  if (!asset || !isActiveSessionEquipmentOption(row.sessionEquipment, asset)) return;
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
  switchTurnKey?: string,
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
  const current = { ...participant.sessionEquipment };
  const groupId = asset?.alternateEquipment?.groupId;
  const choice = current.alternateChoices?.find((row) => row.groupId === groupId);
  if (switchTurnKey !== undefined) {
    if (mode !== "ready" || !groupId || !choice?.activeAssetId)
      throw new SessionEquipmentRejected("Peça ao mestre para preparar o grupo antes de trocar a opção.");
    if (choice.activeAssetId === assetId || choice.lastSwitchTurnKey === switchTurnKey)
      throw new SessionEquipmentRejected("Só é possível trocar a opção uma vez por turno.");
    if (current.depletedWeaponIds?.includes(assetId))
      throw new SessionEquipmentRejected("O equipamento selecionado está sem munição.");
  }
  if (groupId && (mode === "ready" || (mode === "put-away" && choice?.activeAssetId === assetId))) {
    current.alternateChoices = [
      ...(current.alternateChoices ?? []).filter((row) => row.groupId !== groupId),
      {
        groupId,
        ...(mode === "ready" ? { activeAssetId: assetId } : {}),
        ...(switchTurnKey || choice?.lastSwitchTurnKey ? { lastSwitchTurnKey: switchTurnKey || choice?.lastSwitchTurnKey } : {}),
      },
    ];
  }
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
    if (mode === "ready") {
      const displaced = next[slot];
      if (displaced && displaced !== assetId && next.alternateChoices) {
        next.alternateChoices = next.alternateChoices.map((row) => {
          if (row.activeAssetId !== displaced) return row;
          const { activeAssetId: _retired, ...stored } = row;
          return stored;
        });
      }
      next[slot] = assetId;
    }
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
