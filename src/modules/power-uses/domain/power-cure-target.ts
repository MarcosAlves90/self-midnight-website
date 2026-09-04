import type { Power } from "../../powers";
import {
  getSessionParticipantKind,
  type SessionState,
} from "../../session-state";

const AFFECTS_OBJECTS_MODIFIER_ID = "afeta-objetos";

export function hasPowerModifier(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return power.modifiers.some((modifier) => {
    if (modifier.modifierId !== modifierId) return false;
    const appliesTo = modifier.appliesTo ?? modifier.modifier.appliesTo;
    return appliesTo === undefined || appliesTo.includes(effectId);
  });
}

export function assertPowerCureTargetCanBeUsedOnObject(
  session: SessionState,
  power: Power,
  effectId: string,
  targetId: string,
  message: string,
): void {
  if (
    getSessionParticipantKind(session, targetId) === "object" &&
    !hasPowerModifier(power, effectId, AFFECTS_OBJECTS_MODIFIER_ID)
  ) {
    throw new Error(message);
  }
}
