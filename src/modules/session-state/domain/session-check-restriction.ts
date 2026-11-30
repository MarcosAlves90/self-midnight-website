import { getSessionPersonalForm } from "../../power-uses/domain/personal-form-session";
import type { AbilityId } from "./ability-rank-snapshot";
import { hasSessionAbsentAbility } from "./session-absent-ability";
import type { SessionState } from "./types";

export type SessionCheckRestriction = "none" | "automatic-failure";

export function getSessionCheckRestriction(
  session: SessionState,
  participantId: string,
  requiredAbilityId: AbilityId,
): SessionCheckRestriction {
  const form = requiredAbilityId === "FOR" ? getSessionPersonalForm(session, participantId) : undefined;
  if (form?.effectId === "intangibilidade" && form.rank === 2) return "automatic-failure";
  return hasSessionAbsentAbility(session, participantId, requiredAbilityId)
    ? "automatic-failure"
    : "none";
}
