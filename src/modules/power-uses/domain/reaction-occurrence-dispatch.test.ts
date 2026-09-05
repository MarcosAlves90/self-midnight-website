import { describe, expect, it } from "vitest";

import type { EncounterReactionTrigger } from "../../encounter-state";
import type { Effect, Power } from "../../powers";
import { findMatchingPowerReactions } from "./reaction-occurrence-discovery";
import {
  createPowerReactionDispatches,
  getPowerReactionDispatchId,
} from "./reaction-occurrence-dispatch";

const effect: Effect = {
  id: "effect-1",
  name: "Rajada",
  baseCost: 1,
  description: "Efeito de teste.",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const trigger: EncounterReactionTrigger = {
  id: "attack-1",
  kind: "attacked",
  participantId: "hero-1",
  sourceParticipantId: "villain-1",
};

function reactionPower(id: string): Power {
  return {
    id,
    name: "Poder de teste",
    effects: [{ ...effect, action: "reacao" }],
    rank: 5,
    descriptors: [],
    modifiers: [],
    effectOptions: {
      [effect.id]: {
        reactionTrigger: {
          kind: trigger.kind,
          description: "quando o usuário é atacado",
        },
      },
    },
  };
}

describe("createPowerReactionDispatches", () => {
  it("creates deterministic records in match order", () => {
    const matches = findMatchingPowerReactions(trigger, [
      {
        actorId: trigger.participantId,
        power: reactionPower("power-1"),
        effectId: effect.id,
      },
      {
        actorId: trigger.participantId,
        power: reactionPower("power-2"),
        effectId: effect.id,
      },
    ]);

    const dispatches = createPowerReactionDispatches(trigger, matches);

    expect(dispatches).toEqual([
      {
        id: getPowerReactionDispatchId(trigger, matches[0]),
        triggerId: trigger.id,
        actorId: "hero-1",
        powerId: "power-1",
        effectId: "effect-1",
        status: "pending",
      },
      {
        id: getPowerReactionDispatchId(trigger, matches[1]),
        triggerId: trigger.id,
        actorId: "hero-1",
        powerId: "power-2",
        effectId: "effect-1",
        status: "pending",
      },
    ]);
  });

  it("is repeatable without mutating the trigger or matches", () => {
    const matches = findMatchingPowerReactions(trigger, [
      {
        actorId: trigger.participantId,
        power: reactionPower("power-1"),
        effectId: effect.id,
      },
    ]);
    const before = structuredClone({ trigger, matches });

    const first = createPowerReactionDispatches(trigger, matches);
    const second = createPowerReactionDispatches(trigger, matches);

    expect(first).toEqual(second);
    expect({ trigger, matches }).toEqual(before);
  });
});
