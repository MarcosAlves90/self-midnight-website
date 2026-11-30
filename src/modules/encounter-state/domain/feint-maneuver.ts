import { hasRedirectTrickBackfire } from "./redirect-trick";
import type { EncounterState } from "./types";

export interface SetUpFeint {
  sourceId: string;
  beneficiaryId: string;
  targetId: string;
  expiresAfterRound: number;
}

function isCurrentSetUpFeint(encounter: EncounterState, row: SetUpFeint): boolean {
  return row.expiresAfterRound >= encounter.round &&
    [row.sourceId, row.beneficiaryId, row.targetId].every((id) => Object.hasOwn(encounter.participants, id));
}

export function pruneEncounterSetUpFeints(
  encounter: EncounterState,
  endedSourceId?: string,
  endedRound?: number,
): EncounterState {
  if (!encounter.setUpFeints) return encounter;
  const rows = encounter.setUpFeints.filter((row) =>
    isCurrentSetUpFeint(encounter, row) &&
    !(row.sourceId === endedSourceId && endedRound !== undefined && endedRound >= row.expiresAfterRound),
  );
  if (rows.length === encounter.setUpFeints.length) return encounter;
  const next = { ...encounter };
  if (rows.length > 0) next.setUpFeints = rows;
  else delete next.setUpFeints;
  return next;
}

// A Feint is directional. It is not a global condition on its target.
export function isVulnerableToFeint(
  encounter: EncounterState,
  actorId: string,
  targetId: string,
  includeOrdinary = true,
): boolean {
  const feint = encounter.participants[actorId]?.feintManeuver;
  return hasRedirectTrickBackfire(encounter, actorId, targetId) || (includeOrdinary && feint !== undefined && feint.targetId === targetId &&
    encounter.round <= feint.expiresAfterRound) ||
    (encounter.setUpFeints?.some((row) =>
      row.beneficiaryId === actorId && row.targetId === targetId && isCurrentSetUpFeint(encounter, row),
    ) ?? false);
}

export function grantEncounterSetUpFeints(
  encounter: EncounterState,
  sourceId: string,
  targetId: string,
  beneficiaryIds: readonly string[],
  expiresAfterRound: number,
): EncounterState {
  const previous = encounter.setUpFeints?.filter((row) =>
    isCurrentSetUpFeint(encounter, row) &&
    (row.targetId !== targetId || !beneficiaryIds.includes(row.beneficiaryId)),
  ) ?? [];
  return {
    ...encounter, setUpFeints: [...previous, ...beneficiaryIds.map((beneficiaryId) => ({
      sourceId, beneficiaryId, targetId, expiresAfterRound,
    }))],
  };
}

export function consumeEncounterFeint(
  encounter: EncounterState,
  actorId: string,
  setUpTargets: string | readonly string[] = [],
  onlyMatchingOrdinary = false,
): EncounterState {
  const actor = encounter.participants[actorId];
  const targets = typeof setUpTargets === "string" ? [setUpTargets] : setUpTargets;
  let state = encounter;
  if (actor?.feintManeuver &&
    (!onlyMatchingOrdinary || (targets.includes(actor.feintManeuver.targetId) &&
      actor.feintManeuver.expiresAfterRound >= encounter.round))) {
    const next = { ...actor };
    delete next.feintManeuver;
    state = { ...state, participants: { ...state.participants, [actorId]: next } };
  }
  const grants = state.setUpFeints;
  if (targets.length === 0 || !grants) return state;
  const remaining = grants.filter((row) => row.beneficiaryId !== actorId || !targets.includes(row.targetId));
  if (remaining.length === grants.length) return state;
  const next = { ...state };
  if (remaining.length > 0) next.setUpFeints = remaining;
  else delete next.setUpFeints;
  return next;
}
