import { readAlternateEquipmentGroup } from "./alternate-equipment";
import type { CharacterAsset } from "./types";
import type { SessionState } from "../../session-state";
import { getEquipmentEffectiveCondition, getEquipmentEffectiveDamage } from "../../equipment-lifecycle/domain/equipment-lifecycle";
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

type EffectiveGearDamage =
  | { kind: "intact"; penalty: 0 }
  | { kind: "check-penalty"; penalty: number }
  | { kind: "unavailable"; condition: "damaged" | "lost" | "destroyed" };

/** An effective feature loss disables the bounded capability. A typed check
 * penalty can still be used by actions that actually make a check. */
function readEffectiveGearDamage(session: SessionState, participantId: string, assetId: string): EffectiveGearDamage {
  const lifecycle = session.equipmentLifecycle?.[participantId];
  if (!lifecycle) return { kind: "intact", penalty: 0 };
  const assets = Object.hasOwn(session.participants, participantId)
    ? session.participants[participantId].equipmentAssets : undefined;
  const membership = uniqueAsset(assets, assetId)?.alternateEquipment;
  const modes = assets && membership?.kind === "item-modes"
    ? readAlternateEquipmentGroup(assets, membership.groupId) : undefined;
  const ids = modes?.members.map(({ assetId: id }) => id) ?? [assetId];
  let penalty = 0;
  for (const id of ids) {
    const condition = getEquipmentEffectiveCondition(lifecycle, participantId, id);
    if (condition === "intact") continue;
    if (condition !== "damaged") return { kind: "unavailable", condition };
    const damage = getEquipmentEffectiveDamage(lifecycle, participantId, id);
    if (damage.lostFeatureCount !== 0 || !Number.isSafeInteger(damage.circumstancePenalty) ||
        damage.circumstancePenalty <= 0) return { kind: "unavailable", condition };
    penalty += damage.circumstancePenalty;
  }
  if (!Number.isSafeInteger(penalty)) return { kind: "unavailable", condition: "damaged" };
  return penalty ? { kind: "check-penalty", penalty: -penalty } : { kind: "intact", penalty: 0 };
}

/** Passive equipment cannot invent a check on which to apply a penalty. */
export function isOperationalGearIntact(session: SessionState, participantId: string, assetId: string): boolean {
  return readEffectiveGearDamage(session, participantId, assetId).kind === "intact";
}

export function getEquipmentAttackPenalty(session: SessionState, participantId: string, assetId: string) {
  const damage = readEffectiveGearDamage(session, participantId, assetId);
  return damage.kind === "unavailable" ? undefined : damage.penalty;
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

export interface SessionEquipmentAvailability {
  status: "not-acquired" | "assisted" | "acquired" | "on-hand" | "ready" | "stowed" | "inactive-alternate" | "depleted" | "unavailable";
  scope: "inventory" | "scene";
  attackPenalty?: number;
}

export function getSessionEquipmentAvailability(
  session: SessionState, participantId: string, assetId: string,
): SessionEquipmentAvailability {
  const row = Object.hasOwn(session.participants, participantId) ? session.participants[participantId] : undefined;
  const asset = uniqueAsset(row?.equipmentAssets, assetId);
  if (!row || !asset || row.kind === "object") return { status: "not-acquired", scope: "inventory" };
  const gear = row.sessionEquipment;
  const onHand = row.onHandAssetIds?.includes(assetId) === true;
  const capability = getSessionEquipmentCapability(session, participantId, asset);
  const damage = readEffectiveGearDamage(session, participantId, assetId);
  if (damage.kind === "unavailable" || (damage.kind === "check-penalty" &&
      (capability.status !== "certified" || capability.kind !== "damage")))
    return { status: "unavailable", scope: "scene" };
  if (capability.status !== "certified") return { status: "assisted", scope: onHand ? "scene" : "inventory" };
  if (!isActiveSessionEquipmentOption(gear, asset)) return { status: "inactive-alternate", scope: "scene" };
  if (capability.kind === "damage") {
    if (gear?.depletedWeaponIds?.includes(assetId)) return { status: "depleted", scope: "scene" };
    if (gear?.stowedWeaponIds?.includes(assetId)) return { status: "stowed", scope: "scene" };
    if (gear?.readyWeaponIds?.includes(assetId))
      return { status: "ready", scope: "scene", attackPenalty: damage.penalty };
    if (onHand) return { status: "on-hand", scope: "scene", attackPenalty: damage.penalty };
  } else {
    const ready = capability.kind === "protection" ? gear?.equippedArmorId :
      capability.kind === "active-defense" ? gear?.equippedShieldId : gear?.readyRepairToolId;
    if (ready === assetId) return { status: "ready", scope: "scene" };
  }
  return onHand ? { status: "on-hand", scope: "scene" } : { status: "acquired", scope: "inventory" };
}

export function listUsableSessionWeapons(
  session: SessionState,
  participantId: string,
): readonly CharacterAsset[] {
  const row = Object.hasOwn(session.participants, participantId) ? session.participants[participantId] : undefined;
  if (!row || row.kind === "object") return [];
  return (row.equipmentAssets ?? []).filter(({ id }) => {
    const availability = getSessionEquipmentAvailability(session, participantId, id);
    return (availability.status === "ready" || availability.status === "on-hand") &&
      availability.attackPenalty !== undefined;
  });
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
          getSessionEquipmentAvailability(session, participantId, assetId).status === "unavailable" ||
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
      getEquipmentAttackPenalty(session, participantId, asset.id) !== undefined;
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
    (weapon ? getEquipmentAttackPenalty(session, participantId, assetId) === undefined
      : !isOperationalGearIntact(session, participantId, assetId))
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
