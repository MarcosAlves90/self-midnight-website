import { interruptProtectionPower } from "@/modules/power-uses/domain/maintained-protection";
import { interruptSessionMovement } from "@/modules/power-uses/domain/movement-effect-session";
import { findAlternateArrayMembership } from "@/modules/powers/domain/alternate-array-membership";
import type { Power } from "@/modules/powers/domain/types";
import type { SessionState } from "@/modules/session-state";

/** A successful instantaneous Nullify shuts down all tracked effects of the
 * same purchased array, without creating an ongoing Concentration token. */
export function interruptNullifiedArray(
  session: SessionState,
  participantId: string,
  sheetPowers: readonly Power[],
  targetPowerId: string,
): SessionState {
  const group = findAlternateArrayMembership(sheetPowers, targetPowerId);
  if (!group) return session;
  return group.memberIds.reduce((current, memberId) =>
    interruptSessionMovement(interruptProtectionPower(current, participantId, memberId), participantId, memberId),
  session);
}
