import type { AbilityId } from "./ability-rank-snapshot";
import { hasSessionAbsentAbility } from "./session-absent-ability";
import type { SessionState } from "./types";

export type SessionCheckRestriction = "none" | "automatic-failure";

export function getSessionCheckRestriction(
  session: SessionState,
  participantId: string,
  requiredAbilityId: AbilityId,
): SessionCheckRestriction {
  return hasSessionAbsentAbility(session, participantId, requiredAbilityId)
    ? "automatic-failure"
    : "none";
}
