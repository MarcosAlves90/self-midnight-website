import { replayEncounterEventJournal } from "@/modules/encounter-state/domain/encounter-event-journal";
import { manageWeakenConcentration, pruneConcentrationWeaken } from "./manage-weaken-concentration";
import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
  declarePowerAttackManeuver,
} from "@/modules/encounter-state";
import { advanceEncounterTurn } from "@/modules/encounter-session-state";
import { applySessionEvent, createSessionState, getWeakenedTraitPoints } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import {
  executeCharacterWeakenAttack,
  listCharacterWeakenAttackOptions,
} from "./execute-character-weaken-attack";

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

function weakenPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "power-weaken-1",
    name: "Dreno de força",
    rank: 5,
    descriptors: [],
    modifiers: [],
    effects: [
      {
        id: "enfraquecer",
        name: "Enfraquecer",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "perto",
        duration: "instantaneo",
      },
    ],
    effectOptions: {
      enfraquecer: {
        enfraquecerResistencia: "fortitude",
        enfraquecerAlvo: "forca",
      },
    },
    ...overrides,
  };
}

function character(powers: Power[]): CharacterDocument {
  return {
    id: "char-actor",
    userId: "actor",
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: {
      name: "Actor",
      heroName: "Actor",
    } as CharacterDocument["identity"],
    attributes: structuredClone(attributes),
    skills: [],
    powers,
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
      participant: { id, label: id, initiative, characterId: `char-${id}` },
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

describe("character Weaken encounter integration", () => {
  it("lists only supported ordinary close/ranged Weaken attacks", () => {
    const supported = weakenPower();
    const multiattack = weakenPower({
      id: "power-multiattack-weaken-1",
      modifiers: [
        {
          id: "multiattack-weaken-1",
          modifierId: "multiataque",
          modifier: {
            id: "multiataque",
            name: "Multiataque",
            type: "extra",
            costPerRank: 1,
            description: "",
          },
        },
      ],
    });

    expect(
      listCharacterWeakenAttackOptions(character([supported, multiattack])),
    ).toEqual([
      {
        powerId: "power-weaken-1",
        effectId: "enfraquecer",
        label: "Dreno de força",
        rank: 5,
        range: "close",
        targetTrait: "forca",
        resistance: "fortitude",
      },
    ]);
  });

  it("derives close attack and resistance, persists only transient weakening, and spends the standard action", () => {
    const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1);
    const result = executeCharacterWeakenAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "power-weaken-1",
        effectId: "enfraquecer",
        actorCharacter: character([weakenPower()]),
        targetCharacter: character([]),
      },
      roll,
    );

    expect(result.summary).toMatchObject({
      outcome: "hit",
      attackTotal: 17,
      defenseClass: 15,
      resistance: {
        save: "fortitude",
        outcome: "failed",
        total: 3,
        difficultyClass: 15,
      },
      lostPoints: 5,
      target: {
        traitId: "forca",
        weakenedPoints: 5,
        weakenedMaximum: 5,
      },
    });
    expect(result.session.participants.target?.weakenedTraits).toEqual([
      expect.objectContaining({
        traitId: "forca",
        points: 5,
        maximum: 5,
      }),
    ]);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.encounter.participants.actor).toBeDefined();
  });

  it("does not roll resistance or mutate the target when the attack misses", () => {
    const roll = vi.fn().mockReturnValueOnce(1);
    const result = executeCharacterWeakenAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "power-weaken-1",
        effectId: "enfraquecer",
        actorCharacter: character([weakenPower()]),
        targetCharacter: character([]),
      },
      roll,
    );

    expect(result.summary.outcome).toBe("miss");
    expect(result.summary.resistance).toBeUndefined();
    expect(result.summary.lostPoints).toBe(0);
    expect(result.session.participants.target?.weakenedTraits ?? []).toEqual(
      [],
    );
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it("rejects an attack from outside the active turn before rolling", () => {
    const roll = vi.fn();
    expect(() =>
      executeCharacterWeakenAttack(
        startedEncounter(),
        session(),
        {
          actorId: "target",
          targetId: "actor",
          powerId: "power-weaken-1",
          effectId: "enfraquecer",
          actorCharacter: character([weakenPower()]),
          targetCharacter: character([]),
        },
        roll,
      ),
    ).toThrow(/active participant/i);
    expect(roll).not.toHaveBeenCalled();
  });
});

describe("direct Weaken Power Attack", () => {
  it("persists a resisted initial hit, resolves upkeep once after reload, then expires on omission", async () => {
    const power = weakenPower({ modifiers: [{
      id: "maintained", modifierId: "concentracao-enfraquecer",
      modifier: { id: "concentracao-enfraquecer", name: "Concentração", type: "extra", costPerRank: 1, description: "" },
    }] });
    expect(listCharacterWeakenAttackOptions(character([power]))).toHaveLength(1);
    const initial = executeCharacterWeakenAttack(startedEncounter(), session(), request(undefined, power),
      vi.fn().mockReturnValueOnce(18).mockReturnValueOnce(20));
    expect(initial.summary.resistance?.outcome).toBe("resisted");
    expect(initial.summary.lostPoints).toBe(0);
    const token = initial.encounter.concentrationWeakens?.[0];
    expect(token).toMatchObject({ lastMaintainedRound: 1, nextMaintenanceRound: 2 });
    if (!token) throw new Error("missing concentration");
    const recorded = {
      eventId: "hit", recordedAt: 1, revision: 1, source: "server",
      event: { type: "upsert-concentration-weaken" as const, concentration: token },
    };
    const replayed = replayEncounterEventJournal({ version: 1, records: [recorded] }, startedEncounter());
    expect(replayed.concentrationWeakens).toEqual([token]);
    expect(replayed.concentrationWeakens?.[0]).not.toBe(token);
    const ended = replayEncounterEventJournal({ version: 1, records: [recorded, {
      eventId: "end", recordedAt: 2, revision: 2, source: "server",
      event: { type: "remove-concentration-weaken", concentrationId: token.id },
    }] }, startedEncounter());
    expect(ended.concentrationWeakens).toEqual([]);
    const advance = (state: ReturnType<typeof startedEncounter>) =>
      applyEncounterEvent(state, { type: "advance-turn" }).state;
    const state = JSON.parse(JSON.stringify(advance(advance(initial.encounter)))) as ReturnType<typeof startedEncounter>;
    const roller = vi.fn(() => 1);
    const loadTargetCharacter = vi.fn(async () => character([]));
    const input = {
      state, session: initial.session, userId: "actor", adminId: "gm", isAdministrator: false, roller, loadTargetCharacter,
      event: { type: "manage-weaken-concentration" as const, participantId: "actor",
        concentrationId: token.id, turnKey: "2:actor", mode: "maintain" as const },
    };
    await expect(manageWeakenConcentration({ ...input, userId: "unrelated" })).rejects.toMatchObject({ status: 403 });
    expect(loadTargetCharacter).not.toHaveBeenCalled();
    const result = await manageWeakenConcentration(input);
    expect(result.state.actionsByParticipant.actor.standard).toBe(0);
    expect(result.session.participants.target.weakenedTraits?.[0]).toMatchObject({ traitId: "forca", points: 5 });
    expect(result.state.concentrationWeakens?.[0]).toMatchObject({ lastMaintainedRound: 2, nextMaintenanceRound: 3 });
    expect(await manageWeakenConcentration({ ...input, ...result })).toEqual(result);
    expect(roller).toHaveBeenCalledTimes(1);
    const due = advance(advance(result.state));
    const omitted = pruneConcentrationWeaken(advance(due), due);
    expect(omitted.concentrationWeakens).toEqual([]);
    expect(result.session.participants.target.weakenedTraits).toHaveLength(1);
  });

  it.each([
    { investment: 0, prior: 0, result: 0 },
    { investment: 2, prior: 1, result: 1 },
    { investment: 2, prior: 2, result: 0 },
  ])("caps reloaded Concentration at $investment purchased defense points minus $prior other-source points", async ({ investment, prior, result }) => {
    const modifierId = "concentracao-enfraquecer";
    const power = weakenPower({
      effectOptions: {
        enfraquecer: {
          enfraquecerResistencia: "fortitude",
          enfraquecerAlvo: "esquiva",
        },
      },
      modifiers: [{
        id: "maintained",
        modifierId,
        modifier: { id: modifierId, name: "Concentration", type: "extra", costPerRank: 1, description: "" },
      }],
    });
    const attack = request(undefined, power);
    attack.targetCharacter.defenses!.esquiva = investment;
    const priorSession = prior === 0 ? session() : applySessionEvent(session(), {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "other-source",
        participantId: "target",
        traitId: " ESQUIVA ",
        source: "power:other:effect:enfraquecer",
        points: prior,
        maximum: 5,
      },
    }).state;
    const initial = executeCharacterWeakenAttack(
      startedEncounter(),
      priorSession,
      attack,
      vi.fn().mockReturnValueOnce(18).mockReturnValueOnce(20),
    );
    const advance = (state: ReturnType<typeof startedEncounter>) =>
      applyEncounterEvent(state, { type: "advance-turn" }).state;
    const copy = JSON.parse(JSON.stringify(advance(advance(initial.encounter)))) as ReturnType<typeof startedEncounter>;
    const token = copy.concentrationWeakens?.[0];
    if (!token) throw new Error("missing concentration");
    const continued = await manageWeakenConcentration({
      state: copy,
      session: initial.session,
      event: {
        type: "manage-weaken-concentration",
        participantId: "actor",
        concentrationId: token.id,
        turnKey: "2:actor",
        mode: "maintain",
      },
      userId: "actor",
      adminId: "gm",
      isAdministrator: false,
      roller: () => 1,
      loadTargetCharacter: async () => attack.targetCharacter,
    });

    expect(continued.state.actionsByParticipant.actor.standard).toBe(0);
    expect(continued.state.concentrationWeakens?.[0].lastMaintainedRound).toBe(2);
    expect(getWeakenedTraitPoints(continued.session, "target", "esquiva")).toBe(prior + result);
    const entries = continued.session.participants.target.weakenedTraits ?? [];
    const applied = entries.find(({ id }) => id !== "other-source");
    if (result === 0) expect(applied).toBeUndefined();
    else expect(applied).toMatchObject({ traitId: "esquiva", points: result, maximum: 5 });
    const atTarget = advanceEncounterTurn(continued.state, continued.session);
    const afterTarget = advanceEncounterTurn(atTarget.encounter, atTarget.session);
    expect(getWeakenedTraitPoints(afterTarget.session, "target", "esquiva")).toBe(
      Math.max(0, prior + result - 1),
    );
  });

  function request(penalty?: number, power: Power = weakenPower()) {
    return {
      actorId: "actor",
      targetId: "target",
      powerId: power.id,
      effectId: "enfraquecer",
      actorCharacter: character([power]),
      targetCharacter: character([]),
      ...(penalty === undefined ? {} : { powerAttackPenalty: penalty }),
    };
  }

  function withAid(state = session(), targetId = "target", value = 2) {
    return applySessionEvent(state, {
      type: "apply-temporary-modifier",
      modifier: {
        id: `aid:actor:${targetId}`,
        participantId: "actor",
        label: "Auxílio",
        value,
        appliesTo: ["ataque"],
        appliesToDescriptors: [targetId],
        consumption: "next-applicable-check",
        source: "aid",
      },
    }).state;
  }

  it("applies Power Attack to direct Weaken resistance and cumulative maximum", () => {
    const input = request(2);
    const encounter = startedEncounter();
    const state = session();
    const before = structuredClone({ input, encounter, state });
    const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1);
    const result = executeCharacterWeakenAttack(encounter, state, input, roll);
    expect(result.summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveWeakenRank: 7,
      attackTotal: 12 + 5 - 2,
      resistance: { difficultyClass: 10 + 5 + 2, total: 1 + 2 },
      lostPoints: 7,
      target: { traitId: "forca", weakenedPoints: 7, weakenedMaximum: 7 },
    });
    expect(result.session.participants.target.weakenedTraits).toEqual([
      expect.objectContaining({ points: 7, maximum: 7 }),
    ]);
    expect(result.encounter.participants.actor.powerAttackManeuver).toEqual({
      penalty: 2,
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect({ input, encounter, state }).toEqual(before);
    expect(roll).toHaveBeenCalledTimes(2);
  });

  it("caps direct defense Weaken loss at the target's purchased investment", () => {
    const power = weakenPower({
      effectOptions: {
        enfraquecer: {
          enfraquecerResistencia: "fortitude",
          enfraquecerAlvo: "esquiva",
        },
      },
    });
    const input = request(2, power);
    input.targetCharacter.defenses!.esquiva = 2;
    const state = applySessionEvent(session(), {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "prior-weakened-esquiva",
        participantId: "target",
        traitId: "esquiva",
        points: 1,
        maximum: 5,
      },
    }).state;
    const roll = vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1);

    const result = executeCharacterWeakenAttack(
      startedEncounter(),
      state,
      input,
      roll,
    );

    expect(result.summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveWeakenRank: 7,
      lostPoints: 1,
      target: {
        traitId: "esquiva",
        weakenedPoints: 1,
        weakenedMaximum: 7,
      },
    });
    expect(result.session.participants.target?.weakenedTraits).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "prior-weakened-esquiva", points: 1 }),
        expect.objectContaining({ traitId: "esquiva", points: 1, maximum: 7 }),
      ]),
    );
    expect(roll).toHaveBeenCalledTimes(2);
  });

  it.each([1.5, -1])(
    "rejects malformed direct defense investment %s before rolling",
    (investment) => {
      const power = weakenPower({
        effectOptions: {
          enfraquecer: {
            enfraquecerResistencia: "fortitude",
            enfraquecerAlvo: "esquiva",
          },
        },
      });
      const input = request(2, power);
      input.targetCharacter.defenses!.esquiva = investment;
      const encounter = startedEncounter();
      const state = session();
      const before = structuredClone({ input, encounter, state });
      const roll = vi.fn();

      expect(() =>
        executeCharacterWeakenAttack(encounter, state, input, roll),
      ).toThrow(/defense investment/i);
      expect(roll).not.toHaveBeenCalled();
      expect({ input, encounter, state }).toEqual(before);
    },
  );

  it("uses the resistance margin rather than granting N extra lost points", () => {
    const result = executeCharacterWeakenAttack(
      startedEncounter(),
      session(),
      request(2),
      vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(12),
    );
    expect(result.summary).toMatchObject({
      resistance: { total: 12 + 2, difficultyClass: 17 },
      lostPoints: 17 - (12 + 2),
      target: { weakenedMaximum: 7 },
    });
  });

  it("caps cumulative loss at R+N for the same effect source", () => {
    const state = applySessionEvent(session(), {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "power:power-weaken-1:effect:enfraquecer:trait:forca",
        participantId: "target",
        traitId: "forca",
        points: 6,
        maximum: 7,
      },
    }).state;
    const result = executeCharacterWeakenAttack(
      startedEncounter(),
      state,
      request(2),
      vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1),
    );
    expect(result.summary).toMatchObject({
      lostPoints: 1,
      target: { weakenedPoints: 7, weakenedMaximum: 7 },
    });
    expect(state.participants.target.weakenedTraits?.[0].points).toBe(6);
  });

  it("allows five only with the advantage and an available attack bonus", () => {
    const input = request(5);
    input.actorCharacter.advantages = [
      { id: "pa", advantageId: "ataque_poderoso", ranks: 1 },
    ];
    const result = executeCharacterWeakenAttack(
      startedEncounter(),
      session(),
      input,
      vi.fn().mockReturnValueOnce(18).mockReturnValueOnce(1),
    );
    expect(result.summary).toMatchObject({
      powerAttackPenalty: 5,
      effectiveWeakenRank: 10,
      attackTotal: 18 + 5 - 5,
      resistance: { difficultyClass: 20 },
      lostPoints: 10,
      target: { weakenedMaximum: 10 },
    });
  });

  it.each([
    { penalty: 3, rank: 5, fighting: 5 },
    { penalty: 2, rank: 1, fighting: 5 },
    { penalty: 2, rank: 5, fighting: 1 },
    { penalty: -1, rank: 5, fighting: 5 },
    { penalty: 1.5, rank: 5, fighting: 5 },
    { penalty: Number.NaN, rank: 5, fighting: 5 },
    { penalty: 6, rank: 5, fighting: 5 },
  ])(
    "rejects unavailable or malformed tradeoffs before dice: $penalty/$rank/$fighting",
    ({ penalty, rank, fighting }) => {
      const input = request(penalty, weakenPower({ rank }));
      input.actorCharacter.attributes.find(
        (attribute) => attribute.id === "LUT",
      )!.value = fighting;
      const encounter = startedEncounter(),
        state = session();
      const before = structuredClone({ encounter, state, input });
      const roll = vi.fn();
      expect(() =>
        executeCharacterWeakenAttack(encounter, state, input, roll),
      ).toThrow(/Power Attack/);
      expect(roll).not.toHaveBeenCalled();
      expect({ encounter, state, input }).toEqual(before);
    },
  );

  it("uses R+N from a configured lower effect rank consistently", () => {
    const input = request(
      2,
      weakenPower({
        rank: 9,
        effectOptions: {
          enfraquecer: {
            rank: 4,
            enfraquecerAlvo: "forca",
            enfraquecerResistencia: "fortitude",
          },
        },
      }),
    );
    const result = executeCharacterWeakenAttack(
      startedEncounter(),
      session(),
      input,
      vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1),
    );
    expect(result.summary).toMatchObject({
      effectiveWeakenRank: 4 + 2,
      resistance: { difficultyClass: 10 + 4 + 2 },
      lostPoints: 6,
      target: { weakenedMaximum: 6 },
    });
    expect(input.actorCharacter.powers[0].rank).toBe(9);
    expect(
      input.actorCharacter.powers[0].effectOptions?.enfraquecer?.rank,
    ).toBe(4);
  });

  it("counts Accurate in the available ranged bonus without applying it twice", () => {
    const power = weakenPower();
    power.effects[0].range = "distancia";
    power.modifiers = [
      {
        id: "accurate-1",
        modifierId: "acurado",
        modifier: {
          id: "acurado",
          name: "Acurado",
          type: "extra",
          costPerRank: 1,
          description: "",
        },
      },
    ];
    const input = request(5, power);
    input.actorCharacter.advantages = [
      { id: "pa", advantageId: "ataque_poderoso", ranks: 1 },
    ];
    const result = executeCharacterWeakenAttack(
      startedEncounter(),
      session(),
      input,
      vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1),
    );
    expect(result.summary).toMatchObject({
      attackTotal: 12 + 4 + 2 - 5,
      effectiveWeakenRank: 10,
      resistance: { difficultyClass: 20 },
      target: { weakenedMaximum: 10 },
    });
  });

  it("caps N using the configured effect rank rather than the containing power rank", () => {
    const input = request(
      2,
      weakenPower({
        rank: 9,
        effectOptions: {
          enfraquecer: {
            rank: 1,
            enfraquecerAlvo: "forca",
            enfraquecerResistencia: "fortitude",
          },
        },
      }),
    );
    const roll = vi.fn();
    expect(() =>
      executeCharacterWeakenAttack(startedEncounter(), session(), input, roll),
    ).toThrow(/Power Attack/);
    expect(roll).not.toHaveBeenCalled();
  });

  it("counts a one-PP ability loss when rejecting an unavailable Power Attack tradeoff", () => {
    const input = request(2);
    input.actorCharacter.attributes.find(
      (attribute) => attribute.id === "LUT",
    )!.value = 2;
    const state = applySessionEvent(session(), {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "partial-LUT",
        participantId: "actor",
        traitId: "LUT",
        points: 1,
        maximum: 5,
      },
    }).state;
    const before = structuredClone(state);
    const roll = vi.fn();
    expect(() =>
      executeCharacterWeakenAttack(startedEncounter(), state, input, roll),
    ).toThrow(/Power Attack/);
    expect(roll).not.toHaveBeenCalled();
    expect(state).toEqual(before);
  });

  it("applies the one-PP ability loss once to an eligible Power Attack roll", () => {
    const input = request(1);
    input.actorCharacter.attributes.find(
      (attribute) => attribute.id === "LUT",
    )!.value = 2;
    const state = applySessionEvent(session(), {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "partial-LUT",
        participantId: "actor",
        traitId: "LUT",
        points: 1,
        maximum: 5,
      },
    }).state;
    const before = structuredClone(state);
    const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1);
    const result = executeCharacterWeakenAttack(
      startedEncounter(),
      state,
      input,
      roll,
    );
    expect(result.summary).toMatchObject({
      powerAttackPenalty: 1,
      attackTotal: 12,
    });
    expect(result.session.participants.actor.weakenedTraits?.[0].points).toBe(
      1,
    );
    expect(state).toEqual(before);
  });

  it("includes Impaired in the available attack bonus before drawing dice", () => {
    const input = request(1);
    input.actorCharacter.attributes.find(
      (attribute) => attribute.id === "LUT",
    )!.value = 2;
    const state = applySessionEvent(session(), {
      type: "apply-condition",
      condition: {
        id: "impaired-actor",
        participantId: "actor",
        conditionId: "impaired",
        label: "Impaired",
        components: ["check"],
      },
    }).state;
    const roll = vi.fn();
    expect(() =>
      executeCharacterWeakenAttack(startedEncounter(), state, input, roll),
    ).toThrow(/Power Attack/);
    expect(roll).not.toHaveBeenCalled();
  });

  it.each(["LUT", "DES"] as const)(
    "caps N after the attack ability %s is weakened",
    (ability) => {
      const power = weakenPower();
      if (ability === "DES") power.effects[0].range = "distancia";
      const input = request(2, power);
      input.actorCharacter.attributes.find(
        (attribute) => attribute.id === ability,
      )!.value = 2;
      const state = applySessionEvent(session(), {
        type: "apply-weakened-trait",
        weakenedTrait: {
          id: `weakened-${ability}`,
          participantId: "actor",
          traitId: ability,
          points: 2,
          maximum: 5,
        },
      }).state;
      const roll = vi.fn();
      expect(() =>
        executeCharacterWeakenAttack(startedEncounter(), state, input, roll),
      ).toThrow(/Power Attack/);
      expect(roll).not.toHaveBeenCalled();
    },
  );

  it("counts scoped Aid in the cap and roll once while preserving other-target Aid", () => {
    const input = request(2);
    input.actorCharacter.attributes.find(
      (attribute) => attribute.id === "LUT",
    )!.value = 0;
    const state = withAid(withAid(session()), "other-target", 5);
    const result = executeCharacterWeakenAttack(
      startedEncounter(),
      state,
      input,
      vi.fn().mockReturnValueOnce(16).mockReturnValueOnce(1),
    );
    expect(result.summary).toMatchObject({
      attackTotal: 16 + 0 + 2 - 2,
      lostPoints: 7,
    });
    expect(result.session.participants.actor.temporaryModifiers).toEqual([
      expect.objectContaining({ id: "aid:actor:other-target", value: 5 }),
    ]);
    expect(state.participants.actor.temporaryModifiers).toHaveLength(2);
  });

  it("does not use Aid intended for another target to authorize N", () => {
    const input = request(1);
    input.actorCharacter.attributes.find(
      (attribute) => attribute.id === "LUT",
    )!.value = 0;
    const state = withAid(session(), "other-target", 5),
      roll = vi.fn();
    expect(() =>
      executeCharacterWeakenAttack(startedEncounter(), state, input, roll),
    ).toThrow(/Power Attack/);
    expect(roll).not.toHaveBeenCalled();
    expect(state.participants.actor.temporaryModifiers).toHaveLength(1);
  });

  it.each([undefined, 0, 2])(
    "persists consumed direct Aid even on a miss with N=%s",
    (penalty) => {
      const state = withAid(),
        roll = vi.fn().mockReturnValueOnce(1);
      const result = executeCharacterWeakenAttack(
        startedEncounter(),
        state,
        request(penalty),
        roll,
      );
      expect(result.summary.outcome).toBe("miss");
      expect(result.session.participants.actor.temporaryModifiers).toEqual([]);
      expect(result.session.participants.target.weakenedTraits ?? []).toEqual(
        [],
      );
      expect(state.participants.actor.temporaryModifiers).toHaveLength(1);
      expect(roll).toHaveBeenCalledTimes(1);
    },
  );

  it("retains positive posture on a miss and reuses omitted N on later direct resolution", () => {
    const missed = executeCharacterWeakenAttack(
      startedEncounter(),
      session(),
      request(2),
      vi.fn().mockReturnValueOnce(1),
    );
    expect(missed.encounter.participants.actor.powerAttackManeuver).toEqual({
      penalty: 2,
    });
    expect(missed.summary).toMatchObject({
      outcome: "miss",
      powerAttackPenalty: 2,
      effectiveWeakenRank: 7,
    });
    const encounter = declarePowerAttackManeuver(
      startedEncounter(),
      "actor",
      2,
    );
    const result = executeCharacterWeakenAttack(
      encounter,
      session(),
      request(),
      vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1),
    );
    expect(result.summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveWeakenRank: 7,
      lostPoints: 7,
    });
  });

  it.each([0, 1, 3])(
    "rejects conflicting active posture N=%s before rolls",
    (penalty) => {
      const encounter = declarePowerAttackManeuver(
          startedEncounter(),
          "actor",
          2,
        ),
        roll = vi.fn();
      expect(() =>
        executeCharacterWeakenAttack(
          encounter,
          session(),
          request(penalty),
          roll,
        ),
      ).toThrow(/Power Attack/);
      expect(roll).not.toHaveBeenCalled();
      expect(encounter.participants.actor.powerAttackManeuver).toEqual({
        penalty: 2,
      });
    },
  );

  it.each([0, 6, 1.5])(
    "rejects corrupt persisted posture %s before rolls",
    (penalty) => {
      const encounter = startedEncounter();
      encounter.participants.actor.powerAttackManeuver = { penalty };
      const roll = vi.fn();
      expect(() =>
        executeCharacterWeakenAttack(encounter, session(), request(), roll),
      ).toThrow(/Power Attack/);
      expect(roll).not.toHaveBeenCalled();
    },
  );

  it("expires the posture without lowering the persisted Weaken pool and keeps normal recovery", () => {
    const result = executeCharacterWeakenAttack(
      startedEncounter(),
      session(),
      request(2),
      vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1),
    );
    const targetTurn = advanceEncounterTurn(result.encounter, result.session);
    expect(targetTurn.encounter.participants.actor.powerAttackManeuver).toEqual(
      { penalty: 2 },
    );
    const actorTurn = advanceEncounterTurn(
      targetTurn.encounter,
      targetTurn.session,
    );
    expect(actorTurn.encounter.activeParticipantId).toBe("actor");
    expect(
      actorTurn.encounter.participants.actor.powerAttackManeuver,
    ).toBeUndefined();
    expect(actorTurn.session.participants.target.weakenedTraits).toEqual([
      expect.objectContaining({ points: 6, maximum: 7 }),
    ]);
  });

  it.each([undefined, 0])(
    "preserves ordinary Weaken numerical results with N=%s",
    (penalty) => {
      const result = executeCharacterWeakenAttack(
        startedEncounter(),
        session(),
        request(penalty),
        vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1),
      );
      expect(result.summary).toMatchObject({
        attackTotal: 17,
        lostPoints: 5,
        resistance: { difficultyClass: 15 },
        target: { weakenedMaximum: 5 },
      });
      expect(
        result.encounter.participants.actor.powerAttackManeuver,
      ).toBeUndefined();
    },
  );

  it("keeps absent-ability automatic failure without inventing a loss", () => {
    let state = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "actor",
      kind: "character",
    }).state;
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: "target",
      kind: "character",
      absentAbilities: ["VIG"],
    }).state;
    const roll = vi.fn().mockReturnValueOnce(12);
    const result = executeCharacterWeakenAttack(
      startedEncounter(),
      state,
      request(2),
      roll,
    );
    expect(result.summary).toMatchObject({
      automaticFailure: { save: "fortitude", absentAbilities: ["VIG"] },
      lostPoints: 0,
    });
    expect(result.summary.resistance).toBeUndefined();
    expect(result.encounter.participants.actor.powerAttackManeuver).toEqual({
      penalty: 2,
    });
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it.each([
    "area",
    "teleguiado",
    "efeito-secundario",
    "multiataque",
    "progressiva",
    "dividido",
  ])("keeps %s outside the direct flow", (id) => {
    const power = weakenPower({
      modifiers: [
        {
          id: `${id}-1`,
          modifierId: id,
          modifier: {
            id,
            name: id,
            type: "extra",
            costPerRank: 1,
            description: "",
          },
        },
      ],
    });
    const roll = vi.fn();
    expect(listCharacterWeakenAttackOptions(character([power]))).toEqual([]);
    expect(() =>
      executeCharacterWeakenAttack(
        startedEncounter(),
        session(),
        request(2, power),
        roll,
      ),
    ).toThrow();
    expect(roll).not.toHaveBeenCalled();
  });
});

it("consumes maintained Aim in a direct weaken attack without modifying resistance", () => {
  const initial = startedEncounter();
  const positioned = {
    ...initial,
    participants: {
      actor: { ...initial.participants.actor, position: { x: 0, y: 0 } },
      target: { ...initial.participants.target, position: { x: 3, y: 4 } },
    },
  };
  let aiming = applyEncounterEvent(positioned, {
    type: "begin-aim",
    participantId: "actor",
  }).state;
  aiming = applyEncounterEvent(aiming, { type: "advance-turn" }).state;
  aiming = applyEncounterEvent(aiming, { type: "advance-turn" }).state;
  aiming = applyEncounterEvent(aiming, {
    type: "maintain-aim",
    participantId: "actor",
  }).state;
  const request = {
    actorId: "actor",
    targetId: "target",
    powerId: "power-weaken-1",
    effectId: "enfraquecer",
    actorCharacter: character([weakenPower()]),
    targetCharacter: character([]),
  };
  const baseline = executeCharacterWeakenAttack(
    positioned,
    session(),
    request,
    () => 15,
  );
  const result = executeCharacterWeakenAttack(
    aiming,
    session(),
    request,
    () => 15,
  );
  expect(result.summary.attackTotal).toBe(baseline.summary.attackTotal + 5);
  expect(result.summary.resistance).toBeDefined();
  expect(result.summary.resistance).toEqual(baseline.summary.resistance);
  expect(result.encounter.participants.actor.aimManeuver).toBeUndefined();
});

describe("mapped weaken range", () => {
  it("distinguishes missing geometry, adds a medium band once known, and rejects a distant target before rolling", () => {
    const original = weakenPower();
    const power: Power = { ...original, effects: original.effects.map((effect) => ({ ...effect, range: "distancia" })) };
    const actorCharacter = character([power]);
    const targetCharacter = character([]);
    const prepare = (targetX: number) => {
      const positioned = applyEncounterEvent(startedEncounter(), {
        type: "set-position", participantId: "actor", position: { x: 0, y: 0 },
      }).state;
      return applyEncounterEvent(positioned, {
        type: "set-position", participantId: "target", position: { x: targetX, y: 0 },
      }).state;
    };
    const input = { actorId: "actor", targetId: "target", powerId: power.id, effectId: "enfraquecer", actorCharacter, targetCharacter };
    const unmapped = executeCharacterWeakenAttack(startedEncounter(), session(), input, () => 15);
    expect(unmapped.summary.spatialAssessment).toBe("awaiting-map");
    const mid = executeCharacterWeakenAttack(prepare(power.rank * 30), session(), input, () => 15);
    expect(mid.summary.spatialAssessment).toBe("verified");
    expect(mid.summary.attackTotal).toBe(unmapped.summary.attackTotal - 2);
    const die = vi.fn(() => 20);
    expect(() => executeCharacterWeakenAttack(prepare(power.rank * 101), session(), input, die)).toThrow(/fora de alcance/);
    expect(die).not.toHaveBeenCalled();
  });
});
