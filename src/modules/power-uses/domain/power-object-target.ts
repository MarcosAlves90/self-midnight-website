import type { Power } from "../../powers";
import {
  getSessionParticipantKind,
  type SessionState,
} from "../../session-state";

const AFFECTS_OBJECTS_MODIFIER_ID = "afeta-objetos";
const AFFECTS_ONLY_OBJECTS_MODIFIER_ID = "afeta-apenas-objetos";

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

export function assertPowerTargetCanBeUsedOnObject(
  session: SessionState,
  power: Power,
  effectId: string,
  targetId: string,
  message: string,
  nonObjectMessage?: string,
): void {
  const targetKind = getSessionParticipantKind(session, targetId);
  const affectsObjects = hasPowerModifier(
    power,
    effectId,
    AFFECTS_OBJECTS_MODIFIER_ID,
  );
  const affectsOnlyObjects = hasPowerModifier(
    power,
    effectId,
    AFFECTS_ONLY_OBJECTS_MODIFIER_ID,
  );

  if (targetKind === "object" && !affectsObjects && !affectsOnlyObjects) {
    throw new Error(message);
  }
  if (targetKind !== "object" && affectsOnlyObjects && nonObjectMessage) {
    throw new Error(nonObjectMessage);
  }
}
