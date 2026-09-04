import {
  validateEncounterReactionTrigger,
  type EncounterReactionTrigger,
} from "../../encounter-state";
import {
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "../../powers";

export interface PowerReactionCandidate {
  actorId: string;
  power: Power;
  effectId: string;
}

export interface PowerReactionMatch {
  candidate: PowerReactionCandidate;
  effect: PowerEffectProfile;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateCandidate(candidate: PowerReactionCandidate): void {
  if (typeof candidate !== "object" || candidate === null) {
    throw new Error("power reaction candidate must be an object");
  }
  assertNonEmpty(
    candidate.actorId,
    "power reaction candidate actor id must not be empty",
  );
  assertNonEmpty(
    candidate.effectId,
    "power reaction candidate effect id must not be empty",
  );
  if (typeof candidate.power !== "object" || candidate.power === null) {
    throw new Error("power reaction candidate power must be an object");
  }
}

export function findMatchingPowerReactions(
  trigger: EncounterReactionTrigger,
  candidates: readonly PowerReactionCandidate[],
): PowerReactionMatch[] {
  validateEncounterReactionTrigger(trigger);

  return candidates.flatMap((candidate) => {
    validateCandidate(candidate);
    if (candidate.actorId !== trigger.participantId) return [];

    const effect = getPowerEffectProfile(candidate.power, candidate.effectId);
    if (
      effect.action !== "reacao" ||
      effect.reactionTrigger === undefined ||
      effect.reactionTrigger.kind !== trigger.kind
    ) {
      return [];
    }

    return [{ candidate, effect }];
  });
}
