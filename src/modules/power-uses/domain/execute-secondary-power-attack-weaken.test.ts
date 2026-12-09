import { setEncounterSecondChanceApproval } from "@/modules/encounter-state/domain/second-chance-approvals";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { describe, expect, it, vi } from "vitest";

import { createSessionState } from "../../session-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import {
  executeSecondaryPowerAttackWithWeaken,
  type SecondaryWeakenRequest,
} from "./execute-secondary-power-attack-weaken";

const effect: Effect = {
  id: "enfraquecer",
  name: "Enfraquecer",
  baseCost: 1,
  description: "Reduz uma característica",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const secondaryPower: Power = {
  id: "secondary-weaken-power",
  name: "Dreno retardado",
  effects: [effect],
  rank: 5,
  descriptors: [],
  modifiers: [
    {
      id: "secondary-effect-1",
      modifierId: "efeito-secundario",
      modifier: {
        id: "efeito-secundario",
        name: "Efeito Secundário",
        type: "extra",
        costPerRank: 1,
        description: "Repete o efeito no turno seguinte.",
      },
    } satisfies ModifierInstance,
  ],
  effectOptions: {
    enfraquecer: {
      enfraquecerResistencia: "fortitude",
      enfraquecerAlvo: "forca",
    },
  },
};

function request(): SecondaryWeakenRequest {
  return {
    use: {
      power: secondaryPower,
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "enfraquecer", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
    },
    traitId: "forca",
    resistanceModifiers: [],
    initialTurnKey: "1:hero-1",
  };
}

describe("executeSecondaryPowerAttackWithWeaken", () => {
  it("resolves delayed Weaken at full rank without a new attack", () => {
    const session = createSessionState();
    const roller = vi.fn(() => 1);
    const secondary = request();

    const result = executeSecondaryPowerAttackWithWeaken(
      session,
      secondary,
      roller,
    );

    expect(result.request).toBe(secondary);
    expect(result.resistance.request.difficulty.value).toBe(15);
    expect(result.resistance.outcome).toBe("failed");
    expect(result.lostPoints).toBe(5);
    expect(result.weakenedTrait).toMatchObject({
      participantId: "villain-1",
      traitId: "forca",
      points: 5,
    });
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("uses a split effect rank when the delayed request carries one", () => {
    const secondary = { ...request(), effectRank: 2 } as SecondaryWeakenRequest;
    const roller = vi.fn(() => 1);

    const result = executeSecondaryPowerAttackWithWeaken(
      createSessionState(),
      secondary,
      roller,
    );

    expect(result.resistance.request.difficulty.value).toBe(12);
    expect(result.lostPoints).toBe(2);
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("requires the Secondary Effect modifier before rolling", () => {
    const secondary = request();
    const invalidRequest = {
      ...secondary,
      use: {
        ...secondary.use,
        power: { ...secondaryPower, modifiers: [] },
      },
    } as SecondaryWeakenRequest;
    const roller = vi.fn(() => 1);

    expect(() =>
      executeSecondaryPowerAttackWithWeaken(
        createSessionState(),
        invalidRequest,
        roller,
      ),
    ).toThrow("requires efeito-secundario");
    expect(roller).not.toHaveBeenCalled();
  });
});

it.each([true, false])("resolves the delayed resistance using current scope and no new attack: %s", (matching) => {
  const id = "villain-1";
  const focus = { kind: "effect", effectId: "enfraquecer", descriptor: "shadow" } as const;
  const sheet = { id: "sheet", userId: id, attributes: [], defenses: {
    aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0,
  }, advantages: [{ id: "sc", advantageId: "segunda_chance", ranks: 1, secondChanceFocuses: [focus] }] };
  const scene = applyEncounterEvent(createEncounterState("fixture"), { type: "add-participant",
    participant: { id, label: id, initiative: 1, characterId: sheet.id },
  }).state;
  const approved = setEncounterSecondChanceApproval(scene, id, sheet, focus, true);
  const original = request();
  const roll = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(20);
  const result = executeSecondaryPowerAttackWithWeaken(createSessionState(), {
    ...original, targetCharacter: sheet, use: { ...original.use, power: {
      ...original.use.power, descriptors: [matching ? "shadow" : "wind"],
    } },
  }, roll, approved);
  expect(result.resistance.outcome).toBe(matching ? "resisted" : "failed");
  expect(roll).toHaveBeenCalledTimes(matching ? 2 : 1);
});
