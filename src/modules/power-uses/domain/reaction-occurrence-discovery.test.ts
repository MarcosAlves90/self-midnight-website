import { describe, expect, it } from "vitest";

import type { EncounterReactionTrigger } from "../../encounter-state";
import type { Effect, Modifier, Power } from "../../powers";
import {
  findMatchingPowerReactions,
  type PowerReactionCandidate,
} from "./reaction-occurrence-discovery";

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

const reactionModifier: Modifier = {
  id: "reacao",
  name: "Reação",
  type: "extra",
  costPerRank: 1,
  description: "Muda a ação do efeito para reação.",
};

const trigger: EncounterReactionTrigger = {
  id: "attack-1",
  kind: "attacked",
  participantId: "hero-1",
  sourceParticipantId: "villain-1",
};

function makePower(overrides: Partial<Power> = {}): Power {
  return {
    id: "power-1",
    name: "Poder de teste",
    effects: [effect],
    rank: 5,
    descriptors: [],
    modifiers: [],
    ...overrides,
  };
}

function makeCandidate(
  overrides: Partial<PowerReactionCandidate> = {},
): PowerReactionCandidate {
  return {
    actorId: "hero-1",
    power: makePower(),
    effectId: effect.id,
    ...overrides,
  };
}

function reactionPower(id: string, kind = trigger.kind): Power {
  return makePower({
    id,
    effects: [{ ...effect, action: "reacao" }],
    effectOptions: {
      [effect.id]: {
        reactionTrigger: {
          kind,
          description: "quando o usuário é atacado",
        },
      },
    },
  });
}

function reactionExtraPower(id: string): Power {
  return makePower({
    id,
    effectOptions: {
      [effect.id]: {
        reactionTrigger: {
          kind: trigger.kind,
          description: "quando o usuário é atacado",
        },
      },
    },
    modifiers: [
      {
        id: `${id}-reaction`,
        modifierId: reactionModifier.id,
        modifier: reactionModifier,
        appliesTo: [effect.id],
      },
    ],
  });
}

describe("findMatchingPowerReactions", () => {
  it("finds intrinsic and extra-based Reactions in candidate order", () => {
    const candidates = [
      makeCandidate({
        power: reactionExtraPower("reaction-extra"),
      }),
      makeCandidate({
        power: reactionPower("reaction-intrinsic"),
      }),
    ];

    const matches = findMatchingPowerReactions(trigger, candidates);

    expect(matches.map((match) => match.candidate.power.id)).toEqual([
      "reaction-extra",
      "reaction-intrinsic",
    ]);
    expect(matches.map((match) => match.effect.action)).toEqual([
      "reacao",
      "reacao",
    ]);
  });

  it("excludes another actor, another kind, non-Reaction and incomplete candidates", () => {
    const candidates = [
      makeCandidate({
        power: reactionPower("wrong-actor"),
        actorId: "villain-1",
      }),
      makeCandidate({ power: reactionPower("wrong-kind", "damaged") }),
      makeCandidate({ power: makePower({ id: "non-reaction" }) }),
      makeCandidate({
        power: makePower({
          id: "missing-trigger",
          effects: [{ ...effect, action: "reacao" }],
        }),
      }),
      makeCandidate({ power: reactionPower("valid") }),
    ];

    expect(
      findMatchingPowerReactions(trigger, candidates).map(
        (match) => match.candidate.power.id,
      ),
    ).toEqual(["valid"]);
  });

  it("is pure and repeatable", () => {
    const candidates = [makeCandidate({ power: reactionPower("reaction-1") })];
    const before = structuredClone(candidates);

    const first = findMatchingPowerReactions(trigger, candidates);
    const second = findMatchingPowerReactions(trigger, candidates);

    expect(first).toEqual(second);
    expect(candidates).toEqual(before);
  });
});
