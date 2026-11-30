import type { SenseType } from "../../encounter-state/domain/sensory-observation";
import { BLIND_CONDITION_IDS, DEAF_CONDITION_IDS } from "./condition-implications";
import { getSessionAwareness } from "./session-awareness";
import type { SessionState } from "./types";

// Exact stored IDs, never display labels or free-form component strings.
const sensoryScopes: Readonly<Record<SenseType, readonly string[]>> = {
  visual: ["visually-unaware", ...BLIND_CONDITION_IDS],
  auditory: ["auditorily-unaware", ...DEAF_CONDITION_IDS],
  olfactory: ["olfactorily-unaware"],
  tactile: ["tactilely-unaware"],
  radio: ["radio-unaware"],
  mental: ["mentally-unaware"],
  special: ["special-sense-unaware"],
};

/** Handbook pp. 18–19. A disabled check is a penalty, not an unavailable sense. */
export function isSessionSenseUnavailable(session: SessionState, participantId: string, senseType: SenseType): boolean {
  if (getSessionAwareness(session, participantId) === "unaware") return true;
  if (!Object.hasOwn(session.participants, participantId) || !Object.hasOwn(sensoryScopes, senseType)) return false;
  return session.participants[participantId].conditions.some(({ conditionId }) => sensoryScopes[senseType].includes(conditionId));
}
