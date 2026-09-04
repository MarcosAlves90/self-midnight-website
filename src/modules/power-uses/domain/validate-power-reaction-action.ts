import type { EncounterActionType } from "../../encounter-state";
import type { PowerEffectProfile } from "../../powers";

export function assertPowerReactionActionMatches(
  effect: PowerEffectProfile,
  actionType: EncounterActionType,
): void {
  const effectIsReaction = effect.action === "reacao";
  const requestIsReaction = actionType === "reaction";
  if (effectIsReaction !== requestIsReaction) {
    throw new Error("power reaction action does not match effect action");
  }
}
