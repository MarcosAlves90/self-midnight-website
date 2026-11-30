import type { SessionState } from "./types";

export function hasEnvironmentalAirRestriction(session: SessionState, participantId: string): boolean {
  return session.participants[participantId]?.conditions.some(
    ({ conditionId, source }) => conditionId === "sem-ar" && source === "environmental-hazard",
  ) === true;
}
