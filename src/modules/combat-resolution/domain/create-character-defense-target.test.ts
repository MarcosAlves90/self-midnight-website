import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import type { CharacterDefenseId } from "../../character-defense";
import { resolveAttack } from "./resolve-combat";
import {
  createCharacterDefenseTarget,
  type CharacterDefenseTargetRequest,
} from "./create-character-defense-target";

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

const request = (
  defense: CharacterDefenseId,
): CharacterDefenseTargetRequest => ({
  character,
  defense,
});

describe("createCharacterDefenseTarget", () => {
  it.each([
    ["aparar", "Aparar", 16],
    ["esquiva", "Esquiva", 16],
    ["fortitude", "Fortitude", 17],
    ["resistencia", "Resistência", 18],
    ["vontade", "Vontade", 15],
  ] as const)(
    "creates a canonical %s defense target",
    (defense, label, value) => {
      expect(createCharacterDefenseTarget(request(defense))).toEqual({
        label,
        value,
        kind: "defesa",
      });
    },
  );

  it("returns a target consumable by resolveAttack", () => {
    const targetDefense = createCharacterDefenseTarget(request("esquiva"));

    const result = resolveAttack(
      {
        attackerId: "hero-1",
        targetId: "villain-1",
        effectId: "strike-1",
        modifiers: [{ label: "Ataque", value: 2 }],
        targetDefense,
      },
      () => 10,
    );

    expect(result.check.request.target).toBe(targetDefense);
    expect(result.check.total).toBe(12);
    expect(result.check.margin).toBe(-4);
  });

  it("projects weakened VIG into Fortitude and Resistência targets", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "weaken-vigor",
        participantId: "villain-1",
        traitId: "VIG",
        points: 2,
        maximum: 5,
      },
    }).state;

    expect(
      createCharacterDefenseTarget({
        ...request("fortitude"),
        session,
        participantId: "villain-1",
      }),
    ).toMatchObject({ label: "Fortitude", value: 15, kind: "defesa" });
    expect(
      createCharacterDefenseTarget({
        ...request("resistencia"),
        session,
        participantId: "villain-1",
      }),
    ).toMatchObject({ label: "Resistência", value: 16, kind: "defesa" });
    expect(
      createCharacterDefenseTarget({
        ...request("esquiva"),
        session,
        participantId: "villain-1",
      }),
    ).toMatchObject({ label: "Esquiva", value: 16, kind: "defesa" });
  });

  it.each(["indefeso", "defenseless"] as const)(
    "projects %s into defenseless attack targets",
    (conditionId) => {
      const session = applySessionEvent(createSessionState(), {
        type: "apply-condition",
        condition: {
          id: "defenseless-1",
          participantId: "villain-1",
          conditionId,
          label: conditionId,
          components: ["defesa-ativa"],
        },
      }).state;

      expect(
        createCharacterDefenseTarget({
          ...request("esquiva"),
          session,
          participantId: "villain-1",
        }),
      ).toEqual({
        label: "Esquiva",
        value: 10,
        kind: "defesa",
        defenseless: true,
      });
    },
  );

  it("projects Asleep as a defenseless active-defense target", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "asleep-1",
        participantId: "villain-1",
        conditionId: "adormecido",
        label: "Adormecido",
        components: ["condition"],
      },
    }).state;

    expect(
      createCharacterDefenseTarget({
        ...request("esquiva"),
        session,
        participantId: "villain-1",
      }),
    ).toEqual({
      label: "Esquiva",
      value: 10,
      kind: "defesa",
      defenseless: true,
    });
  });

  it.each(["incapacitado", "moribundo", "incapacitated", "dying"] as const)(
    "projects %s as a defenseless active-defense target",
    (conditionId) => {
      const session = applySessionEvent(createSessionState(), {
        type: "apply-condition",
        condition: {
          id: `${conditionId}-1`,
          participantId: "villain-1",
          conditionId,
          label: conditionId,
          components: ["condition"],
        },
      }).state;

      expect(
        createCharacterDefenseTarget({
          ...request("esquiva"),
          session,
          participantId: "villain-1",
        }),
      ).toEqual({
        label: "Esquiva",
        value: 10,
        kind: "defesa",
        defenseless: true,
      });
    },
  );

  it("rejects an unknown defense and an incomplete session pair", () => {
    expect(() =>
      createCharacterDefenseTarget({
        ...request("aparar"),
        defense: "defesa-invalida" as CharacterDefenseId,
      }),
    ).toThrow("defense is invalid");

    expect(() =>
      createCharacterDefenseTarget({
        ...request("aparar"),
        session: createSessionState(),
      }),
    ).toThrow("session and participant id");
  });
});
