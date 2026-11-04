import {
  getEncounterReactionDispatchId,
  validateEncounterReactionTrigger,
  type EncounterReactionDispatch,
  type EncounterReactionTrigger,
} from "../../encounter-state";
import type { PowerReactionMatch } from "./reaction-occurrence-discovery";

export function getPowerReactionDispatchId(
  trigger: EncounterReactionTrigger,
  match: PowerReactionMatch,
): string {
  return getEncounterReactionDispatchId(
    trigger.id,
    match.candidate.actorId,
    match.candidate.power.id,
    match.candidate.effectId,
  );
}

export function createPowerReactionDispatches(
  trigger: EncounterReactionTrigger,
  matches: readonly PowerReactionMatch[],
): EncounterReactionDispatch[] {
  validateEncounterReactionTrigger(trigger);

  return matches.map((match) => {
    if (match.candidate.actorId !== trigger.participantId) {
      throw new Error(
        "power reaction match actor does not match trigger participant",
      );
    }
    if (
      match.effect.action !== "reacao" ||
      match.effect.reactionTrigger?.kind !== trigger.kind
    ) {
      throw new Error("power reaction match is not eligible for trigger");
    }

    return {
      id: getPowerReactionDispatchId(trigger, match),
      triggerId: trigger.id,
      actorId: match.candidate.actorId,
      powerId: match.candidate.power.id,
      effectId: match.candidate.effectId,
      status: "pending",
    };
  });
}
