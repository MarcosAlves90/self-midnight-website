import { describe, expect, it, vi } from "vitest";
import { setEnhancedTraitSources } from "@/modules/power-uses/domain/enhanced-trait-session";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  executeCharacterCureAtDistance,
  listCharacterCureAtDistanceOptions,
} from "./execute-character-cure-at-distance";

const attributes = [
  ["FOR", 1],
  ["VIG", 2],
  ["AGI", 3],
  ["DES", 4],
  ["LUT", 5],
  ["INT", 3],
  ["PRO", 1],
  ["PRE", 0],
].map(([id, value]) => ({
  id: String(id),
  name: String(id),
  abbreviation: String(id),
  color: "",
  value: Number(value),
  type: "attribute" as const,
}));

const cureEffect = (overrides: Partial<Effect> = {}): Effect => ({
  id: "cura",
  name: "Cura",
  baseCost: 2,
  description: "Remove condições de Dano.",
  category: "geral",
  action: "padrao",
  range: "distancia",
  duration: "instantaneo",
  ...overrides,
});

function modifierInstance(modifierId: string): ModifierInstance {
  return {
    id: `${modifierId}-1`,
    modifierId,
    modifier: {
      id: modifierId,
      name: modifierId,
      type: "extra",
      costPerRank: 1,
      description: "",
      appliesTo: ["cura"],
    },
    appliesTo: ["cura"],
  };
}

function curePower(overrides: Partial<Power> = {}): Power {
  return {
    id: "cure-distance",
    name: "Cura Remota",
    rank: 5,
    descriptors: ["biológico"],
    modifiers: [],
    effects: [cureEffect()],
    ...overrides,
  };
}

function character(
  id: string,
  powers: Power[],
  options: { treatment?: number; intelligence?: number } = {},
): CharacterDocument {
  const nextAttributes = structuredClone(attributes);
  const intelligence = nextAttributes.find(
    (attribute) => attribute.id === "INT",
  );
  if (intelligence && options.intelligence !== undefined) {
    intelligence.value = options.intelligence;
  }

  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: nextAttributes,
    skills: [
      {
        id: "TRATAMENTO",
        name: "Tratamento",
        attribute: "INT",
        value: options.treatment ?? 5,
        others: options.treatment === 1 ? 0 : 2,
        onlyTrained: true,
      },
    ],
    powers,
    advantages: [],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
    },
    customDescriptors: [],
  };
}

function startedEncounter() {
  let state = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["actor", 20],
    ["target", 10],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label: id, initiative, characterId: `char-${id}` },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session() {
  let state = createSessionState();
  for (const id of ["actor", "target"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return applySessionEvent(state, {
    type: "apply-condition",
    condition: {
      id: "target-staggered",
      participantId: "target",
      conditionId: "abatido",
      label: "Abatido",
      duration: { kind: "until-recovery" },
      components: ["condition"],
    },
  }).state;
}

function request(
  overrides: Partial<Parameters<typeof executeCharacterCureAtDistance>[2]> = {},
) {
  return {
    actorId: "actor",
    targetId: "target",
    powerId: "cure-distance",
    effectId: "cura",
    actorCharacter: character("actor", [curePower()]),
    targetCharacter: character("target", []),
    ...overrides,
  };
}

describe("character Cure at Distance encounter integration", () => {
  it("lists only unmodified distance Cure powers and non-self character targets", () => {
    const options = listCharacterCureAtDistanceOptions(
      character("actor", [
        curePower(),
        curePower({
          id: "close-cure",
          effects: [cureEffect({ range: "perto" })],
        }),
        curePower({
          id: "energizing-cure",
          modifiers: [modifierInstance("energizante")],
        }),
      ]),
      [{ participantId: "target", label: "target" }],
    );

    expect(options.distanceCures).toEqual([
      expect.objectContaining({
        powerId: "cure-distance",
        effectId: "cura",
        rank: 5,
        range: "ranged",
      }),
    ]);
    expect(options.targets).toEqual([
      { participantId: "target", label: "target" },
    ]);

    expect(
      listCharacterCureAtDistanceOptions(
        character("actor", [curePower()], { treatment: 0 }),
        [{ participantId: "target", label: "target" }],
      ).distanceCures,
    ).toEqual([]);
  });

  it("resolves touch and Cure with two rolls but one standard action", () => {
    const roller = vi.fn().mockReturnValue(20);
    const result = executeCharacterCureAtDistance(
      startedEncounter(),
      session(),
      request(),
      roller,
    );

    expect(result.summary).toMatchObject({
      mode: "at-distance",
      actorId: "actor",
      targetId: "target",
      touch: { outcome: "hit", attackTotal: 24, defenseClass: 13 },
      cure: {
        outcome: "success",
        checkTotal: 35,
        difficultyClass: 10,
        degree: 7,
        healed: 1,
      },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.encounter.cureUseTurnByParticipant?.actor).toBeDefined();
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it("uses boosted and weakened Dexterity only on the touch roll and enforces the purchased cap", () => {
    const build = (rank: number) => {
      const actor = character("actor", [curePower({
        rank, effectOptions: { cura: { attackProfileSkillId: "ray" } },
      })]);
      actor.attributes = actor.attributes.map((a) => a.id === "DES" ? { ...a, value: 2 } : a);
      actor.skills.push({ id: "ray", name: "Raio", specialization: "Raio",
        parentId: "COMBATE_DISTANCIA", attribute: "DES", value: 4 });
      actor.advantages = [{ id: "ranged", advantageId: "ataque_a_distancia", ranks: 1 }];
      return request({ actorCharacter: actor });
    };
    const boosted = setEnhancedTraitSources(session(), "actor", [{
      powerId: "boost", kind: "ability", pointsPerRank: 2, maintainedRound: 1,
      additions: [{ traitId: "DES", rank: 1 }],
    }]);
    const weakened = applySessionEvent(boosted, {
      type: "apply-weakened-trait",
      weakenedTrait: { id: "weakened:DES", participantId: "actor", traitId: "DES", points: 2, maximum: 4 },
    }).state;
    const clean = executeCharacterCureAtDistance(startedEncounter(), boosted, build(12), () => 11).summary;
    const impaired = executeCharacterCureAtDistance(startedEncounter(), weakened, build(12), () => 11).summary;
    expect(clean.touch.attackTotal).toBe(19);
    expect(impaired.touch.attackTotal).toBe(18);
    expect(clean.cure).not.toBeNull();
    expect(impaired.cure).toEqual(clean.cure);
    const roll = vi.fn(() => 11);
    expect(() => executeCharacterCureAtDistance(startedEncounter(), weakened, build(13), roll)).toThrow(/excede 2/);
    expect(roll).not.toHaveBeenCalled();
  });

  it("consumes the action on a missed touch without rolling Treatment or healing", () => {
    const roller = vi.fn().mockReturnValue(1);
    const result = executeCharacterCureAtDistance(
      startedEncounter(),
      session(),
      request(),
      roller,
    );

    expect(result.summary).toMatchObject({
      mode: "at-distance",
      touch: { outcome: "miss", attackTotal: 5, defenseClass: 13 },
      cure: null,
      target: { conditions: ["abatido"] },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.session.participants.target?.conditions).toHaveLength(1);
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("rejects self targets and modified or close Cure powers before rolling", () => {
    const roller = vi.fn().mockReturnValue(20);

    expect(() =>
      executeCharacterCureAtDistance(
        startedEncounter(),
        session(),
        request({ targetId: "actor" }),
        roller,
      ),
    ).toThrow(/another participant/i);

    expect(() =>
      executeCharacterCureAtDistance(
        startedEncounter(),
        session(),
        request({
          actorCharacter: character("actor", [
            curePower({ modifiers: [modifierInstance("energizante")] }),
          ]),
        }),
        roller,
      ),
    ).toThrow(/modifier.*not supported/i);
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects forged target linkage and non-distance profiles", () => {
    expect(() =>
      executeCharacterCureAtDistance(
        startedEncounter(),
        session(),
        request({
          targetCharacter: character("other-user", []),
        }),
      ),
    ).toThrow(/target character is not authorized/i);

    expect(() =>
      executeCharacterCureAtDistance(
        startedEncounter(),
        session(),
        request({
          actorCharacter: character("actor", [
            curePower({ effects: [cureEffect({ range: "perto" })] }),
          ]),
        }),
      ),
    ).toThrow(/distance range/i);
  });
});
