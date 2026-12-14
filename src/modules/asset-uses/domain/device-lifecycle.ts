import { includeFrozenArrayMembers } from "./array-device-links";
import type { Power } from "@/modules/powers/domain/types";
import type { EncounterState } from "@/modules/encounter-state";
import type { CharacterAsset } from "@/modules/character-assets/domain/types";
import {
  applyEquipmentLifecycleEvent,
  createEquipmentLifecycleState,
  getEquipmentCondition,
  type EquipmentLifecycleState,
} from "@/modules/equipment-lifecycle";
import { getActiveDefenseCondition } from "@/modules/character-defense/domain/project-character-defenses";
import { getSessionActionRestriction } from "@/modules/session-state/domain/session-action-restriction";
import type { SessionState } from "@/modules/session-state/domain/types";

export interface SessionDeviceLifecycle {
  /** Frozen identity/links, independent of subsequent character sheet edits. */
  assets: readonly CharacterAsset[];
  lifecycle: EquipmentLifecycleState;
}

export const DEVICE_OPERATIONS = [
  "disarm-or-grab",
  "off-action-loss",
  "defeated-removal",
  "disabling-damage",
  "destroyed",
  "recover",
  "repair-or-replace",
] as const;
export type DeviceOperation = (typeof DEVICE_OPERATIONS)[number];
export interface DeviceLifecycleCommand {
  participantId: string;
  assetId: string;
  operation: DeviceOperation;
}

function snapshotDevice(asset: CharacterAsset): CharacterAsset {
  if (
    asset.kind !== "device" ||
    !asset.linkedPowerIds?.length ||
    asset.linkedPowerIds.some((id) => typeof id !== "string" || !id.trim()) ||
    new Set(asset.linkedPowerIds).size !== asset.linkedPowerIds.length
  ) {
    throw new Error("Device deve estar vinculado a poderes válidos da ficha.");
  }
  if (
    asset.deviceRemovability !== undefined &&
    asset.deviceRemovability !== "removable" &&
    asset.deviceRemovability !== "easily-removable"
  )
    throw new Error("Removibilidade do Device inválida.");
  if (
    asset.deviceIndestructible !== undefined &&
    typeof asset.deviceIndestructible !== "boolean"
  )
    throw new Error("Indestrutibilidade do Device inválida.");
  return {
    id: asset.id,
    kind: "device",
    name: asset.name,
    pointCost: asset.pointCost,
    linkedPowerIds: [...asset.linkedPowerIds],
    deviceRemovability: asset.deviceRemovability ?? "removable",
    ...(asset.deviceIndestructible === true
      ? { deviceIndestructible: true }
      : {}),
  };
}

/** Freeze a certified loan's original Device identity even if the owner
 * subsequently edits the sheet or removes the item from its inventory. */
export function freezeDeviceLifecycleSource(session: SessionState, participantId: string, device: CharacterAsset): SessionState {
  const participant = Object.hasOwn(session.participants, participantId) ? session.participants[participantId] : undefined;
  if (!participant || participant.kind !== "character") throw new Error("Participante inválido para Device.");
  const asset = snapshotDevice(device);
  const existing = participant.deviceLifecycle;
  const stored = existing?.assets.find(({ id }) => id === asset.id);
  if (stored) {
    if (stored.linkedPowerIds?.length !== asset.linkedPowerIds?.length ||
        !stored.linkedPowerIds?.every((id) => asset.linkedPowerIds?.includes(id)) ||
        (stored.deviceRemovability ?? "removable") !== asset.deviceRemovability ||
        (stored.deviceIndestructible === true) !== (asset.deviceIndestructible === true))
      throw new Error("O Device da ficha mudou desde o registro inicial da mesa.");
    return session;
  }
  return { ...session, participants: { ...session.participants, [participantId]: {
    ...participant, deviceLifecycle: {
      assets: [...(existing?.assets ?? []), asset],
      lifecycle: existing?.lifecycle ?? createEquipmentLifecycleState(),
    },
  } } };
}

export function getDeviceCondition(
  session: SessionState,
  participantId: string,
  assetId: string,
) {
  const state = session.participants[participantId]?.deviceLifecycle?.lifecycle;
  return state
    ? getEquipmentCondition(state, participantId, assetId)
    : "intact";
}

export function isSessionDevicePowerAvailable(
  session: SessionState,
  participantId: string,
  powerId: string,
): boolean {
  if (session.deviceProtectionLoans?.some((loan) => loan.lenderId === participantId &&
      loan.powerId === powerId && Object.hasOwn(session.participants, loan.borrowerId))) return false;
  const devices = session.participants[participantId]?.deviceLifecycle;
  return !devices?.assets.some(
    (asset) =>
      asset.linkedPowerIds?.includes(powerId) &&
      getDeviceCondition(session, participantId, asset.id) !== "intact",
  );
}

export function isEncounterDevicePowerAvailable(
  encounter: Pick<EncounterState, "dynamicArrayHistory" | "staticArraySelections">,
  session: SessionState,
  participantId: string,
  powerId: string,
): boolean {
  if (!isSessionDevicePowerAvailable(session, participantId, powerId)) return false;
  if (!session.participants[participantId]?.deviceLifecycle) return true;
  if (encounter.staticArraySelections?.some((selection) =>
    selection.actorId === participantId && selection.memberId === powerId &&
    !isSessionDevicePowerAvailable(session, participantId, selection.arrayId),
  )) return false;
  const consideredArrays = new Set<string>();
  const history = encounter.dynamicArrayHistory ?? [];
  for (let index = history.length - 1; index >= 0; index--) {
    const record = history[index];
    if (record.actorId !== participantId || consideredArrays.has(record.arrayId)) continue;
    consideredArrays.add(record.arrayId);
    if (
      (record.staticMemberId === powerId || record.entries.some((entry) => entry.powerId === powerId)) &&
      !isSessionDevicePowerAvailable(session, participantId, record.arrayId)
    ) return false;
  }
  return true;
}

/** Reject declarative uses before rolling, spending actions or mutating the session. */
export function requireEncounterDevicePowerAvailable(
  encounter: Pick<EncounterState, "dynamicArrayHistory" | "staticArraySelections">,
  session: SessionState,
  participantId: string,
  powerId: string,
): void {
  if (!isEncounterDevicePowerAvailable(encounter, session, participantId, powerId))
    throw new Error("Este poder está ligado a um Device indisponível neste encontro.");
}

/** GM-adjudicated outcome only; does not execute Disarm, Grab, repair rolls or transfer ownership. */
export function adjudicateDeviceLifecycle(
  session: SessionState,
  sheetAssets: readonly CharacterAsset[],
  sheetPowerIds: ReadonlySet<string>,
  command: DeviceLifecycleCommand,
  sheetPowers: readonly Power[] = [],
): SessionState {
  const participant = session.participants[command.participantId];
  if (!participant || participant.kind === "object")
    throw new Error("Participante inválido para Device.");
  const existing = participant.deviceLifecycle;
  const frozen = existing?.assets.find((entry) => entry.id === command.assetId);
  const currentAsset =
    frozen ??
    sheetAssets.find(
      (entry) => entry.id === command.assetId && entry.kind === "device",
    );
  if (!currentAsset)
    throw new Error("Device não encontrado na ficha vinculada.");
  const linkedAsset = frozen && existing
    ? includeFrozenArrayMembers(frozen, sheetPowers, existing.assets)
    : currentAsset;
  const asset = snapshotDevice(linkedAsset);
  if (!frozen && asset.linkedPowerIds!.some((id) => !sheetPowerIds.has(id)))
    throw new Error("O Device referencia poderes que não pertencem à ficha.");

  const state = existing?.lifecycle ?? createEquipmentLifecycleState();
  const identity = {
    participantId: command.participantId,
    assetId: command.assetId,
  };
  const condition = getEquipmentCondition(
    state,
    identity.participantId,
    identity.assetId,
  );
  if (
    command.operation === "disarm-or-grab" &&
    asset.deviceRemovability !== "easily-removable"
  )
    throw new Error(
      "Somente um Device facilmente removível pode ser tomado dessa forma.",
    );
  if (
    command.operation === "defeated-removal" &&
    (getSessionActionRestriction(session, identity.participantId) !==
      "stunned" ||
      getActiveDefenseCondition(session, identity.participantId) !== "indefeso")
  )
    throw new Error(
      "A remoção de um Device após a derrota exige que o titular esteja atordoado e indefeso.",
    );
  if (
    (command.operation === "disabling-damage" ||
      command.operation === "destroyed") &&
    asset.deviceIndestructible
  )
    throw new Error(
      "Dano normal não pode desabilitar um Device indestrutível.",
    );

  const restoring =
    command.operation === "recover" ||
    command.operation === "repair-or-replace";
  const assets = frozen
    ? existing!.assets.map((entry) => entry === frozen && linkedAsset !== frozen ? asset : entry)
    : [...(existing?.assets ?? []), asset];
  const updateLifecycle = (lifecycle: EquipmentLifecycleState): SessionState => ({
    ...session,
    ...(!restoring && session.deviceProtectionLoans?.some((loan) =>
      loan.lenderId === identity.participantId && loan.assetId === identity.assetId)
      ? { deviceProtectionLoans: session.deviceProtectionLoans.filter((loan) =>
        loan.lenderId !== identity.participantId || loan.assetId !== identity.assetId) } : {}),
    participants: {
      ...session.participants,
      [identity.participantId]: {
        ...participant,
        deviceLifecycle: { assets, lifecycle },
      },
    },
  });

  if (restoring && condition === "intact")
    return frozen && linkedAsset !== frozen ? updateLifecycle(state) : session;
  if (command.operation === "recover" && condition !== "lost")
    throw new Error(
      "Somente um Device perdido pode ser recuperado dessa forma.",
    );

  const desired =
    command.operation === "disabling-damage"
      ? "damaged"
      : command.operation === "destroyed"
        ? "destroyed"
        : "lost";
  if (
    !restoring &&
    condition !== "intact" &&
    condition !== desired &&
    !(condition === "damaged" && desired === "destroyed")
  )
    throw new Error("O estado atual impede esse resultado para o Device.");

  const applied = applyEquipmentLifecycleEvent(
    state,
    assets,
    restoring
      ? { ...identity, type: "restore-equipment", source: "time-and-resources" }
      : {
          ...identity,
          type: "set-equipment-condition",
          condition: desired,
          source: "gm-adjudication",
        },
    "device",
  );
  if (!applied.changed && (!frozen || linkedAsset === frozen)) return session;
  return updateLifecycle(applied.state);
}
