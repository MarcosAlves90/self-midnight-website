import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import {
  executeCharacterDamagePerceptionArea,
  listCharacterDamagePerceptionAreaOptions,
} from "./execute-character-damage-perception-area";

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

function perceptionPower(
  blockMode: "concealment" | "cover" = "cover",
  selective = false,
  includeSelf = false,
): Power {
  return {
    id: "perception-damage",
    name: "Pulso Percebido",
    rank: 5,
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
          perceptionBlockMode: blockMode,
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
        range: "percepcao",
        duration: "instantaneo",
      },
    ],
  };
}

function character(
  id: string,
  powers: readonly Power[] = [],
): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: structuredClone(attributes),
    skills: [],
    powers: [...powers],
    advantages: [],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 5,
      esquiva: 5,
      fortitude: 5,
      resistencia: 5,
      vontade: 5,
    },
    customDescriptors: [],
  };
}

function encounter(
  blockMode: "concealment" | "cover" = "cover",
  omitPosition?: string,
) {
  let state = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["actor", 50],
    ["near", 40],
    ["boundary", 30],
    ["blocked", 20],
    ["far", 10],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        label: id,
        initiative,
        characterId: `char-${id}`,
        ...(omitPosition !== id
          ? {
              position: {
                x:
                  id === "actor"
                    ? 0
                    : id === "near"
                      ? 10
                      : id === "boundary"
                        ? 0
                        : id === "blocked"
                          ? 20
                          : 100,
                y: id === "boundary" ? 30 : 0,
              },
            }
          : {}),
      },
    }).state;
  }
  if (blockMode === "cover") {
    state = applyEncounterEvent(state, {
      type: "add-line-of-effect-blocker",
      blocker: {
        id: "wall",
        start: { x: 15, y: -10 },
        end: { x: 15, y: 10 },
      },
    }).state;
  } else {
    state = applyEncounterEvent(state, {
      type: "add-perception-blocker",
      participantId: "blocked",
      sense: "visual",
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session() {
  let state = createSessionState();
  for (const id of ["actor", "near", "boundary", "blocked", "far"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

function request(
  power: Power,
  overrides: Partial<
    Parameters<typeof executeCharacterDamagePerceptionArea>[2]
  > = {},
) {
  const targetIds = ["actor", "near", "boundary", "blocked", "far"];
  return {
    actorId: "actor",
    powerId: power.id,
    effectId: "dano",
    origin: { x: 0, y: 0 },
    perception: {
      sense: "visual",
      originPerceived: true as const,
      targetEvidence: targetIds.map((targetId) => ({
        targetId,
        sense: "visual",
        targetPointPerceived: true as const,
      })),
    },
    actorCharacter: character("actor", [power]),
    targetCharacters: Object.fromEntries(
      targetIds
        .filter((targetId) => targetId !== "actor")
        .map((targetId) => [targetId, character(targetId)]),
    ),
    ...overrides,
  };
}

describe("character Damage Range Perception Area integration", () => {
  it("derives inclusive Burst selection, includes the actor when eligible, blocks by cover and rolls only selected targets", () => {
    const power = perceptionPower("cover");
    const roll = vi.fn<() => number>().mockReturnValue(1);
    const input = request(power);
    input.targetCharacters.near.advantages = [
      { id: "evasion", advantageId: "esquiva_aprimorada", ranks: 2 },
    ];
    const result = executeCharacterDamagePerceptionArea(
      encounter("cover"),
      session(),
      input,
      roll,
    );
    const byTarget = new Map(
      result.summary.targets.map((target) => [target.targetId, target]),
    );

    expect(
      listCharacterDamagePerceptionAreaOptions(character("actor", [power])),
    ).toEqual([
      {
        powerId: "perception-damage",
        effectId: "dano",
        label: "Pulso Percebido",
        rank: 5,
        range: "perception",
        areaShape: "burst",
        radiusFeet: 30,
        perceptionSense: "visual",
        perceptionBlockMode: "cover",
        selective: false,
      },
    ]);
    expect(roll).toHaveBeenCalledTimes(3);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.summary).toMatchObject({
      mode: "area-perception",
      origin: { x: 0, y: 0 },
      radiusFeet: 30,
      perceptionSense: "visual",
      perceptionBlockMode: "cover",
    });
    expect(
      ["actor", "near", "boundary", "blocked", "far"].map((id) => [
        id,
        byTarget.get(id)?.selected,
      ]),
    ).toEqual([
      ["actor", true],
      ["near", true],
      ["boundary", true],
      ["blocked", false],
      ["far", false],
    ]);
    expect(byTarget.get("near")).toMatchObject({
      selected: true,
      resistance: { outcome: "failed", difficultyClass: 20 },
    });
    expect(byTarget.get("near")).not.toHaveProperty("dodge");
  });

  it("uses the configured concealment blocker instead of cover geometry", () => {
    const power = perceptionPower("concealment");
    const result = executeCharacterDamagePerceptionArea(
      encounter("concealment"),
      session(),
      request(power),
      vi.fn().mockReturnValue(1),
    );

    expect(
      result.summary.targets.find((target) => target.targetId === "blocked"),
    ).toMatchObject({ selected: false });
    expect(
      result.summary.targets.find((target) => target.targetId === "near"),
    ).toMatchObject({ selected: true });
  });

  it("requires and applies a Selective choice without adding Dodge", () => {
    const power = perceptionPower("cover", true);
    const roll = vi.fn<() => number>().mockReturnValue(1);
    const selectiveRequest = {
      ...request(power),
      selection: { mode: "selective", targetIds: ["actor", "near"] },
    } as Parameters<typeof executeCharacterDamagePerceptionArea>[2];
    const result = executeCharacterDamagePerceptionArea(
      encounter("cover"),
      session(),
      selectiveRequest,
      roll,
    );
    const byTarget = new Map(
      result.summary.targets.map((target) => [target.targetId, target]),
    );

    expect(
      listCharacterDamagePerceptionAreaOptions(character("actor", [power])),
    ).toMatchObject([{ selective: true }]);
    expect(
      ["actor", "near", "boundary", "blocked", "far"].map((id) => [
        id,
        byTarget.get(id)?.selected,
      ]),
    ).toEqual([
      ["actor", true],
      ["near", true],
      ["boundary", false],
      ["blocked", false],
      ["far", false],
    ]);
    expect(roll).toHaveBeenCalledTimes(2);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("allows a selective activation with an empty choice without rolling", () => {
    const power = perceptionPower("cover", true);
    const roll = vi.fn().mockReturnValue(1);
    const result = executeCharacterDamagePerceptionArea(
      encounter("cover"),
      session(),
      {
        ...request(power),
        selection: { mode: "selective", targetIds: [] },
      } as Parameters<typeof executeCharacterDamagePerceptionArea>[2],
      roll,
    );

    expect(
      result.summary.targets.filter((target) => target.selected),
    ).toHaveLength(0);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(roll).not.toHaveBeenCalled();
  });

  it("rejects missing, duplicate, unknown and non-selective choices before rolling", () => {
    const selectivePower = perceptionPower("cover", true);
    const nonSelectivePower = perceptionPower("cover");
    const roll = vi.fn().mockReturnValue(1);

    expect(() =>
      executeCharacterDamagePerceptionArea(
        encounter(),
        session(),
        request(selectivePower),
        roll,
      ),
    ).toThrow(/selection|seleção/i);
    expect(() =>
      executeCharacterDamagePerceptionArea(
        encounter(),
        session(),
        {
          ...request(selectivePower),
          selection: { mode: "selective", targetIds: ["near", "near"] },
        } as Parameters<typeof executeCharacterDamagePerceptionArea>[2],
        roll,
      ),
    ).toThrow(/selection|seleção/i);
    expect(() =>
      executeCharacterDamagePerceptionArea(
        encounter(),
        session(),
        {
          ...request(selectivePower),
          selection: { mode: "selective", targetIds: ["unknown"] },
        } as Parameters<typeof executeCharacterDamagePerceptionArea>[2],
        roll,
      ),
    ).toThrow(/selection|seleção/i);
    expect(() =>
      executeCharacterDamagePerceptionArea(
        encounter(),
        session(),
        {
          ...request(nonSelectivePower),
          selection: { mode: "selective", targetIds: ["near"] },
        } as Parameters<typeof executeCharacterDamagePerceptionArea>[2],
        roll,
      ),
    ).toThrow(/selection|seleção/i);
    expect(roll).not.toHaveBeenCalled();
  });

  it("rejects incomplete evidence or a missing derived position before consuming or rolling", () => {
    const power = perceptionPower();
    const roll = vi.fn().mockReturnValue(1);
    const incomplete = request(power, {
      perception: {
        sense: "visual",
        originPerceived: true,
        targetEvidence: [
          {
            targetId: "near",
            sense: "visual",
            targetPointPerceived: true,
          },
        ],
      },
    });

    expect(() =>
      executeCharacterDamagePerceptionArea(
        encounter(),
        session(),
        incomplete,
        roll,
      ),
    ).toThrow(/evidence|evidência/i);
    expect(roll).not.toHaveBeenCalled();

    expect(() =>
      executeCharacterDamagePerceptionArea(
        encounter("cover", "far"),
        session(),
        request(power),
        roll,
      ),
    ).toThrow(/position|posição/i);
    expect(roll).not.toHaveBeenCalled();
  });

  it("rejects Include Self because Perception Area is not Close Area", () => {
    const power = perceptionPower("cover", false, true);
    const roll = vi.fn().mockReturnValue(1);

    expect(
      listCharacterDamagePerceptionAreaOptions(character("actor", [power])),
    ).toEqual([]);
    expect(() =>
      executeCharacterDamagePerceptionArea(
        encounter(),
        session(),
        request(power),
        roll,
      ),
    ).toThrow(/afeta-usuario|include self|supported/i);
    expect(roll).not.toHaveBeenCalled();
  });
});
