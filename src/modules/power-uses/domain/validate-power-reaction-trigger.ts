import type { EncounterReactionTrigger } from "../../encounter-state";
import type { PowerEffectProfile } from "../../powers";

export function assertPowerReactionTriggerMatches(
  effect: PowerEffectProfile,
  reactionTrigger?: EncounterReactionTrigger,
): void {
  if (effect.action !== "reacao") {
    throw new Error("power reaction requires a reaction effect");
  }
  if (effect.reactionTrigger === undefined) {
    throw new Error("power reaction trigger is not configured");
  }
  if (reactionTrigger === undefined) {
    throw new Error("reaction trigger is required");
  }
  if (effect.reactionTrigger.kind !== reactionTrigger.kind) {
    throw new Error("power reaction trigger kind does not match effect");
  }
}
