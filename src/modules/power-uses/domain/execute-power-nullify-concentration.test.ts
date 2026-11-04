import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
  type EncounterState,
} from "../../encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type SessionState,
} from "../../session-state";
import type { Effect, Modifier, Power } from "../../powers";
import {
  executePowerNullify,
  executePowerNullifyConcentrationMaintenance,
  executePowerNullifyConcentrationReactivation,
  executePowerNullifySimultaneous,
  type PowerNullifyTarget,
  type PowerNullifyUseRequest,
} from "./execute-power-nullify";

const nullifyEffect: Effect = {
  id: "nulificar",
  name: "Nulificar",
  baseCost: 1,
  description: "Desliga efeitos de um descritor.",
  category: "controle",
  action: "padrao",
  range: "distancia",
  duration: "instantaneo",
};

const concentrationModifier: Modifier = {
  id: "concentracao-nulificar",
  name: "Concentração",
  type: "extra",
  costPerRank: 1,
  appliesTo: ["nulificar"],
  description: "Mantém o efeito suprimido enquanto o usuário se concentra.",
};

const sustainedModifier: Modifier = {
  id: "sustentado-nulificar",
  name: "Sustentado",
  type: "extra",
  costPerRank: 1,
  appliesTo: ["nulificar"],
  description: "Mantém a supressão com uma ação livre.",
};

const concentrationPower: Power = {
  id: "nullify-concentration-power-1",
  name: "Campo nulo persistente",
  effects: [nullifyEffect],
  rank: 5,
  descriptors: ["energia"],
  modifiers: [
    {
      id: "concentracao-nulificar-1",
      modifierId: concentrationModifier.id,
      modifier: concentrationModifier,
      appliesTo: ["nulificar"],
    },
  ],
};

const simultaneousConcentrationPower: Power = {
  ...concentrationPower,
  id: "nullify-concentration-simultaneous-power-1",
  modifiers: [
    concentrationPower.modifiers[0],
    {
      id: "simultaneo-1",
      modifierId: "simultaneo",
      modifier: {
        id: "simultaneo",
        name: "Simultâneo",
        type: "extra",
        costPerRank: 1,
        appliesTo: ["nulificar"],
        description: "Nulifica múltiplos efeitos.",
      },
      appliesTo: ["nulificar"],
    },
  ],
};

const sustainedConcentrationPower: Power = {
  ...concentrationPower,
  id: "nullify-concentration-sustained-power-1",
  modifiers: [
    concentrationPower.modifiers[0],
    {
      id: "sustentado-nulificar-1",
      modifierId: sustainedModifier.id,
      modifier: sustainedModifier,
      appliesTo: ["nulificar"],
    },
  ],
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

function createSessionWithParticipants(): SessionState {
  let state = createSessionState();
  state = applySessionEvent(state, {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
  }).state;
  return applySessionEvent(state, {
    type: "register-participant",
    participantId: "villain-1",
    kind: "character",
  }).state;
}

function advanceToVillain(encounter: EncounterState): EncounterState {
  return applyEncounterEvent(encounter, { type: "advance-turn" }).state;
}

function request(
  power: Power = concentrationPower,
  targetEffect: PowerNullifyTarget = {
    effectId: "barreira-1",
    effectRank: 8,
    descriptors: ["energia"],
    innate: false,
    targetRole: "user",
    targetWill: 10,
  },
): PowerNullifyUseRequest {
  return {
    use: {
      power,
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "nulificar", actionType: "standard" },
      modifiers: [{ label: "Ataque", value: 2 }],
      targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
    },
    targetEffect,
    counterModifiers: [{ label: "Campo", value: 1 }],
    targetModifiers: [{ label: "Resistência", value: 2 }],
  };
}

function nullifiedUse(
  power: Power = concentrationPower,
  targetEffect?: PowerNullifyTarget,
) {
  return executePowerNullify(
    createStartedEncounter(),
    request(power, targetEffect),
    vi
      .fn()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1),
  );
}

describe("power nullify concentration", () => {
  it("creates a serializable concentration ledger only after nullifying", () => {
    const result = nullifiedUse();

    expect(result.concentration).toEqual({
      encounterId: "encounter-1",
      nullifierId: "hero-1",
      targetId: "villain-1",
      targetRole: "user",
      effectUserId: "villain-1",
      powerId: concentrationPower.id,
      effectId: "barreira-1",
      effectRank: 8,
      targetResistance: 10,
      targetResistanceKind: "vontade",
      counterModifiers: [{ label: "Campo", value: 1 }],
      targetModifiers: [{ label: "Resistência", value: 2 }],
      lastMaintainedTurnKey: "1:hero-1",
      nextMaintenanceTurnKey: "2:hero-1",
    });
  });

  it("does not create a ledger for a miss", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      request(),
      () => 1,
    );

    expect(result.concentration).toBeUndefined();
  });

  it("does not create a ledger for a lost opposition", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      request(),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(20),
    );

    expect(result.concentration).toBeUndefined();
  });

  it("requires the effect user when concentrating on a subject", () => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerNullify(
        createStartedEncounter(),
        request(concentrationPower, {
          effectId: "barreira-1",
          effectRank: 8,
          descriptors: ["energia"],
          innate: false,
          targetRole: "subject",
        }),
        roller,
      ),
    ).toThrow("power nullify concentration subject requires effect user");
    expect(roller).not.toHaveBeenCalled();
  });

  it("propagates independent concentration ledgers through Simultaneous", () => {
    const targets: PowerNullifyTarget[] = [
      {
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "user",
        targetWill: 10,
      },
      {
        effectId: "velocidade-1",
        effectRank: 6,
        descriptors: ["energia"],
        innate: false,
        targetRole: "subject",
        effectUserId: "villain-1",
      },
    ];

    const result = executePowerNullifySimultaneous(
      createStartedEncounter(),
      {
        use: request(simultaneousConcentrationPower).use,
        targets,
        counterModifiers: [],
        targetModifiers: [],
      },
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(15),
    );

    expect(result.targets[0].concentration?.effectId).toBe("barreira-1");
    expect(result.targets[1].concentration).toBeUndefined();
    expect(result.targets[0].concentration?.effectUserId).toBe("villain-1");
  });

  it("maintains suppression with one standard action and no roller", () => {
    const initial = nullifiedUse();
    const encounter = advanceToVillain(initial.attack.execution.encounter);
    const nextEncounter = advanceToVillain(encounter);

    const result = executePowerNullifyConcentrationMaintenance(
      nextEncounter,
      initial.concentration!,
    );

    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
    expect(result.concentration.lastMaintainedTurnKey).toBe("2:hero-1");
    expect(result.concentration.nextMaintenanceTurnKey).toBe("3:hero-1");
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
  });

  it("records and uses a free maintenance action with Sustained", () => {
    const initial = nullifiedUse(sustainedConcentrationPower);
    const encounter = advanceToVillain(initial.attack.execution.encounter);
    const nextEncounter = advanceToVillain(encounter);

    expect(initial.concentration).toMatchObject({
      maintenanceActionType: "free",
    });

    const result = executePowerNullifyConcentrationMaintenance(
      nextEncounter,
      initial.concentration!,
    );

    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "free",
    });
    expect(result.encounter.actionsByParticipant["hero-1"]).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
  });

  it("rejects an invalid maintenance action marker before applying an event", () => {
    const initial = nullifiedUse();
    const encounter = advanceToVillain(initial.attack.execution.encounter);
    const nextEncounter = advanceToVillain(encounter);

    expect(() =>
      executePowerNullifyConcentrationMaintenance(nextEncounter, {
        ...initial.concentration!,
        maintenanceActionType: "move" as never,
      }),
    ).toThrow("power nullify concentration maintenance action type is invalid");
  });

  it("rejects maintenance when the concentration token belongs to another scene", () => {
    const initial = nullifiedUse();

    expect(() =>
      executePowerNullifyConcentrationMaintenance(createStartedEncounter(), {
        ...initial.concentration!,
        encounterId: "other-encounter",
      }),
    ).toThrow("power nullify concentration requires the same scene");
  });

  it("rejects reactivation after the next maintenance turn was missed", () => {
    const initial = nullifiedUse();
    const villainTurn = advanceToVillain(initial.attack.execution.encounter);
    const heroNextTurn = advanceToVillain(villainTurn);
    const overdueVillainTurn = advanceToVillain(heroNextTurn);

    expect(() =>
      executePowerNullifyConcentrationReactivation(
        overdueVillainTurn,
        createSessionWithParticipants(),
        {
          participantId: "villain-1",
          turnKey: `${overdueVillainTurn.round}:${overdueVillainTurn.activeParticipantId}`,
          concentration: initial.concentration!,
        },
        vi.fn(() => 20),
      ),
    ).toThrow("power nullify concentration maintenance is overdue");
  });

  it("lets the effect user spend Extra Effort to reactivate without a new attack", () => {
    const initial = nullifiedUse();
    const encounter = advanceToVillain(initial.attack.execution.encounter);
    const session = createSessionWithParticipants();
    const currentTurnKey = `${encounter.round}:${encounter.activeParticipantId}`;
    const roller = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(20);

    const result = executePowerNullifyConcentrationReactivation(
      encounter,
      session,
      {
        participantId: "villain-1",
        turnKey: currentTurnKey,
        concentration: initial.concentration!,
      },
      roller,
    );

    expect(result.outcome).toBe("reactivated");
    expect(result.concentration).toBeNull();
    expect(result.authorization).toEqual({
      type: "use-extra-effort",
      participantId: "villain-1",
      turnKey: currentTurnKey,
      benefit: "nullify-reactivation",
    });
    expect(roller).toHaveBeenCalledTimes(2);
    expect(result.session.participants["villain-1"].extraEffort).toEqual({
      usedTurnKey: currentTurnKey,
      pendingFatigue: 1,
    });
  });

  it("keeps the ledger when the effect user loses the reactivation opposition", () => {
    const initial = nullifiedUse();
    const encounter = advanceToVillain(initial.attack.execution.encounter);
    const result = executePowerNullifyConcentrationReactivation(
      encounter,
      createSessionWithParticipants(),
      {
        participantId: "villain-1",
        turnKey: `${encounter.round}:${encounter.activeParticipantId}`,
        concentration: initial.concentration!,
      },
      vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1),
    );

    expect(result.outcome).toBe("suppressed");
    expect(result.concentration).toEqual(initial.concentration);
  });

  it("validates the reactivation turn before consuming effort or rolling", () => {
    const initial = nullifiedUse();
    const session = createSessionWithParticipants();
    const snapshot = structuredClone(session);
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerNullifyConcentrationReactivation(
        createStartedEncounter(),
        session,
        {
          participantId: "villain-1",
          turnKey: "wrong-turn",
          concentration: initial.concentration!,
        },
        roller,
      ),
    ).toThrow(
      "power nullify concentration turn key does not match encounter turn",
    );
    expect(roller).not.toHaveBeenCalled();
    expect(session).toEqual(snapshot);
  });
});
