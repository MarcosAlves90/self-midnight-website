import type { ConditionInstance, SessionState } from "./types";

export const MEDITATIVE_TRANCE_ID = "transe-meditativo";
export const MEDITATIVE_TRANCE_SOURCE = "advantage:trance";

export function isMeditativeTrance(condition: ConditionInstance): boolean {
  return condition.conditionId === MEDITATIVE_TRANCE_ID &&
    condition.source === MEDITATIVE_TRANCE_SOURCE &&
    typeof condition.tranceAwarenessDc === "number" &&
    Number.isSafeInteger(condition.tranceAwarenessDc) &&
    condition.tranceAwarenessDc >= 10;
}

export function getMeditativeTrance(session: SessionState, participantId: string) {
  return session.participants[participantId]?.conditions.find(isMeditativeTrance);
}
