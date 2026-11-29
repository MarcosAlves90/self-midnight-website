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
  type WeakenedTraitRecoveryPolicy,
} from "../../session-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import { EFFECT_SPECIFIC_EXTRAS } from "@/lib/powers/modifiers";
import {
  executePowerAttackWithWeaken,
  type PowerAttackWithWeakenRequest,
} from "./execute-power-attack-weaken";
import { executeConcentrationPowerWeaken as publicExecutor } from "../index";
import {
  createConcentrationPowerWeakenRequest,
  executeConcentrationPowerWeaken,
  type ConcentrationPowerWeakenRequest,
} from "./execute-concentration-power-weaken";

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

const concentrationModifier: ModifierInstance = {
  id: "concentration-weaken-1",
  modifierId: "concentracao-enfraquecer",
  modifier: {
    id: "concentracao-enfraquecer",
    name: "Concentração",
    type: "extra",
    costPerRank: 1,
    appliesTo: ["enfraquecer"],
    description: "Mantém o Enfraquecer com uma ação padrão.",
  },
};

const concentrationPower: Power = {
  id: "power-concentration-weaken-1",
  name: "Dreno persistente",
  effects: [effect],
  rank: 5,
  descriptors: ["sombrio"],
  modifiers: [
    concentrationModifier,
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
  effectOptions: {
    enfraquecer: {
      enfraquecerResistencia: "fortitude",
      enfraquecerAlvo: "forca",
    },
  },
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

function concentrationAttackRequest(): PowerAttackWithWeakenRequest {
  return {
    use: {
      power: concentrationPower,
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "enfraquecer", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
    },
    traitId: "forca",
    resistanceModifiers: [],
  };
}

function concentrationRequest(
  overrides: Partial<ConcentrationPowerWeakenRequest> = {},
): ConcentrationPowerWeakenRequest {
  return {
    power: concentrationPower,
    actorId: "hero-1",
    targetId: "villain-1",
    effectId: "enfraquecer",
    traitId: "forca",
    resistanceModifiers: [],
    ...overrides,
  };
}

function sessionWithConcentrationTrait(
  points = 1,
  concentration = true,
  maximum = concentrationPower.rank,
  recoveryPolicy?: WeakenedTraitRecoveryPolicy,
): SessionState {
  const weakenedTrait = {
    id: `power:${concentrationPower.id}:effect:enfraquecer:trait:forca`,
    participantId: "villain-1",
    traitId: "forca",
    points,
    maximum,
    source: `power:${concentrationPower.id}:effect:enfraquecer`,
    descriptors: ["sombrio"],
    concentration,
    ...(recoveryPolicy === undefined ? {} : { recoveryPolicy }),
  } as WeakenedTrait;
  return applySessionEvent(createSessionState(), {
    type: "apply-weakened-trait",
    weakenedTrait,
  }).state;
}

function objectSession(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "villain-1",
    kind: "object",
  }).state;
}

describe("executeConcentrationPowerWeaken", () => {
  it("is available from the public power-uses barrel", () => {
    expect(publicExecutor).toBe(executeConcentrationPowerWeaken);
  });

  it("marks an initial failed Weaken as concentration-active", () => {
    const result = executePowerAttackWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      concentrationAttackRequest(),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    expect(result.weakenedTrait).toEqual(
      expect.objectContaining({ concentration: true }),
    );
  });

  it("maintains Concentration Weaken with one save and one standard action", () => {
    const rollD20 = vi.fn(() => 10);
    const result = executeConcentrationPowerWeaken(
      createStartedEncounter(),
      sessionWithConcentrationTrait(),
      concentrationRequest(),
      rollD20,
    );

    expect(result.status).toBe("maintained");
    expect(result.lostPoints).toBe(4);
    expect(result.weakenedTrait?.points).toBe(5);
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(rollD20).toHaveBeenCalledTimes(1);
  });

  it("preserves the stored recovery policy during maintenance", () => {
    const result = executeConcentrationPowerWeaken(
      createStartedEncounter(),
      sessionWithConcentrationTrait(1, true, concentrationPower.rank, "manual"),
      concentrationRequest(),
      () => 10,
    );

    expect(result.weakenedTrait).toMatchObject({ recoveryPolicy: "manual" });
  });

  it("keeps the stored effective rank for an insubstantial maintenance save", () => {
    const result = executeConcentrationPowerWeaken(
      createStartedEncounter(),
      sessionWithConcentrationTrait(1, true, 2),
      concentrationRequest({ targetIsInsubstantial: true }),
      () => 1,
    );

    expect(result.resistance.request.difficulty).toMatchObject({ value: 12 });
  });

  it("keeps concentration after a successful resistance without restoring points", () => {
    const result = executeConcentrationPowerWeaken(
      createStartedEncounter(),
      sessionWithConcentrationTrait(),
      concentrationRequest(),
      () => 20,
    );

    expect(result.status).toBe("resisted");
    expect(result.weakenedTrait).toHaveProperty("concentration", true);
    expect(result.weakenedTrait?.points).toBe(1);
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
  });

  it("can maintain an initial hit even when the first save did not weaken a trait", () => {
    const initialRequest = concentrationAttackRequest();
    const seed = createConcentrationPowerWeakenRequest(initialRequest, {
      status: "resisted",
      lostPoints: 0,
      weakenedTrait: null,
    }, { confirmedInitialHit: true });
    expect(seed?.confirmedHitRank).toBe(5);
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant", participantId: "villain-1", kind: "character",
    }).state;
    const maintained = executeConcentrationPowerWeaken(createStartedEncounter(), session, seed!, () => 10);
    expect(maintained.status).toBe("maintained");
    expect(maintained.weakenedTrait).toMatchObject({ traitId: "forca", points: 5, maximum: 5, concentration: true });
    expect(createConcentrationPowerWeakenRequest(initialRequest, {
      status: "miss", lostPoints: 0, weakenedTrait: null,
    }, { confirmedInitialHit: true })).toBeUndefined();
  });

  it("keeps concentration active when a failed save is already capped", () => {
    const result = executeConcentrationPowerWeaken(
      createStartedEncounter(),
      sessionWithConcentrationTrait(5),
      concentrationRequest(),
      () => 10,
    );

    expect(result.status).toBe("capped");
    expect(result.lostPoints).toBe(0);
    expect(result.weakenedTrait).toEqual(
      expect.objectContaining({ points: 5, concentration: true }),
    );
    expect(result.events).toEqual([]);
  });

  it("keeps concentration active without weakening an explicitly debilitated ability", () => {
    const session = applySessionEvent(sessionWithConcentrationTrait(1), {
      type: "apply-condition",
      condition: {
        id: "debilitated-strength-1",
        participantId: "villain-1",
        conditionId: "debilitated-strength",
        label: "Debilitated Strength",
        components: ["debilitated"],
      },
    }).state;
    const result = executeConcentrationPowerWeaken(
      createStartedEncounter(),
      session,
      concentrationRequest(),
      () => 10,
    );

    expect(result.status).toBe("capped");
    expect(result.lostPoints).toBe(0);
    expect(result.weakenedTrait).toEqual(
      expect.objectContaining({ points: 1, concentration: true }),
    );
    expect(result.events).toEqual([]);
  });

  it("requires an active concentration ledger before rolling or spending", () => {
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executeConcentrationPowerWeaken(
        createStartedEncounter(),
        sessionWithConcentrationTrait(1, false),
        concentrationRequest(),
        rollD20,
      ),
    ).toThrow("concentration weaken target has no active effect");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("consumes a matching temporary modifier once for the maintenance save", () => {
    const session = applySessionEvent(sessionWithConcentrationTrait(), {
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

    const result = executeConcentrationPowerWeaken(
      createStartedEncounter(),
      session,
      concentrationRequest(),
      vi.fn(() => 10),
    );

    expect(result.resistance.check.total).toBe(11);
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [],
    );
    expect(
      result.events.filter(
        (event) => event.type === "remove-temporary-modifier",
      ),
    ).toHaveLength(1);
  });

  it("rejects an object target without Affects Objects before rolling", () => {
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executeConcentrationPowerWeaken(
        createStartedEncounter(),
        objectSession(),
        concentrationRequest(),
        rollD20,
      ),
    ).toThrow("power weaken requires afeta-objetos for object target");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("exposes Concentration Weaken as a distinct priced extra", () => {
    expect(EFFECT_SPECIFIC_EXTRAS).toContainEqual({
      id: "concentracao-enfraquecer",
      name: "Concentração",
      type: "extra",
      costPerRank: 1,
      appliesTo: ["enfraquecer"],
      description: expect.any(String),
    });
  });
});
