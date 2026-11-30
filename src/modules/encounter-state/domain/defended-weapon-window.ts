import type { EncounterState } from "./types";

export interface DefendedWeaponWindow {
  attackerId: string;
  defenderId: string;
  objectId: string;
  round: number;
  allowedVersion: number;
  options: readonly ("bind" | "break")[];
}

export function getDefendedWeaponWindow(
  encounter: EncounterState,
  defenderId: string,
  expectedVersion: number,
): DefendedWeaponWindow | undefined {
  const pending = encounter.defendedWeaponWindow;
  if (!pending || !encounter.started || pending.round !== encounter.round ||
    pending.allowedVersion !== expectedVersion || pending.attackerId !== encounter.activeParticipantId ||
    pending.defenderId !== defenderId ||
    encounter.participants[defenderId]?.defending !== true ||
    encounter.participants[pending.objectId]?.kind !== "object" ||
    encounter.participants[pending.objectId].heldByParticipantId !== pending.attackerId)
    return undefined;
  return pending;
}

export function closeDefendedWeaponWindow(encounter: EncounterState): EncounterState {
  const next = { ...encounter };
  delete next.defendedWeaponWindow;
  return next;
}
