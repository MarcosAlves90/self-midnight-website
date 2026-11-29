import type { EncounterState } from "./types";

// A Feint is directional. It is not a global condition on its target.
export function isVulnerableToFeint(
  encounter: EncounterState,
  actorId: string,
  targetId: string,
): boolean {
  const feint = encounter.participants[actorId]?.feintManeuver;
  return (
    feint !== undefined &&
    feint.targetId === targetId &&
    encounter.round <= feint.expiresAfterRound
  );
}

export function consumeEncounterFeint(
  encounter: EncounterState,
  actorId: string,
): EncounterState {
  const actor = encounter.participants[actorId];
  if (!actor?.feintManeuver) return encounter;
  const next = { ...actor };
  delete next.feintManeuver;
  return {
    ...encounter,
    participants: { ...encounter.participants, [actorId]: next },
  };
}
