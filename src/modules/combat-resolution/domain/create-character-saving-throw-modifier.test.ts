import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import type { CharacterDefenseId } from "../../character-defense";
import type { Effect, Power } from "../../powers";
import { resolveSavingThrow } from "./resolve-combat";
import type { SavingThrowKind } from "./types";
import {
  createCharacterSavingThrowModifier,
  type CharacterSavingThrowModifierRequest,
} from "./create-character-saving-throw-modifier";

const character = {
  attributes: [
    { id: "LUT", value: 4 },
    { id: "AGI", value: 5 },
    { id: "VIG", value: 3 },
    { id: "PRO", value: 2 },
  ],
  defenses: {
    aparar: 2,
    esquiva: 1,
    fortitude: 4,
    resistencia: 5,
    vontade: 3,
  },
};

const protectionEffect: Effect = {
  id: "protecao",
  name: "Proteção",
  baseCost: 1,
  description: "Bônus de Toughness",
  category: "defesa",
  action: "nenhuma",
  range: "pessoal",
  duration: "permanente",
};

const protectionPower: Power = {
  id: "protection-1",
  name: "Armadura",
  effects: [protectionEffect],
  rank: 4,
  descriptors: [],
  modifiers: [],
};

const request = (
  save: SavingThrowKind,
): CharacterSavingThrowModifierRequest => ({
  character,
  save,
});

describe("createCharacterSavingThrowModifier", () => {
  it.each([
    ["fortitude", "Fortitude", 7],
    ["resistencia", "Resistência", 8],
    ["vontade", "Vontade", 5],
  ] as const)("creates a canonical %s modifier", (save, label, value) => {
    expect(createCharacterSavingThrowModifier(request(save))).toEqual({
      label,
      value,
    });
  });

  it("returns a modifier consumable by resolveSavingThrow", () => {
    const modifier = createCharacterSavingThrowModifier(request("fortitude"));

    const result = resolveSavingThrow(
      {
        attackerId: "villain-1",
        targetId: "hero-1",
        effectId: "stun-1",
        save: "fortitude",
        modifiers: [modifier],
        difficulty: { label: "CD do efeito", value: 15, kind: "cd" },
      },
      () => 10,
    );

    expect(result.check.request.modifiers).toEqual([modifier]);
    expect(result.check.total).toBe(17);
    expect(result.check.margin).toBe(2);
    expect(result.outcome).toBe("resisted");
  });

  it("projects weakened VIG into Fortitude and Resistência modifiers", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "weaken-vigor",
        participantId: "hero-1",
        traitId: "VIG",
        points: 2,
        maximum: 5,
      },
    }).state;

    expect(
      createCharacterSavingThrowModifier({
        ...request("fortitude"),
        session,
        participantId: "hero-1",
      }),
    ).toEqual({ label: "Fortitude", value: 6 });
    expect(
      createCharacterSavingThrowModifier({
        ...request("resistencia"),
        session,
        participantId: "hero-1",
      }),
    ).toEqual({ label: "Resistência", value: 7 });
    expect(
      createCharacterSavingThrowModifier({
        ...request("vontade"),
        session,
        participantId: "hero-1",
      }),
    ).toEqual({ label: "Vontade", value: 5 });
  });

  it("uses Protection and Defensive Roll only for the Resistência modifier", () => {
    const protectedCharacter = {
      ...character,
      powers: [protectionPower],
      advantages: [
        { id: "advantage-1", advantageId: "rolamento_defensivo", ranks: 2 },
      ],
    };

    expect(
      createCharacterSavingThrowModifier({
        character: protectedCharacter,
        save: "resistencia",
      }),
    ).toEqual({ label: "Resistência", value: 14 });
    expect(
      createCharacterSavingThrowModifier({
        character: protectedCharacter,
        save: "fortitude",
      }),
    ).toEqual({ label: "Fortitude", value: 7 });
  });

  it("suppresses Defensive Roll in an active-defense-disabled condition", () => {
    const protectedCharacter = {
      ...character,
      advantages: [
        { id: "advantage-1", advantageId: "rolamento_defensivo", ranks: 2 },
      ],
    };
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "vulneravel:hero-1",
        participantId: "hero-1",
        conditionId: "vulneravel",
        label: "Vulnerável",
        components: ["condition"],
      },
    }).state;

    expect(
      createCharacterSavingThrowModifier({
        character: protectedCharacter,
        save: "resistencia",
        session,
        participantId: "hero-1",
      }),
    ).toEqual({ label: "Resistência", value: 8 });
  });

  it("rejects an unknown save and an incomplete session pair", () => {
    expect(() =>
      createCharacterSavingThrowModifier({
        ...request("fortitude"),
        save: "save-invalido" as SavingThrowKind,
      }),
    ).toThrow("save is invalid");

    expect(() =>
      createCharacterSavingThrowModifier({
        ...request("vontade"),
        session: createSessionState(),
      }),
    ).toThrow("session and participant id");
  });

  it("does not confuse an attack defense id with a saving throw", () => {
    expect(() =>
      createCharacterSavingThrowModifier({
        ...request("fortitude"),
        save: "esquiva" as unknown as SavingThrowKind & CharacterDefenseId,
      }),
    ).toThrow("save is invalid");
  });
});
