import { createCharacterDefenseTarget } from "@/modules/combat-resolution";
import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import { executePowerSavingThrowWithDamageArea } from "./execute-power-saving-damage-area";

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

function areaPower(rank = 5, selective = false, includeSelf = false): Power {
  return {
    id: "burst-damage",
    name: "Explosão",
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
      },
      ...(selective
        ? [
            {
              id: "selective-1",
              modifierId: "seletivo",
              modifier: {
                id: "seletivo",
                name: "Seletivo",
                type: "extra" as const,
                costPerRank: 1,
                description: "",
              },
            },
          ]
        : []),
      ...(includeSelf
        ? [
            {
              id: "include-self-1",
              modifierId: "afeta-usuario",
              modifier: {
                id: "afeta-usuario",
                name: "Afeta Usuário",
                type: "extra" as const,
                costPerRank: 1,
                description: "",
              },
            },
          ]
        : []),
    ],
    effects: [
      {
        id: "dano",
        name: "Dano",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "perto",
        duration: "instantaneo",
      },
    ],
  };
}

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
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: {
      id: "actor",
      label: "Atacante",
      initiative: 20,
      characterId: "char-actor",
      position: { x: 0, y: 0 },
    },
  }).state;
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: {
      id: "target",
      label: "Alvo",
      initiative: 10,
      characterId: "char-target",
      position: { x: 3, y: 4 },
    },
  }).state;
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

function request(power = areaPower()) {
  return {
    power,
    actorId: "actor",
    rule: { effectId: "dano", actionType: "standard" as const },
    areaRange: "close" as const,
    modifiers: [],
    targets: [
      {
        targetId: "target",
        selected: true,
        targetCharacter: character("target"),
      },
    ],
  };
}

describe("Power Damage Area", () => {
  it.each([
    [0, 0, "failed", 5],
    [1, 2, "dodged", 2],
    [2, 5, "dodged", 2],
  ] as const)(
    "adds Evasion %i only to the Area Dodge resistance roll",
    (ranks, bonus, outcome, effectiveRank) => {
      const input = request();
      const defender = input.targets[0].targetCharacter;
      if (ranks > 0) {
        defender.advantages = [
          { id: "evasion", advantageId: "esquiva_aprimorada", ranks },
        ];
      }
      const combat = session();
      expect(
        createCharacterDefenseTarget({
          character: defender,
          defense: "esquiva",
          participantId: "target",
          session: combat,
        }).value,
      ).toBe(13);
      const roll = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(15);
      const result = executePowerSavingThrowWithDamageArea(
        startedEncounter(),
        combat,
        input,
        roll,
      );
      const target = result.targets[0];
      expect(roll).toHaveBeenCalledTimes(2);
      expect(target).toMatchObject({
        dodge: {
          modifiers: [
            { label: "Esquiva", value: 3 },
            ...(bonus ? [{ label: "Evasão", value: bonus }] : []),
          ],
          total: 13 + bonus,
          dc: 15,
          outcome,
          effectiveDamageRank: effectiveRank,
        },
        effectiveDamageRank: effectiveRank,
        resistance: {
          check: { total: 17 },
          request: { difficulty: { value: 15 + effectiveRank } },
        },
      });
    },
  );

  it("resolves Dodge before Toughness without executing an attack", () => {
    const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1);
    const result = executePowerSavingThrowWithDamageArea(
      startedEncounter(),
      session(),
      request(),
      roll,
    );
    const target = result.targets[0];

    expect(roll).toHaveBeenCalledTimes(2);
    expect(result).not.toHaveProperty("attack");
    expect(target).toMatchObject({
      kind: "resolved",
      dodge: {
        outcome: "dodged",
        total: 15,
        dc: 15,
        effectiveDamageRank: 2,
      },
      resistance: {
        outcome: "failed",
        check: { total: 3 },
        request: { difficulty: { value: 17 } },
      },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("keeps full rank after a failed Dodge and applies the minimum halved rank", () => {
    const failedDodge = executePowerSavingThrowWithDamageArea(
      startedEncounter(),
      session(),
      request(),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );
    expect(failedDodge.targets[0]).toMatchObject({
      dodge: { outcome: "failed", effectiveDamageRank: 5 },
      resistance: { request: { difficulty: { value: 20 } } },
    });

    const rankOne = executePowerSavingThrowWithDamageArea(
      startedEncounter(),
      session(),
      request(areaPower(1)),
      vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1),
    );
    expect(rankOne.targets[0]).toMatchObject({
      dodge: { outcome: "dodged", effectiveDamageRank: 1 },
      resistance: { request: { difficulty: { value: 16 } } },
    });
  });

  it("accepts the explicitly requested Close Cone shape", () => {
    const power = areaPower();
    power.modifiers[0] = {
      ...power.modifiers[0],
      options: { areaShape: "cone" },
    };
    const result = executePowerSavingThrowWithDamageArea(
      startedEncounter(),
      session(),
      {
        ...request(power),
        areaShape: "cone" as const,
      },
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    expect(result.targets[0]).toMatchObject({
      kind: "resolved",
      dodge: { outcome: "failed", effectiveDamageRank: 5 },
      resistance: { request: { difficulty: { value: 20 } } },
    });
  });

  it("accepts the explicitly requested Close Line shape", () => {
    const power = areaPower();
    power.modifiers[0] = {
      ...power.modifiers[0],
      options: { areaShape: "line" },
    };
    const result = executePowerSavingThrowWithDamageArea(
      startedEncounter(),
      session(),
      {
        ...request(power),
        areaShape: "line" as const,
      },
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    expect(result.targets[0]).toMatchObject({
      kind: "resolved",
      dodge: { outcome: "failed", effectiveDamageRank: 5 },
      resistance: { request: { difficulty: { value: 20 } } },
    });
  });

  it("allows the active actor as a Close Area target only with Include Self", () => {
    const power = areaPower(5, false, true);
    const result = executePowerSavingThrowWithDamageArea(
      startedEncounter(),
      session(),
      {
        ...request(power),
        targets: [
          {
            targetId: "actor",
            selected: true,
            targetCharacter: character("actor"),
          },
          {
            targetId: "target",
            selected: false,
            targetCharacter: character("target"),
          },
        ],
      },
      vi.fn().mockReturnValue(1),
    );

    expect(
      result.targets.map((target) => [target.targetId, target.kind]),
    ).toEqual([
      ["actor", "resolved"],
      ["target", "not-selected"],
    ]);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("accepts multiple Area applications for Line without weakening Burst validation", () => {
    const linePower = areaPower();
    linePower.modifiers[0] = {
      ...linePower.modifiers[0],
      options: { areaShape: "line", rank: 3 },
    };

    const lineResult = executePowerSavingThrowWithDamageArea(
      startedEncounter(),
      session(),
      {
        ...request(linePower),
        areaShape: "line" as const,
      },
      vi.fn().mockReturnValue(1),
    );
    expect(lineResult.targets[0]).toMatchObject({
      kind: "resolved",
      dodge: { outcome: "failed", effectiveDamageRank: 5 },
    });

    const burstPower = areaPower();
    burstPower.modifiers[0] = {
      ...burstPower.modifiers[0],
      options: { rank: 3 },
    };
    expect(() =>
      executePowerSavingThrowWithDamageArea(
        startedEncounter(),
        session(),
        request(burstPower),
        vi.fn().mockReturnValue(1),
      ),
    ).toThrow(/exactly one Area/i);
  });

  it("rejects Selective in the generic Close Damage Area engine", () => {
    expect(() =>
      executePowerSavingThrowWithDamageArea(
        startedEncounter(),
        session(),
        request(areaPower(5, true)),
        vi.fn().mockReturnValue(1),
      ),
    ).toThrow(/seletivo|selective/i);
  });
});
