import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type SessionState,
  type WeakenedTrait,
} from "../../session-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import { EFFECT_SPECIFIC_EXTRAS } from "../../../lib/powers/modifiers";
import { executePowerAttackWithSimultaneousWeaken as publicExecutor } from "../index";
import {
  executePowerAttackWithSimultaneousWeaken,
  type SimultaneousPowerAttackWithWeakenRequest,
} from "./execute-power-attack-simultaneous-weaken";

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

function modifierInstance(
  id: string,
  modifierId: "amplo" | "simultaneo" | "preciso-enfraquecer" | "progressiva",
): ModifierInstance {
  return {
    id,
    modifierId,
    modifier: {
      id: modifierId,
      name: modifierId,
      type: "extra",
      costPerRank: 1,
      appliesTo: ["enfraquecer"],
      description: modifierId,
    },
  };
}

const simultaneousPower: Power = {
  id: "power-simultaneous-weaken-1",
  name: "Dreno amplo",
  effects: [effect],
  rank: 5,
  descriptors: ["sombrio"],
  modifiers: [
    modifierInstance("broad-1", "amplo"),
    modifierInstance("simultaneous-1", "simultaneo"),
  ],
  effectOptions: {
    enfraquecer: {
      enfraquecerResistencia: "fortitude",
      enfraquecerAlvo: "forca",
    },
  },
};

const missingBroadPower: Power = {
  ...simultaneousPower,
  id: "power-simultaneous-without-broad",
  modifiers: [modifierInstance("simultaneous-1", "simultaneo")],
};

const missingSimultaneousPower: Power = {
  ...simultaneousPower,
  id: "power-broad-without-simultaneous",
  modifiers: [modifierInstance("broad-1", "amplo")],
};

const precisePower: Power = {
  ...simultaneousPower,
  id: "power-precise-simultaneous-weaken-1",
  modifiers: [
    modifierInstance("broad-1", "amplo"),
    modifierInstance("simultaneous-1", "simultaneo"),
    modifierInstance("precise-1", "preciso-enfraquecer"),
  ],
};

const progressiveSimultaneousPower: Power = {
  ...simultaneousPower,
  id: "power-progressive-simultaneous-weaken-1",
  modifiers: [
    ...simultaneousPower.modifiers,
    modifierInstance("progressive-1", "progressiva"),
  ],
};

const insubstantialSimultaneousPower: Power = {
  ...simultaneousPower,
  id: "power-simultaneous-insubstantial-weaken-1",
  modifiers: [
    ...simultaneousPower.modifiers,
    {
      id: "afeta-intangivel-1",
      modifierId: "afeta-intangivel",
      modifier: {
        id: "afeta-intangivel",
        name: "Afeta Intangível",
        type: "extra",
        costPerRank: 1,
        isFlat: true,
        description: "Funciona contra alvos intangíveis.",
      },
    } satisfies ModifierInstance,
  ],
};

function createStartedEncounter() {
  let encounter = createEncounterState("encounter-1");
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  }).state;
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "villain-1", label: "Vilão", initiative: 5 },
  }).state;
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function simultaneousRequest(
  overrides: Partial<SimultaneousPowerAttackWithWeakenRequest> = {},
): SimultaneousPowerAttackWithWeakenRequest {
  return {
    use: {
      power: simultaneousPower,
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "enfraquecer", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
    },
    traitIds: ["forca", "agilidade"],
    resistanceModifiers: [],
    ...overrides,
  };
}

function sessionWithWeakenedTraits(
  values: Record<string, number>,
): SessionState {
  let session = createSessionState();
  for (const [traitId, points] of Object.entries(values)) {
    const weakenedTrait: WeakenedTrait = {
      id: `power:${simultaneousPower.id}:effect:enfraquecer:trait:${traitId}`,
      participantId: "villain-1",
      traitId,
      points,
      maximum: simultaneousPower.rank,
      source: `power:${simultaneousPower.id}:effect:enfraquecer`,
      descriptors: ["sombrio"],
    };
    session = applySessionEvent(session, {
      type: "apply-weakened-trait",
      weakenedTrait,
    }).state;
  }
  return session;
}

function objectSession(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "villain-1",
    kind: "object",
  }).state;
}

function explicitlyDebilitatedStrengthSession(): SessionState {
  const registered = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "villain-1",
    kind: "character",
  }).state;
  return applySessionEvent(registered, {
    type: "apply-condition",
    condition: {
      id: "debilitated-strength-1",
      participantId: "villain-1",
      conditionId: "debilitated-strength",
      label: "Debilitated Strength",
      components: ["debilitated"],
    },
  }).state;
}

describe("executePowerAttackWithSimultaneousWeaken", () => {
  it("is available from the public power-uses barrel", () => {
    expect(publicExecutor).toBe(executePowerAttackWithSimultaneousWeaken);
  });

  it("applies one failed-save margin to every selected trait", () => {
    const result = executePowerAttackWithSimultaneousWeaken(
      createStartedEncounter(),
      createSessionState(),
      simultaneousRequest(),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    expect(result.status).toBe("weakened");
    expect(result.lostPoints).toBe(6);
    expect(
      result.weakenedTraits.map((trait) => [trait.traitId, trait.points]),
    ).toEqual([
      ["forca", 3],
      ["agilidade", 3],
    ]);
    expect(
      result.events
        .filter((event) => event.type === "apply-weakened-trait")
        .map((event) => event.weakenedTrait.traitId),
    ).toEqual(["forca", "agilidade"]);
    expect(result.events).toHaveLength(2);
  });

  it("publishes one maintenance schedule after a progressive shared loss", () => {
    const result = executePowerAttackWithSimultaneousWeaken(
      createStartedEncounter(),
      createSessionState(),
      simultaneousRequest({
        use: {
          ...simultaneousRequest().use,
          power: progressiveSimultaneousPower,
        },
      }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    expect(result.progressiveSimultaneousWeakenSchedule).toMatchObject({
      initialTurnKey: "1:hero-1",
      dueTurnKey: "1:villain-1",
      request: {
        actorId: "hero-1",
        targetId: "villain-1",
        traitIds: ["forca", "agilidade"],
      },
    });
  });

  it("uses the effective half rank for every selected insubstantial trait", () => {
    const result = executePowerAttackWithSimultaneousWeaken(
      createStartedEncounter(),
      createSessionState(),
      simultaneousRequest({
        use: {
          ...simultaneousRequest().use,
          power: insubstantialSimultaneousPower,
        },
        targetIsInsubstantial: true,
      }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(1),
    );

    expect(result.resistance?.request.difficulty).toMatchObject({ value: 12 });
    expect(result.weakenedTraits).toEqual([
      expect.objectContaining({ traitId: "forca", maximum: 2 }),
      expect.objectContaining({ traitId: "agilidade", maximum: 2 }),
    ]);
  });

  it("caps each selected trait independently using the same margin", () => {
    const before = sessionWithWeakenedTraits({ forca: 4 });
    const result = executePowerAttackWithSimultaneousWeaken(
      createStartedEncounter(),
      before,
      simultaneousRequest(),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    expect(result.lostPoints).toBe(4);
    expect(result.weakenedTraits).toEqual([
      expect.objectContaining({ traitId: "forca", points: 5 }),
      expect.objectContaining({ traitId: "agilidade", points: 3 }),
    ]);
    expect(before).toEqual(sessionWithWeakenedTraits({ forca: 4 }));
  });

  it("propagates one explicit recovery policy to each selected trait", () => {
    const result = executePowerAttackWithSimultaneousWeaken(
      createStartedEncounter(),
      createSessionState(),
      simultaneousRequest({ recoveryPolicy: "manual" }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(1),
    );

    expect(result.weakenedTraits).toEqual([
      expect.objectContaining({ traitId: "forca", recoveryPolicy: "manual" }),
      expect.objectContaining({
        traitId: "agilidade",
        recoveryPolicy: "manual",
      }),
    ]);
  });

  it("performs one attack and one resistance roll", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(20);
    const result = executePowerAttackWithSimultaneousWeaken(
      createStartedEncounter(),
      createSessionState(),
      simultaneousRequest(),
      rollD20,
    );

    expect(result.status).toBe("resisted");
    expect(rollD20).toHaveBeenCalledTimes(2);
    expect(result.weakenedTraits).toEqual([]);
    expect(result.events).toEqual([]);
  });

  it("consumes a matching temporary modifier once for the shared save", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-temporary-modifier",
      modifier: {
        id: "save-bonus-1",
        participantId: "villain-1",
        label: "Cobertura parcial",
        value: 1,
        appliesTo: ["salvamento"],
        consumption: "next-applicable-check",
      },
    }).state;

    const result = executePowerAttackWithSimultaneousWeaken(
      createStartedEncounter(),
      session,
      simultaneousRequest(),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    expect(result.resistance?.check.total).toBe(13);
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [],
    );
    expect(
      result.events.filter(
        (event) => event.type === "remove-temporary-modifier",
      ),
    ).toHaveLength(1);
  });

  it("does not roll resistance after a missed attack", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(1);
    const result = executePowerAttackWithSimultaneousWeaken(
      createStartedEncounter(),
      createSessionState(),
      simultaneousRequest(),
      rollD20,
    );

    expect(result.status).toBe("miss");
    expect(result.resistance).toBeNull();
    expect(result.weakenedTraits).toEqual([]);
    expect(rollD20).toHaveBeenCalledTimes(1);
  });

  it("reports capped when every selected trait already reached the rank", () => {
    const result = executePowerAttackWithSimultaneousWeaken(
      createStartedEncounter(),
      sessionWithWeakenedTraits({ forca: 5, agilidade: 5 }),
      simultaneousRequest(),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    expect(result.status).toBe("capped");
    expect(result.lostPoints).toBe(0);
    expect(result.weakenedTraits).toEqual([]);
    expect(result.events).toEqual([]);
  });

  it("does not apply a new loss to an explicitly debilitated ability", () => {
    const result = executePowerAttackWithSimultaneousWeaken(
      createStartedEncounter(),
      explicitlyDebilitatedStrengthSession(),
      simultaneousRequest({ traitIds: ["forca"] }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    expect(result.status).toBe("capped");
    expect(result.lostPoints).toBe(0);
    expect(result.weakenedTraits).toEqual([]);
  });

  it.each([
    ["empty", []],
    ["duplicate", ["forca", "forca"]],
  ])("rejects %s trait ids before rolling", (_label, traitIds) => {
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executePowerAttackWithSimultaneousWeaken(
        createStartedEncounter(),
        createSessionState(),
        simultaneousRequest({ traitIds }),
        rollD20,
      ),
    ).toThrow();
    expect(rollD20).not.toHaveBeenCalled();
  });

  it.each([
    [missingBroadPower, "broad"],
    [missingSimultaneousPower, "simultaneous"],
  ])("requires the %s modifier before rolling", (power, _label) => {
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executePowerAttackWithSimultaneousWeaken(
        createStartedEncounter(),
        createSessionState(),
        simultaneousRequest({ use: { ...simultaneousRequest().use, power } }),
        rollD20,
      ),
    ).toThrow();
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects an object target without Affects Objects before rolling", () => {
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executePowerAttackWithSimultaneousWeaken(
        createStartedEncounter(),
        objectSession(),
        simultaneousRequest(),
        rollD20,
      ),
    ).toThrow("power weaken requires afeta-objetos for object target");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("allows Precise to select a subset of the explicit Broad trait set", () => {
    const result = executePowerAttackWithSimultaneousWeaken(
      createStartedEncounter(),
      createSessionState(),
      simultaneousRequest({
        use: { ...simultaneousRequest().use, power: precisePower },
        traitIds: ["forca"],
        availableTraitIds: ["forca", "agilidade"],
      }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    expect(result.weakenedTraits.map((trait) => trait.traitId)).toEqual([
      "forca",
    ]);
  });

  it("rejects a partial available set without Precise before rolling", () => {
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executePowerAttackWithSimultaneousWeaken(
        createStartedEncounter(),
        createSessionState(),
        simultaneousRequest({
          traitIds: ["forca"],
          availableTraitIds: ["forca", "agilidade"],
        }),
        rollD20,
      ),
    ).toThrow("precise weaken requires complete trait set");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("requires an available set when Precise is selected", () => {
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executePowerAttackWithSimultaneousWeaken(
        createStartedEncounter(),
        createSessionState(),
        simultaneousRequest({
          use: { ...simultaneousRequest().use, power: precisePower },
          traitIds: ["forca"],
        }),
        rollD20,
      ),
    ).toThrow("precise weaken requires available trait ids");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects a Precise selection outside the available set", () => {
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executePowerAttackWithSimultaneousWeaken(
        createStartedEncounter(),
        createSessionState(),
        simultaneousRequest({
          use: { ...simultaneousRequest().use, power: precisePower },
          traitIds: ["presenca"],
          availableTraitIds: ["forca", "agilidade"],
        }),
        rollD20,
      ),
    ).toThrow("precise weaken trait ids must be available");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("catalogs Precise Weaken as a flat effect-specific extra", () => {
    const modifier = EFFECT_SPECIFIC_EXTRAS.find(
      (candidate) => candidate.id === "preciso-enfraquecer",
    );

    expect(modifier).toMatchObject({
      id: "preciso-enfraquecer",
      type: "extra",
      costPerRank: 1,
      isFlat: true,
      appliesTo: ["enfraquecer"],
    });
  });
});
