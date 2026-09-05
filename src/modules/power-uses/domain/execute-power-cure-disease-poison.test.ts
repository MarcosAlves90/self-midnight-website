import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
  type EncounterState,
} from "../../encounter-state";
import { executeExtraEffortPowerSavingThrow } from "../../extra-effort-uses";
import type { Effect, Power } from "../../powers";
import {
  applySessionEvent,
  createSessionState,
  type SessionState,
} from "../../session-state";
import {
  executePowerCureDiseasePoisonArea,
  executePowerCureDiseasePoison,
  executePowerSavingThrowWithConsequence,
  executePowerSavingThrowWithSession,
  type PowerCureDiseasePoisonAreaUseRequest,
  type PowerCureDiseasePoisonUseRequest,
  type PowerSavingThrowUseRequest,
} from "../../power-uses";

const cureEffect: Effect = {
  id: "cura",
  name: "Cura",
  baseCost: 2,
  description: "Recuperação",
  category: "geral",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const savingEffect: Effect = {
  id: "poison",
  name: "Veneno",
  baseCost: 1,
  description: "Efeito nocivo",
  category: "controle",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const curePower: Power = {
  id: "cure-1",
  name: "Cura",
  effects: [cureEffect],
  rank: 5,
  descriptors: ["biológico"],
  modifiers: [],
};

const cureAreaPower: Power = {
  ...curePower,
  id: "cure-area-1",
  modifiers: [
    {
      id: "area",
      modifierId: "area",
      modifier: {
        id: "area",
        name: "Área",
        type: "extra",
        costPerRank: 1,
        description: "Vários alvos",
      },
    },
  ],
};

const diseasePower: Power = {
  id: "disease-1",
  name: "Doença",
  effects: [savingEffect],
  rank: 5,
  descriptors: ["doença"],
  modifiers: [],
};

function createStartedEncounter(): EncounterState {
  let state = createEncounterState("encounter-1");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  }).state;
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "villain-1", label: "Vilão", initiative: 5 },
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function createSession(): SessionState {
  return {
    participants: {
      "hero-1": {
        conditions: [],
        damage: 0,
        fatigue: 0,
        heroPoints: 1,
        extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
        temporaryModifiers: [],
      },
      "villain-1": {
        conditions: [],
        damage: 0,
        fatigue: 0,
        heroPoints: 1,
        extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
        temporaryModifiers: [],
      },
    },
  };
}

function cureRequest(
  overrides: Partial<PowerCureDiseasePoisonUseRequest> = {},
): PowerCureDiseasePoisonUseRequest {
  return {
    power: curePower,
    actorId: "hero-1",
    targetId: "villain-1",
    rule: { effectId: "cura", actionType: "standard" },
    ...overrides,
  };
}

function areaCureRequest(
  overrides: Partial<PowerCureDiseasePoisonAreaUseRequest> = {},
): PowerCureDiseasePoisonAreaUseRequest {
  return {
    power: cureAreaPower,
    actorId: "hero-1",
    targetIds: ["hero-1", "villain-1"],
    rule: { effectId: "cura", actionType: "standard" },
    ...overrides,
  };
}

function savingRequest(
  overrides: Partial<PowerSavingThrowUseRequest> = {},
): PowerSavingThrowUseRequest {
  return {
    power: diseasePower,
    actorId: "hero-1",
    targetId: "villain-1",
    rule: {
      effectId: "poison",
      actionType: "standard",
      save: "fortitude",
    },
    modifiers: [],
    difficulty: { label: "CD", value: 15, kind: "cd" },
    ...overrides,
  };
}

function addProtection(state: SessionState): SessionState {
  return applySessionEvent(state, {
    type: "apply-temporary-modifier",
    modifier: {
      id: "cure:disease-poison:villain-1:1",
      participantId: "villain-1",
      label: "Cura contra doença e veneno",
      value: 5,
      appliesTo: ["salvamento"],
      appliesToDescriptors: ["doença", "veneno"],
      consumption: "next-applicable-check",
      source: "cure:disease-poison",
    },
  }).state;
}

function addImpaired(state: SessionState): SessionState {
  return applySessionEvent(state, {
    type: "apply-condition",
    condition: {
      id: "impaired:villain-1:1",
      participantId: "villain-1",
      conditionId: "impaired",
      label: "Impaired",
      components: ["check"],
    },
  }).state;
}

describe("Cure disease and poison bonus", () => {
  it("grants a rank bonus to the target's next disease or poison save", () => {
    const encounter = createStartedEncounter();
    const session = createSession();
    const before = structuredClone(session);

    const result = executePowerCureDiseasePoison(
      encounter,
      session,
      cureRequest(),
    );

    expect(result.bonus).toBe(5);
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [
        expect.objectContaining({
          value: 5,
          appliesTo: ["salvamento"],
          appliesToDescriptors: ["doença", "veneno"],
          consumption: "next-applicable-check",
          source: "cure:disease-poison",
        }),
      ],
    );
    expect(result.action.type).toBe("spend-action");
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(session).toEqual(before);
  });

  it("shares Cure's once-per-turn action guard", () => {
    const encounter = createStartedEncounter();
    const session = createSession();
    const first = executePowerCureDiseasePoison(
      encounter,
      session,
      cureRequest(),
    );

    expect(() =>
      executePowerCureDiseasePoison(
        first.encounter,
        first.session,
        cureRequest(),
      ),
    ).toThrow("power cure can only be used once per turn");
  });

  it("adds the protection to a matching save and consumes it once", () => {
    const result = executePowerSavingThrowWithSession(
      createStartedEncounter(),
      addProtection(createSession()),
      savingRequest(),
      () => 10,
    );

    expect(result.execution.resolution.check.total).toBe(15);
    expect(result.execution.resolution.outcome).toBe("resisted");
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [],
    );
    expect(result.events).toEqual([
      {
        type: "remove-temporary-modifier",
        participantId: "villain-1",
        modifierId: "cure:disease-poison:villain-1:1",
      },
    ]);
  });

  it("projects an active Impaired condition into a session-aware save", () => {
    const result = executePowerSavingThrowWithSession(
      createStartedEncounter(),
      addImpaired(createSession()),
      savingRequest(),
      () => 10,
    );

    expect(result.execution.resolution.check.total).toBe(8);
    expect(result.execution.resolution.check.request.modifiers).toContainEqual({
      label: "Impaired",
      value: -2,
    });
    expect(result.session.participants["villain-1"].conditions).toHaveLength(1);
    expect(result.events).toEqual([]);
  });

  it("matches disease and poison descriptors without case or accent drift", () => {
    const result = executePowerSavingThrowWithSession(
      createStartedEncounter(),
      addProtection(createSession()),
      savingRequest({
        power: { ...diseasePower, descriptors: ["DOENCA"] },
      }),
      () => 10,
    );

    expect(result.execution.resolution.check.total).toBe(15);
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [],
    );
  });

  it("consumes the matching protection even when the save fails", () => {
    const result = executePowerSavingThrowWithSession(
      createStartedEncounter(),
      addProtection(createSession()),
      savingRequest({ difficulty: { label: "CD", value: 20, kind: "cd" } }),
      () => 10,
    );

    expect(result.execution.resolution.outcome).toBe("failed");
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [],
    );
  });

  it("keeps the protection for an unrelated descriptor", () => {
    const result = executePowerSavingThrowWithSession(
      createStartedEncounter(),
      addProtection(createSession()),
      savingRequest({
        power: { ...diseasePower, descriptors: ["mental"] },
      }),
      () => 10,
    );

    expect(result.execution.resolution.check.total).toBe(10);
    expect(
      result.session.participants["villain-1"].temporaryModifiers,
    ).toHaveLength(1);
    expect(result.events).toEqual([]);
  });

  it("consumes the protection before applying saving-throw consequences", () => {
    const result = executePowerSavingThrowWithConsequence(
      createStartedEncounter(),
      addProtection(createSession()),
      {
        use: savingRequest(),
        consequence: { kind: "damage", amount: 1 },
      },
      vi.fn(() => 1),
    );

    expect(result.consequence.state.participants["villain-1"].damage).toBe(1);
    expect(
      result.consequence.state.participants["villain-1"].temporaryModifiers,
    ).toEqual([]);
  });

  it("consumes the protection when a power saving throw uses extra effort", () => {
    const result = executeExtraEffortPowerSavingThrow(
      createStartedEncounter(),
      addProtection(createSession()),
      {
        participantId: "hero-1",
        turnKey: "round-1:hero-1",
        use: savingRequest(),
      },
      () => 10,
    );

    expect(result.use.execution.resolution.check.total).toBe(15);
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [],
    );
  });

  it("rejects area routing because this operation is unitary", () => {
    const areaPower: Power = {
      ...curePower,
      modifiers: [
        {
          id: "area",
          modifierId: "area",
          modifier: {
            id: "area",
            name: "Área",
            type: "extra",
            costPerRank: 1,
            description: "Vários alvos",
          },
        },
      ],
    };

    expect(() =>
      executePowerCureDiseasePoison(
        createStartedEncounter(),
        createSession(),
        cureRequest({ power: areaPower }),
      ),
    ).toThrow("power cure disease poison area requires area operation");
  });

  it("grants the rank bonus to every selected target with one Cure action", () => {
    const result = executePowerCureDiseasePoisonArea(
      createStartedEncounter(),
      createSession(),
      areaCureRequest(),
    );

    expect(result.bonus).toBe(5);
    expect(result.bonusByTarget).toEqual({ "hero-1": 5, "villain-1": 5 });
    expect(result.events).toHaveLength(2);
    expect(result.action.type).toBe("spend-action");
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    for (const targetId of ["hero-1", "villain-1"]) {
      expect(result.session.participants[targetId].temporaryModifiers).toEqual([
        expect.objectContaining({
          participantId: targetId,
          value: 5,
          source: "cure:disease-poison",
        }),
      ]);
    }
  });

  it("keeps each area's protection independent for the next matching save", () => {
    const result = executePowerCureDiseasePoisonArea(
      createStartedEncounter(),
      createSession(),
      areaCureRequest(),
    );

    const save = executePowerSavingThrowWithSession(
      result.encounter,
      result.session,
      savingRequest({
        rule: { effectId: "poison", actionType: "free", save: "fortitude" },
      }),
      () => 10,
    );

    expect(save.session.participants["villain-1"].temporaryModifiers).toEqual(
      [],
    );
    expect(save.session.participants["hero-1"].temporaryModifiers).toHaveLength(
      1,
    );
  });

  it("rejects invalid area targets before creating partial protection", () => {
    const session = createSession();
    const before = structuredClone(session);

    expect(() =>
      executePowerCureDiseasePoisonArea(
        createStartedEncounter(),
        session,
        areaCureRequest({ targetIds: ["villain-1", "villain-1"] }),
      ),
    ).toThrow("power cure disease poison area target ids must be unique");

    expect(session).toEqual(before);
  });

  it("shares Cure's once-per-turn guard with the area operation", () => {
    const first = executePowerCureDiseasePoisonArea(
      createStartedEncounter(),
      createSession(),
      areaCureRequest(),
    );

    expect(() =>
      executePowerCureDiseasePoisonArea(
        first.encounter,
        first.session,
        areaCureRequest(),
      ),
    ).toThrow("power cure can only be used once per turn");
  });
});
