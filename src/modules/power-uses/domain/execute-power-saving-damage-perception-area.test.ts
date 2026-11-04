import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import { executePowerSavingThrowWithDamagePerceptionArea } from "./execute-power-saving-damage-perception-area";

const attributes = [
  ["FOR", 1],
  ["VIG", 2],
  ["AGI", 3],
  ["DES", 4],
  ["LUT", 5],
  ["INT", 0],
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

function perceptionPower(rank = 5): Power {
  return {
    id: "perception-damage",
    name: "Pulso Percebido",
    rank,
    descriptors: [],
    modifiers: [
      {
        id: "area-1",
        modifierId: "area",
        modifier: {
          id: "area",
          name: "Área",
          type: "extra",
          costPerRank: 1,
          description: "",
        },
        options: {
          areaShape: "burst",
          perceptionSense: "visual",
          perceptionBlockMode: "cover",
        },
      },
    ],
    effects: [
      {
        id: "dano",
        name: "Dano",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "percepcao",
        duration: "instantaneo",
      },
    ],
  };
}

const imperviousProtectionPower: Power = {
  id: "impervious-protection",
  name: "Armadura impenetrável",
  rank: 4,
  descriptors: [],
  modifiers: [
    {
      id: "impervious-1",
      modifierId: "impenetravel",
      modifier: {
        id: "impenetravel",
        name: "Impenetrável",
        type: "extra",
        costPerRank: 1,
        description: "Ignora dano de baixa graduação.",
      },
      options: { rank: 9 },
    },
  ],
  effects: [
    {
      id: "protecao",
      name: "Proteção",
      baseCost: 1,
      description: "Bônus de Toughness",
      category: "defesa",
      action: "nenhuma",
      range: "pessoal",
      duration: "permanente",
    },
  ],
  effectOptions: { protecao: { rank: 4 } },
};

function character(id: string): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: structuredClone(attributes),
    skills: [],
    powers: [],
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
      participant: {
        id,
        label: id,
        initiative,
        characterId: `char-${id}`,
      },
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
  return state;
}

describe("Power Damage Range Perception Area", () => {
  it("applies one normal Toughness resistance per selected target without attack or Dodge", () => {
    const power = perceptionPower();
    const roll = vi.fn<() => number>().mockReturnValue(1);
    const result = executePowerSavingThrowWithDamagePerceptionArea(
      startedEncounter(),
      session(),
      {
        power,
        actorId: "actor",
        rule: { effectId: "dano", actionType: "standard" },
        modifiers: [],
        targets: [
          {
            targetId: "actor",
            selected: true,
            targetCharacter: character("actor"),
          },
          {
            targetId: "target",
            selected: true,
            targetCharacter: character("target"),
          },
        ],
      },
      roll,
    );

    expect(roll).toHaveBeenCalledTimes(2);
    expect(result).not.toHaveProperty("attack");
    expect(result.targets).toHaveLength(2);
    expect(result.targets[0]).toMatchObject({
      kind: "resolved",
      targetId: "actor",
      selected: true,
      resistance: {
        outcome: "failed",
        request: { difficulty: { value: 20 } },
      },
    });
    expect(result.targets[0]).not.toHaveProperty("dodge");
    expect(result.targets[1]).toMatchObject({
      kind: "resolved",
      targetId: "target",
      selected: true,
      resistance: {
        outcome: "failed",
        request: { difficulty: { value: 20 } },
      },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("rejects the Close-range profile instead of silently importing Close Area semantics", () => {
    const power = perceptionPower();
    power.effects[0] = { ...power.effects[0], range: "perto" };

    expect(() =>
      executePowerSavingThrowWithDamagePerceptionArea(
        startedEncounter(),
        session(),
        {
          power,
          actorId: "actor",
          rule: { effectId: "dano", actionType: "standard" },
          modifiers: [],
          targets: [
            {
              targetId: "target",
              selected: true,
              targetCharacter: character("target"),
            },
          ],
        },
        vi.fn(),
      ),
    ).toThrow(/range|supported/i);
  });

  it("preserves Impervious behavior for each selected target", () => {
    const roll = vi.fn<() => number>();
    const result = executePowerSavingThrowWithDamagePerceptionArea(
      startedEncounter(),
      session(),
      {
        power: perceptionPower(),
        actorId: "actor",
        rule: { effectId: "dano", actionType: "standard" },
        modifiers: [],
        targets: [
          {
            targetId: "actor",
            selected: false,
          },
          {
            targetId: "target",
            selected: true,
            targetCharacter: {
              ...character("target"),
              powers: [imperviousProtectionPower],
            },
          },
        ],
      },
      roll,
    );

    expect(roll).not.toHaveBeenCalled();
    expect(result.targets[1]).toMatchObject({
      kind: "resolved",
      targetId: "target",
      selected: true,
      resistance: null,
      consequence: null,
    });
  });
});
