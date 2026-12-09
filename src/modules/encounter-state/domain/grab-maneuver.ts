import type { SessionState } from "../../session-state";
import { getSessionMovementRestriction } from "../../session-state/domain/session-movement-restriction";
import {
  assertSessionActionAllowed,
  SessionActionRestrictionError,
} from "../../session-state/domain/session-action-restriction";
import type { EncounterParticipant, EncounterState } from "./types";

export interface EncounterGrabHold {
  targetId: string;
  rank: number;
  degree: 1 | 2;
  startedRound: number;
  maintainedRound: number;
  improvedGrab: boolean;
  extraLimbsDistracting?: true;
  improvedHold: boolean;
  grabbingFinesse?: true;
  suffocationExposureId?: string;
  dragBlockedRound?: number;
}

export function hasValidGrabHold(
  holder: EncounterParticipant,
  hold: EncounterGrabHold,
): boolean {
  return (
    holder.kind !== "object" &&
    typeof hold === "object" &&
    hold !== null &&
    !Array.isArray(hold) &&
    typeof hold.targetId === "string" &&
    hold.targetId.trim() !== "" &&
    hold.targetId !== holder.id &&
    Number.isSafeInteger(hold.rank) &&
    (hold.degree === 1 || hold.degree === 2) &&
    Number.isSafeInteger(hold.startedRound) &&
    hold.startedRound >= 1 &&
    Number.isSafeInteger(hold.maintainedRound) &&
    hold.maintainedRound >= hold.startedRound &&
    typeof hold.improvedGrab === "boolean" &&
    (hold.extraLimbsDistracting === undefined || hold.extraLimbsDistracting === true) &&
    typeof hold.improvedHold === "boolean" &&
    (hold.grabbingFinesse === undefined || hold.grabbingFinesse === true) &&
    (hold.suffocationExposureId === undefined ||
      (typeof hold.suffocationExposureId === "string" &&
        /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(hold.suffocationExposureId))) &&
    (hold.dragBlockedRound === undefined ||
      (Number.isSafeInteger(hold.dragBlockedRound) &&
        hold.dragBlockedRound >= hold.startedRound))
  );
}

function getParticipant(encounter: EncounterState, id: string) {
  return Object.prototype.hasOwnProperty.call(encounter.participants, id)
    ? encounter.participants[id]
    : undefined;
}

export function findEncounterGrabHold(
  encounter: EncounterState,
  holderId: string,
) {
  const holder = getParticipant(encounter, holderId);
  const hold = holder?.grabHold;
  if (!holder || !hold || !hasValidGrabHold(holder, hold)) return undefined;
  const target = getParticipant(encounter, hold.targetId);
  return target && target.kind !== "object" ? hold : undefined;
}

export function changeEncounterGrabHold(
  encounter: EncounterState,
  holderId: string,
  hold: EncounterGrabHold | null,
): EncounterState {
  const holder = getParticipant(encounter, holderId);
  if (!holder) throw new Error("grab holder does not exist");
  if (!hold && !holder.grabHold) return encounter;
  if (hold) {
    const target = getParticipant(encounter, hold.targetId);
    if (
      !encounter.started ||
      !target ||
      target.kind === "object" ||
      !hasValidGrabHold(holder, hold) ||
      hold.maintainedRound > encounter.round ||
      (hold.dragBlockedRound ?? 0) > encounter.round
    )
      throw new Error("grab hold is invalid");
  }

  const next = { ...holder };
  if (hold) next.grabHold = { ...hold };
  else delete next.grabHold;
  return {
    ...encounter,
    participants: { ...encounter.participants, [holderId]: next },
  };
}

// These conditions belong to a specific grab and are never added to the
// session condition ledger. Releasing one holder cannot clear other sources.
export function projectEncounterGrabConditions(
  encounter: EncounterState,
  participantId: string,
): ReadonlySet<"hindered" | "vulnerable" | "restrained" | "bound"> {
  const conditions = new Set<
    "hindered" | "vulnerable" | "restrained" | "bound"
  >();
  for (const id of Object.keys(encounter.participants)) {
    const hold = findEncounterGrabHold(encounter, id);
    if (!hold) continue;
    if (id === participantId) {
      conditions.add("hindered");
      if (hold.extraLimbsDistracting || (!hold.improvedGrab && !hold.grabbingFinesse))
        conditions.add("vulnerable");
    }
    if (hold.targetId === participantId)
      conditions.add(hold.degree === 1 ? "restrained" : "bound");
  }
  return conditions;
}

export function expireUnmaintainedGrab(
  encounter: EncounterState,
  holderId: string,
  endingRound: number,
  session?: SessionState,
): EncounterState {
  const hold = findEncounterGrabHold(encounter, holderId);
  if (!hold) return encounter;
  if (hold.maintainedRound < endingRound)
    return changeEncounterGrabHold(encounter, holderId, null);
  try {
    assertSessionActionAllowed(session, holderId, "free", "physical");
  } catch (error) {
    if (error instanceof SessionActionRestrictionError)
      return changeEncounterGrabHold(encounter, holderId, null);
    throw error;
  }
  return encounter;
}

export function projectEncounterGrabMovement(
  encounter: EncounterState,
  session: SessionState,
  participantId: string,
): "normal" | "hindered" | "immobile" {
  const sessionRestriction = getSessionMovementRestriction(
    session,
    participantId,
  );
  const grabConditions = projectEncounterGrabConditions(
    encounter,
    participantId,
  );
  if (
    sessionRestriction === "immobile" ||
    findEncounterGrabHold(encounter, participantId)?.dragBlockedRound ===
      encounter.round ||
    grabConditions.has("restrained") ||
    grabConditions.has("bound")
  )
    return "immobile";
  if (sessionRestriction === "hindered" || grabConditions.has("hindered"))
    return "hindered";
  return "normal";
}

export function getEncounterGrabDefense(
  encounter: EncounterState,
  participantId: string,
): "defenseless" | "vulnerable" | "normal" {
  const conditions = projectEncounterGrabConditions(encounter, participantId);
  if (conditions.has("bound")) return "defenseless";
  if (conditions.has("restrained") || conditions.has("vulnerable"))
    return "vulnerable";
  return "normal";
}
