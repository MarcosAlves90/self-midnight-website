import { duplicateEncounterDocument } from "@/services/repository/encounter-repo";
import { executeProtectionCommand, getActiveMaintainedProtectionRanks } from "@/modules/power-uses/domain/maintained-protection";
import { manageNullifyConcentration, pruneNullifySuppression } from "./manage-nullify-concentration";
import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  createCharacterNullifyBroadAuthorization,
  executeCharacterNullify,
  listCharacterNullifyOptions,
} from "./execute-character-nullify";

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

const effect = (
  id: string,
  name: string,
  overrides: Partial<Effect> = {},
): Effect => ({
  id,
  name,
  baseCost: 1,
  description: "",
  category: "defesa",
  action: "nenhuma",
  range: "pessoal",
  duration: "permanente",
  ...overrides,
});

function modifierInstance(
  modifierId: string,
  appliesTo: string[],
): ModifierInstance {
  return {
    id: `${modifierId}-1`,
    modifierId,
    modifier: {
      id: modifierId,
      name: modifierId,
      type: "extra",
      costPerRank: 1,
      description: "",
      appliesTo,
    },
    appliesTo,
  };
}

function nullifyPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "nullify",
    name: "Campo nulo",
    rank: 5,
    descriptors: ["energia"],
    modifiers: [],
    effects: [
      effect("nulificar", "Nulificar", {
        category: "controle",
        action: "padrao",
        range: "distancia",
        duration: "instantaneo",
      }),
    ],
    ...overrides,
  };
}

function targetPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "barrier",
    name: "Barreira",
    rank: 4,
    descriptors: ["energia"],
    modifiers: [],
    effects: [effect("protecao", "Proteção")],
    ...overrides,
  };
}

function character(id: string, powers: Power[]): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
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

function request() {
  return {
    actorId: "actor",
    targetId: "target",
    powerId: "nullify",
    effectId: "nulificar",
    targetPowerId: "barrier",
    targetEffectId: "protecao",
    actorCharacter: character("actor", [nullifyPower()]),
    targetCharacter: character("target", [targetPower()]),
  };
}

describe("character Nullify encounter integration", () => {
  it.each([false, true])("suppresses active Protection and manages its lifecycle (sustained=%s)", (sustained) => {
    const nullify = nullifyPower({
      modifiers: [
        modifierInstance("concentracao-nulificar", ["nulificar"]),
        ...(sustained ? [modifierInstance("sustentado-nulificar", ["nulificar"])] : []),
      ],
    });
    const protection = targetPower({ effectOptions: { protecao: { duration: "continuo" } } });
    const actor = character("actor", [nullify]);
    const target = character("target", [protection]);
    const initial = session();
    const active = { ...initial, participants: {
      ...initial.participants,
      target: { ...initial.participants.target, protectionEffects: [{
        powerId: protection.id, label: protection.name, duration: "continuo" as const,
        status: "active" as const, rank: protection.rank, impervious: 0,
      }] },
    } };
    const targets = [{ participantId: "target", label: "Target", character: target }];
    expect(listCharacterNullifyOptions(actor, targets, { session: active }).attacks).toHaveLength(1);
    expect(listCharacterNullifyOptions(actor, targets, { session: initial }).attacks).toEqual([]);
    const started = startedEncounter();
    const attack = executeCharacterNullify(started, active, { ...request(), actorCharacter: actor, targetCharacter: target },
      vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(10).mockReturnValueOnce(1));
    expect(attack.summary.outcome).toBe("nullified");
    expect(getActiveMaintainedProtectionRanks(attack.session, "target").rank).toBe(0);
    const suppression = attack.encounter.nullifySuppressions?.[0];
    if (!suppression) throw new Error("missing suppression");
    const copy = duplicateEncounterDocument({
      id: attack.encounter.id, title: "Original", status: "active",
      adminId: "gm", participantUserIds: ["actor", "target"],
      createdAt: new Date(0), updatedAt: new Date(0), version: 1,
      state: attack.encounter, session: attack.session,
    }, "distinct-scene", { title: "Cópia" });
    expect(copy.state.nullifySuppressions?.[0]?.token.encounterId).toBe("distinct-scene");
    expect(copy.state.nullifySuppressions?.[0]?.id).not.toBe(suppression.id);
    expect(attack.encounter.nullifySuppressions?.[0]?.token.encounterId).toBe("encounter");
    const advance = (state: ReturnType<typeof startedEncounter>) =>
      applyEncounterEvent(state, { type: "advance-turn" }).state;
    const theirTurn = advance(attack.encounter);
    const activate = {
      type: "manage-protection" as const, participantId: "target", powerId: protection.id,
      operation: "activate" as const, round: theirTurn.round, requestId: "protection-activation",
    };
    expect(() => executeProtectionCommand(attack.session, theirTurn, activate)).toThrow(/suprimida/);
    const defeated = manageNullifyConcentration({
      state: theirTurn, session: attack.session, userId: "target", adminId: "gm", isAdministrator: false,
      event: { type: "manage-nullify-concentration", mode: "reactivate", participantId: "target",
        concentrationId: suppression.id, turnKey: "1:target" },
      roller: vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(20),
    });
    expect(defeated.state.nullifySuppressions).toEqual([]);
    expect(defeated.session.participants.target.extraEffort.usedTurnKey).toBe("1:target");
    expect(getActiveMaintainedProtectionRanks(executeProtectionCommand(defeated.session, defeated.state, activate), "target").rank).toBe(4);
    const nextRound = advance(theirTurn);
    const input = { state: nextRound, session: attack.session, userId: "actor", adminId: "gm", isAdministrator: false,
      roller: vi.fn(),
      event: { type: "manage-nullify-concentration" as const, mode: "maintain" as const,
        participantId: "actor", concentrationId: suppression.id, turnKey: "2:actor" },
    };
    const maintained = manageNullifyConcentration(input);
    expect(maintained.state.actionsByParticipant.actor.standard).toBe(sustained ? 1 : 0);
    expect(manageNullifyConcentration({ ...input, ...maintained })).toEqual(maintained);
    expect(input.roller).not.toHaveBeenCalled();
    expect(pruneNullifySuppression(advance(nextRound), nextRound).nullifySuppressions).toEqual([]);
  });

  it("lists only ordinary Nullify powers and compatible non-Innate target effects", () => {
    const actor = character("actor", [
      nullifyPower(),
      nullifyPower({
        id: "concentrated",
        name: "Campo concentrado",
        modifiers: [modifierInstance("concentracao-nulificar", ["nulificar"])],
      }),
    ]);
    const target = character("target", [
      targetPower(),
      targetPower({ id: "mystic", descriptors: ["magia"] }),
      targetPower({
        id: "innate",
        modifiers: [modifierInstance("inato", ["protecao"])],
      }),
    ]);

    const options = listCharacterNullifyOptions(actor, [
      { participantId: "target", label: "target", character: target },
    ]);

    expect(options.attacks).toEqual([
      expect.objectContaining({
        powerId: "nullify",
        effectId: "nulificar",
        rank: 5,
        range: "ranged",
        resistance: "vontade",
      }),
    ]);
    expect(options.targets).toEqual([
      {
        participantId: "target",
        label: "target",
        effects: [
          expect.objectContaining({
            powerId: "barrier",
            effectId: "protecao",
            rank: 4,
            descriptors: ["energia"],
            compatiblePowerIds: ["nullify"],
          }),
        ],
      },
    ]);
  });

  it("caps ordinary Nullify using purchased attack plus effect before any roll", () => {
    const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(10).mockReturnValueOnce(1);
    const actor = character("actor", [nullifyPower({ rank: 17 })]);
    expect(() => executeCharacterNullify(
      startedEncounter(), session(), { ...request(), actorCharacter: actor }, roll,
    )).toThrow(/excede 2/);
    expect(roll).not.toHaveBeenCalled();

    const atLimit = character("actor", [nullifyPower({ rank: 16 })]);
    expect(executeCharacterNullify(
      startedEncounter(), session(), { ...request(), actorCharacter: atLimit }, roll,
    ).summary.outcome).toBe("nullified");
  });

  it("includes purchased ranged attack in both the Nullify roll and the PL boundary", () => {
    const dice = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(10).mockReturnValueOnce(1);
    const actor = character("actor", [nullifyPower({ rank: 15 })]);
    actor.advantages = [{ id: "ranged", advantageId: "ataque_a_distancia", ranks: 2 }];
    expect(() => executeCharacterNullify(startedEncounter(), session(),
      { ...request(), actorCharacter: actor }, dice)).toThrow(/excede 2/);
    expect(dice).not.toHaveBeenCalled();

    actor.advantages[0].ranks = 1;
    const result = executeCharacterNullify(startedEncounter(), session(), { ...request(), actorCharacter: actor }, dice);
    expect(result.summary.attackTotal).toBe(17);
  });

  it("derives Dexterity and projected Will, then resolves the canonical Nullify opposition", () => {
    const roll = vi
      .fn()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(1);
    const result = executeCharacterNullify(
      startedEncounter(),
      session(),
      request(),
      roll,
    );

    expect(result.summary).toMatchObject({
      actorId: "actor",
      targetId: "target",
      powerId: "nullify",
      effectId: "nulificar",
      targetPowerId: "barrier",
      targetEffectId: "protecao",
      outcome: "nullified",
      attackTotal: 16,
      defenseClass: 13,
      targetResistance: 4,
      targetResistanceKind: "vontade",
      targetEffect: {
        rank: 4,
        descriptors: ["energia"],
      },
      counter: {
        winner: "first",
        firstTotal: 15,
        secondTotal: 5,
      },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.session.participants.target).toBeDefined();
  });

  it("resolves a miss without running the effect opposition", () => {
    const roll = vi.fn().mockReturnValueOnce(1);
    const result = executeCharacterNullify(
      startedEncounter(),
      session(),
      request(),
      roll,
    );

    expect(result.summary.outcome).toBe("miss");
    expect(result.summary.counter).toBeNull();
    expect(roll).toHaveBeenCalledTimes(1);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("rejects an effect that is not owned by the selected target sheet", () => {
    expect(() =>
      executeCharacterNullify(startedEncounter(), session(), {
        ...request(),
        targetEffectId: "forged-effect",
      }),
    ).toThrow(/target effect/i);
  });

  it("rejects an actor outside the active turn before consuming an action", () => {
    expect(() =>
      executeCharacterNullify(startedEncounter(), session(), {
        ...request(),
        actorId: "target",
        targetId: "actor",
      }),
    ).toThrow(/active participant/i);
  });

  it("lists incompatible descriptor effects only when the scene authorizes Broad", () => {
    const broadPower = nullifyPower({
      id: "broad-nullify",
      descriptors: ["magia"],
      modifiers: [modifierInstance("amplo", ["nulificar"])],
    });
    const target = character("target", [
      targetPower({ id: "technology", descriptors: ["tecnologia"] }),
    ]);
    const targetInput = [
      { participantId: "target", label: "target", character: target },
    ];

    expect(
      listCharacterNullifyOptions(character("actor", [broadPower]), targetInput)
        .targets,
    ).toEqual([]);
    expect(
      listCharacterNullifyOptions(
        character("actor", [broadPower]),
        targetInput,
        { allowBroad: true },
      ).targets,
    ).toEqual([
      expect.objectContaining({
        effects: [
          expect.objectContaining({
            powerId: "technology",
            effectId: "protecao",
            compatiblePowerIds: [],
            broadCompatiblePowerIds: ["broad-nullify"],
          }),
        ],
      }),
    ]);
  });

  it("derives a server-scoped Broad authorization and resolves an incompatible target", () => {
    const broadPower = nullifyPower({
      id: "broad-nullify",
      descriptors: ["magia"],
      modifiers: [modifierInstance("amplo", ["nulificar"])],
    });
    const target = character("target", [
      targetPower({ id: "technology", descriptors: ["tecnologia"] }),
    ]);
    const broadAuthorization = createCharacterNullifyBroadAuthorization(
      "admin-1",
      broadPower,
      "nulificar",
      target,
      "technology",
      "protecao",
    );
    expect(broadAuthorization).toEqual({
      descriptor: "magia",
      effectIds: ["protecao"],
    });

    const roll = vi
      .fn()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(1);
    const result = executeCharacterNullify(
      startedEncounter(),
      session(),
      {
        ...request(),
        powerId: "broad-nullify",
        actorCharacter: character("actor", [broadPower]),
        targetCharacter: target,
        targetPowerId: "technology",
        broadAuthorization,
      },
      roll,
    );

    expect(result.summary.outcome).toBe("nullified");
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("rejects an incompatible Broad target without a server authorization before rolling", () => {
    const broadPower = nullifyPower({
      id: "broad-nullify",
      descriptors: ["magia"],
      modifiers: [modifierInstance("amplo", ["nulificar"])],
    });
    const roll = vi.fn();

    expect(() =>
      executeCharacterNullify(
        startedEncounter(),
        session(),
        {
          ...request(),
          powerId: "broad-nullify",
          actorCharacter: character("actor", [broadPower]),
          targetCharacter: character("target", [
            targetPower({ id: "technology", descriptors: ["tecnologia"] }),
          ]),
          targetPowerId: "technology",
        },
        roll,
      ),
    ).toThrow(/descriptor|authorization/i);
    expect(roll).not.toHaveBeenCalled();
  });

  it("does not derive Broad authorization without scene authority or with an ambiguous descriptor", () => {
    const broadPower = nullifyPower({
      id: "broad-nullify",
      descriptors: ["magia", "arcana"],
      modifiers: [modifierInstance("amplo", ["nulificar"])],
    });
    const target = character("target", [
      targetPower({ id: "technology", descriptors: ["tecnologia"] }),
    ]);

    expect(
      createCharacterNullifyBroadAuthorization(
        "",
        broadPower,
        "nulificar",
        target,
        "technology",
        "protecao",
      ),
    ).toBeUndefined();
    expect(
      createCharacterNullifyBroadAuthorization(
        "admin-1",
        broadPower,
        "nulificar",
        target,
        "technology",
        "protecao",
      ),
    ).toBeUndefined();
  });
});

it.each([false, true])("interrupts Permanent Flight and restores it only after the external suppression passes (%s)", async (concentration) => {
  const nullify = nullifyPower({ modifiers: concentration ? [modifierInstance("concentracao-nulificar", ["nulificar"])] : [] });
  const flight = targetPower({
    id: "flight", name: "Voo", modifiers: [modifierInstance("duracao-aumentada", ["voo"]), {
      ...modifierInstance("permanente", ["voo"]), modifier: {
        ...modifierInstance("permanente", ["voo"]).modifier, type: "falha", costPerRank: -1,
      },
    }],
    effects: [effect("voo", "Voo", { category: "movimento", action: "livre", duration: "sustentado" })],
  });
  const { createMaintainedMovementOptions } = await import("@/modules/power-uses/domain/maintained-movement");
  const { listChargeMovementModes } = await import("./prepare-ground-charge");
  const { advanceEncounterTurn } = await import("../domain/advance-encounter-turn");
  const initial = session();
  const stored = { ...initial, participants: { ...initial.participants,
    target: { ...initial.participants.target, movementEffects: createMaintainedMovementOptions([flight]) },
  } };
  const target = character("target", [flight]);
  const actor = character("actor", [nullify]);
  expect(listCharacterNullifyOptions(actor, [{ participantId: "target", label: "Alvo", character: target }],
    { session: stored }).targets[0].effects).toMatchObject([{ powerId: "flight", effectId: "voo" }]);
  const result = executeCharacterNullify(startedEncounter(), stored, { ...request(),
    targetPowerId: "flight", targetEffectId: "voo", actorCharacter: actor, targetCharacter: target,
  }, vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(10).mockReturnValueOnce(1));
  expect(result.summary.outcome).toBe("nullified");
  expect(result.session.participants.target.movementEffects?.[0].status).toBe("interrupted");
  expect(listChargeMovementModes(target, { session: result.session, participantId: "target",
    suppressions: result.encounter.nullifySuppressions }).map(({ mode }) => mode)).toEqual(["ground"]);
  let next = advanceEncounterTurn(result.encounter, result.session);
  expect(next.session.participants.target.movementEffects?.[0].status).toBe(concentration ? "interrupted" : "active");
  if (concentration) {
    expect(next.encounter.nullifySuppressions?.[0].token.effectId).toBe("voo");
    next = advanceEncounterTurn(next.encounter, next.session);
    next = advanceEncounterTurn(next.encounter, next.session);
    expect(next.encounter.nullifySuppressions).toEqual([]);
    expect(next.session.participants.target.movementEffects?.[0].status).toBe("active");
  }
});

it.each([false, true])("shares a successful Nullify across allocated members but only concentration locks the array (%s)", async (concentration) => {
  const { projectEncounterPowerOptions } = await import("./project-encounter-power-options");
  const { hasSuppressedActivePower } = await import("@/modules/power-uses/domain/nullify-suppression-ledger");
  const { listDynamicArrays } = await import("@/modules/power-uses/domain/dynamic-alternate-effects");
  const dynamicModifier = modifierInstance("efeito-alternativo-dinamico", []);
  const nullify = nullifyPower({ modifiers: concentration ? [modifierInstance("concentracao-nulificar", ["nulificar"])] : [] });
  const flight = targetPower({
    id: "flight", name: "Voo", rank: 1, modifiers: [dynamicModifier],
    effects: [effect("voo", "Voo", { category: "movimento", action: "livre", duration: "sustentado" })],
  });
  const protection = targetPower({
    modifiers: [dynamicModifier], alternatives: [flight], effectOptions: { protecao: { duration: "continuo" } },
  });
  const target = character("target", [protection, targetPower({ id: "unrelated" })]);
  const { createMaintainedMovementOptions } = await import("@/modules/power-uses/domain/maintained-movement");
  const initial = session();
  const stored = { ...initial, participants: { ...initial.participants,
    target: { ...initial.participants.target,
      movementEffects: createMaintainedMovementOptions([{ ...flight, modifiers: [] }]).map((entry) => ({
        ...entry, status: "active" as const, maintainedRound: 1,
      })),
      protectionEffects: [{ powerId: protection.id, label: protection.name, duration: "continuo" as const,
        status: "active" as const, rank: 2, impervious: 0 }],
    },
  } };
  const encounter = { ...startedEncounter(), dynamicArrayHistory: [{
    actorId: "target", arrayId: protection.id, round: 1, points: 3,
    entries: [{ powerId: "barrier", effectId: "protecao", rank: 2 }, { powerId: "flight", effectId: "voo", rank: 1 }],
  }] };
  expect(projectEncounterPowerOptions(encounter, stored, "target", target).powers.map(({ id }) => id))
    .toEqual(["barrier", "flight", "unrelated"]);
  const result = executeCharacterNullify(encounter, stored, { ...request(),
    actorCharacter: character("actor", [nullify]), targetCharacter: target,
  }, vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(10).mockReturnValueOnce(1));
  expect(result.summary.outcome).toBe("nullified");
  expect(result.session.participants.target.movementEffects?.[0].status).toBe("interrupted");
  expect(getActiveMaintainedProtectionRanks(result.session, "target").rank).toBe(0);
  const reloaded = JSON.parse(JSON.stringify(result.encounter)) as typeof result.encounter;
  expect(projectEncounterPowerOptions(reloaded, result.session, "target", target).powers.map(({ id }) => id))
    .toEqual(concentration ? ["unrelated"] : ["barrier", "flight", "unrelated"]);
  expect(hasSuppressedActivePower(reloaded.nullifySuppressions, "target", "flight")).toBe(concentration);
  expect(hasSuppressedActivePower(reloaded.nullifySuppressions, "actor", "flight")).toBe(false);
  if (concentration) expect(listDynamicArrays(reloaded, result.session, "target", target.powers)[0]?.changeBlockedReason)
    .toMatch(/suprimido/);
});

it("reconciles movement and Protection on dynamic ranks, exclusive switches and later re-selection", async () => {
  const { reconcileArrayMaintenance } = await import("./reconcile-array-maintenance");
  const { EFFECTS } = await import("@/lib/powers/effects");
  const dynamicModifier = modifierInstance("efeito-alternativo-dinamico", []);
  const flight = targetPower({
    id: "flight", name: "Voo", rank: 1, modifiers: [dynamicModifier],
    effects: [effect("voo", "Voo", { category: "movimento", action: "livre", duration: "sustentado" })],
  });
  const staticPower = targetPower({ id: "damage", rank: 2, effects: [EFFECTS.find(({ id }) => id === "dano")!] });
  const protection = targetPower({
    modifiers: [dynamicModifier], alternatives: [flight, staticPower],
    effectOptions: { protecao: { duration: "continuo" } },
  });
  const target = character("target", [protection]);
  const { createMaintainedMovementOptions } = await import("@/modules/power-uses/domain/maintained-movement");
  const initial = session();
  const stored = { ...initial, participants: { ...initial.participants,
    target: { ...initial.participants.target,
      movementEffects: createMaintainedMovementOptions([{ ...flight, modifiers: [] }]).map((entry) => ({
        ...entry, status: "active" as const, maintainedRound: 1,
      })),
      protectionEffects: [{ powerId: protection.id, label: protection.name, duration: "continuo" as const,
        status: "active" as const, rank: 2, impervious: 0 }],
    },
  } };
  const together = { ...startedEncounter(), dynamicArrayHistory: [{
    actorId: "target", arrayId: protection.id, round: 1, points: 3,
    entries: [{ powerId: "barrier", effectId: "protecao", rank: 2 }, { powerId: "flight", effectId: "voo", rank: 1 }],
  }] };
  const increased = { ...together, dynamicArrayHistory: [{
    ...together.dynamicArrayHistory[0], round: 2, points: 4,
    entries: [{ powerId: "barrier", effectId: "protecao", rank: 3 }, { powerId: "flight", effectId: "voo", rank: 1 }],
  }] };
  const samePowers = reconcileArrayMaintenance(together, increased, stored, "target", target, "barrier");
  expect(getActiveMaintainedProtectionRanks(samePowers, "target").rank).toBe(3);
  expect(samePowers.participants.target.movementEffects?.[0]).toMatchObject({ status: "active", maintainedRound: 1 });

  const exclusive = { ...increased, dynamicArrayHistory: [{
    ...increased.dynamicArrayHistory[0], round: 3, points: 2, entries: [], staticMemberId: "damage",
  }] };
  const dropped = reconcileArrayMaintenance(increased, exclusive, samePowers, "target", target, "barrier");
  expect(dropped.participants.target.movementEffects).toEqual([]);
  expect(dropped.participants.target.protectionEffects).toEqual([]);
  const returned = reconcileArrayMaintenance(exclusive, together, dropped, "target", target, "barrier");
  expect(returned.participants.target.movementEffects?.[0]).toMatchObject({ status: "inactive" });
  expect(returned.participants.target.protectionEffects?.[0]).toMatchObject({ status: "inactive", rank: 2 });
  expect(getActiveMaintainedProtectionRanks(returned, "target").rank).toBe(0);
});

it("seeds only the initial dynamic member's movement and Protection options", async () => {
  const { createCharacterEncounterSessionRegistration } = await import("./create-encounter-session");
  const dynamicModifier = modifierInstance("efeito-alternativo-dinamico", []);
  const flight = targetPower({
    id: "flight", name: "Voo", rank: 4, modifiers: [dynamicModifier],
    effects: [effect("voo", "Voo", { category: "movimento", action: "livre", duration: "sustentado" })],
  });
  const protection = targetPower({
    modifiers: [dynamicModifier], effectOptions: { protecao: { duration: "continuo" } },
  });
  const flightFirst = createCharacterEncounterSessionRegistration("target",
    character("target", [{ ...flight, alternatives: [protection] }]));
  expect(flightFirst.movementEffects).toMatchObject([{ powerId: "flight", status: "inactive", rank: 4 }]);
  expect(flightFirst.protectionEffects).toBeUndefined();
  const protectionFirst = createCharacterEncounterSessionRegistration("target",
    character("target", [{ ...protection, alternatives: [flight] }]));
  expect(protectionFirst.movementEffects).toEqual([]);
  expect(protectionFirst.protectionEffects).toMatchObject([{ powerId: "barrier", status: "inactive", rank: 4 }]);
});

it("keeps a named primary Flight active at its newly allocated rank but never restarts it after zero", async () => {
  const { createCharacterEncounterSessionRegistration } = await import("./create-encounter-session");
  const { reconcileArrayMaintenance } = await import("./reconcile-array-maintenance");
  const { manageMovementEffect } = await import("./manage-movement-effect");
  const { applyEncounterArrayInput } = await import("@/modules/power-uses/domain/encounter-array-selection");
  const dynamic = modifierInstance("efeito-alternativo-dinamico", []);
  const wing = targetPower({ id: "flight", name: "Emitter", primaryArrangementName: "Asas",
    modifiers: [dynamic], effects: [effect("voo", "Voo", { category: "movimento", action: "livre", duration: "sustentado" })],
    alternatives: [targetPower({ modifiers: [dynamic], effectOptions: { protecao: { duration: "continuo" } } })],
  });
  const sheet = character("actor", [wing]);
  const encounter = startedEncounter();
  const registered = applySessionEvent(createSessionState(), createCharacterEncounterSessionRegistration("actor", sheet)).state;
  const activate = { type: "manage-movement-effect" as const, participantId: "actor", operation: "activate" as const,
    powerId: wing.id, expectedVersion: 1 };
  const active = manageMovementEffect(encounter, registered, 1, activate);
  expect(active.session.participants.actor.movementEffects?.[0].status).toBe("active");
  const choose = (rank: number) => ({ arrayId: wing.id, encounterVersion: 1,
    entries: rank ? [{ powerId: wing.id, effectId: "voo", rank }] : [] });
  const allocated = applyEncounterArrayInput(active.state, active.session, "actor", sheet, choose(2));
  const reduced = reconcileArrayMaintenance(active.state, allocated, active.session, "actor", sheet, wing.id);
  expect(reduced.participants.actor.movementEffects?.[0]).toMatchObject({ rank: 2, status: "active", maintainedRound: 1 });
  const round2 = { ...allocated, round: 2 };
  const zero = applyEncounterArrayInput(round2, reduced, "actor", sheet, choose(0));
  const dropped = reconcileArrayMaintenance(round2, zero, reduced, "actor", sheet, wing.id);
  expect(dropped.participants.actor.movementEffects).toEqual([]);
  const reloaded = JSON.parse(JSON.stringify({ ...zero, round: 3 })) as typeof zero;
  const returned = applyEncounterArrayInput(reloaded, dropped, "actor", sheet, choose(2));
  expect(reconcileArrayMaintenance(reloaded, returned, dropped, "actor", sheet, wing.id)
    .participants.actor.movementEffects?.[0]).toMatchObject({ rank: 2, status: "inactive" });
});

it("migrates a previously frozen root-only Device and disables its actual alternate after a second loss", async () => {
  const { adjudicateDeviceLifecycle } = await import("@/modules/asset-uses/domain/device-lifecycle");
  const { reconcileSessionMovement } = await import("@/modules/power-uses/domain/movement-effect-session");
  const { interruptUnavailableProtection } = await import("@/modules/power-uses/domain/maintained-protection");
  const { reconcileArrayMaintenance } = await import("./reconcile-array-maintenance");
  const { manageMovementEffect } = await import("./manage-movement-effect");
  const { applyEncounterArrayInput } = await import("@/modules/power-uses/domain/encounter-array-selection");
  const { EFFECTS } = await import("@/lib/powers/effects");
  const dynamic = modifierInstance("efeito-alternativo-dinamico", []);
  const wing = targetPower({ id: "flight", name: "Asas", rank: 2, modifiers: [dynamic],
    effects: [effect("voo", "Voo", { category: "movimento", action: "livre", duration: "sustentado" })],
  });
  const shield = targetPower({ rank: 2, modifiers: [dynamic], effectOptions: { protecao: { duration: "continuo" } } });
  const root = targetPower({ id: "beam", rank: 6, modifiers: [dynamic], alternatives: [wing, shield],
    effects: [EFFECTS.find(({ id }) => id === "dano")!],
  });
  const asset = { id: "old-emitter", name: "Emissor", kind: "device" as const, pointCost: 6,
    linkedPowerIds: [root.id] };
  const sheet = { ...character("actor", [root]), assets: [asset] };
  const firstLossCommand = { participantId: "actor", assetId: asset.id, operation: "off-action-loss" as const };
  const firstLoss = adjudicateDeviceLifecycle(session(), [asset], new Set([root.id]), firstLossCommand);
  const legacy = JSON.parse(JSON.stringify(firstLoss)) as typeof firstLoss;
  expect(legacy.participants.actor.deviceLifecycle?.assets[0].linkedPowerIds).toEqual([root.id]);
  const editedAsset = { ...asset, name: "Não usar edição", linkedPowerIds: ["independent"] };
  const recovered = adjudicateDeviceLifecycle(legacy, [editedAsset], new Set(["independent"]), {
    ...firstLossCommand, operation: "recover",
  }, sheet.powers);
  expect(recovered.participants.actor.deviceLifecycle?.assets[0]).toMatchObject({
    name: "Emissor", linkedPowerIds: ["beam", "flight", "barrier"],
  });
  const encounter = startedEncounter();
  const allocated = applyEncounterArrayInput(encounter, recovered, "actor", sheet, {
    arrayId: "beam", encounterVersion: 1, entries: [
      { powerId: wing.id, effectId: "voo", rank: 2 }, { powerId: shield.id, effectId: "protecao", rank: 2 },
    ],
  });
  const ready = reconcileArrayMaintenance(encounter, allocated, recovered, "actor", sheet, root.id);
  const activation = { type: "manage-movement-effect" as const, participantId: "actor", operation: "activate" as const,
    powerId: wing.id, expectedVersion: 1 };
  const active = executeProtectionCommand(manageMovementEffect(allocated, ready, 1, activation).session, allocated, {
    type: "manage-protection", participantId: "actor", powerId: shield.id,
    operation: "activate", round: allocated.round, requestId: "legacy-before-loss",
  });
  expect(getActiveMaintainedProtectionRanks(active, "actor").rank).toBe(2);
  const independent = { ...active.participants.actor.movementEffects![0], powerId: "independent" };
  const withUnrelated = { ...active, participants: { ...active.participants,
    actor: { ...active.participants.actor, movementEffects: [...active.participants.actor.movementEffects!, independent] },
    target: { ...active.participants.target, movementEffects: [independent] },
  } };
  const lostAgain = reconcileSessionMovement(interruptUnavailableProtection(
    adjudicateDeviceLifecycle(withUnrelated, [], new Set(), firstLossCommand, sheet.powers),
  ));
  const restored = JSON.parse(JSON.stringify(lostAgain)) as typeof lostAgain;
  expect(restored.participants.actor.movementEffects?.map(({ powerId, status }) => [powerId, status]))
    .toEqual([["flight", "interrupted"], ["independent", "active"]]);
  expect(restored.participants.target.movementEffects?.[0].status).toBe("active");
  expect(restored.participants.actor.protectionEffects?.[0].status).toBe("interrupted");
  expect(getActiveMaintainedProtectionRanks(restored, "actor").rank).toBe(0);
  expect(() => manageMovementEffect(allocated, restored, 1, activation)).toThrow(/indisponível/);
  const objectRecovered = reconcileSessionMovement(adjudicateDeviceLifecycle(restored, [], new Set(), {
    ...firstLossCommand, operation: "recover",
  }, sheet.powers));
  expect(objectRecovered.participants.actor.movementEffects?.[0].status).toBe("interrupted");
  expect(getActiveMaintainedProtectionRanks(objectRecovered, "actor").rank).toBe(0);
  expect(manageMovementEffect(allocated, objectRecovered, 1, activation)
    .session.participants.actor.movementEffects?.[0].status).toBe("active");
});

it("ends only the purchased Environment field on a successful instantaneous Nullify", async () => {
  const { EFFECTS } = await import("@/lib/powers/effects");
  const purchased = targetPower({
    id: "storm", name: "Tempestade", rank: 2,
    effects: EFFECTS.filter(({ id }) => id === "ambiente"),
    effectOptions: { ambiente: { sceneEnvironmentMode: "visibility", ppCost: 2 } },
  });
  const base = startedEncounter();
  const state = { ...base, participants: { ...base.participants,
    target: { ...base.participants.target, position: { x: 10, y: 0 } },
  }, activeSceneEnvironment: [
    { participantId: "target", powerId: "storm", rank: 2, tier: 2, mode: "visibility", startedVersion: 2, maintainedRound: 1, ownerId: "target", sheetId: "char-target" },
    { participantId: "target", powerId: "unrelated", rank: 1, tier: 1, mode: "light", startedVersion: 3, maintainedRound: 1, ownerId: "target", sheetId: "char-target" },
  ] as const };
  const input = { ...request(), targetPowerId: "storm", targetEffectId: "ambiente", targetCharacter: character("target", [purchased]) };
  const resisted = executeCharacterNullify(state, session(), input, vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1).mockReturnValueOnce(20));
  expect(resisted.summary.outcome).not.toBe("nullified");
  expect(resisted.encounter.activeSceneEnvironment).toEqual(state.activeSceneEnvironment);
  const ended = executeCharacterNullify(state, session(), input, vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(20).mockReturnValueOnce(1));
  expect(ended.summary.outcome).toBe("nullified");
  expect(ended.encounter.activeSceneEnvironment?.map(({ powerId }) => powerId)).toEqual(["unrelated"]);
  expect(ended.encounter.nullifySuppressions).toBeUndefined();
});

it("removes only the actual Variable allocation after successful Nullify and preserves its turn latch", async () => {
  const { EFFECTS } = await import("@/lib/powers/effects");
  const { executeSceneVariable } = await import("./execute-scene-variable");
  const { getEnhancedTraitRank } = await import("@/modules/power-uses/domain/enhanced-trait-session");
  const purchased = targetPower({
    id: "adapt", rank: 1, effects: EFFECTS.filter(({ id }) => id === "variavel"),
    effectOptions: { variavel: { variableScope: "adaptação-motora" } },
  });
  const targetCharacter = character("target", [purchased]);
  const base = startedEncounter();
  const targetTurn = applyEncounterEvent(base, { type: "advance-turn" }).state;
  const configured = executeSceneVariable(targetTurn, session(), 4, {
    type: "manage-scene-variable", participantId: "target", powerId: "adapt", expectedVersion: 4,
    operation: "configure", choices: ["FOR:1"],
  }, targetCharacter);
  const next = applyEncounterEvent(configured.encounter, { type: "advance-turn" }).state;
  const applied = executeCharacterNullify(next, configured.session, { ...request(),
    targetPowerId: "adapt", targetEffectId: "variavel", targetCharacter,
  }, vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(20).mockReturnValueOnce(1));
  expect(applied.summary.outcome).toBe("nullified");
  expect(getEnhancedTraitRank(applied.session, "target", "ability", "FOR")).toBe(0);
  expect(applied.session.participants.target.variableConfiguredAt).toEqual({ adapt: targetTurn.round });
});

it("retires the one linked Summon without reusing or inventing its NPC sheet on direct Nullify", async () => {
  const { EFFECTS } = await import("@/lib/powers/effects");
  const purchased = targetPower({
    id: "call", rank: 2, effects: EFFECTS.filter(({ id }) => id === "invocar"),
    effectOptions: { invocar: { summonTemplateId: "char-helper" } },
  });
  const token = "scene-summon:target:call";
  const base = startedEncounter();
  const state = { ...base, participants: { ...base.participants,
    [token]: { id: token, userId: "gm", characterId: "char-helper", npcCampaignId: "campaign", label: "Capanga", initiative: 5 },
  }, initiativeOrder: [...base.initiativeOrder, token], pendingSceneSummonsById: { [token]: 1 },
    actionsByParticipant: { ...base.actionsByParticipant, [token]: { move: 0, standard: 0, free: 0 } },
    minionParticipantIds: [token], sceneSummons: [{ casterId: "target", casterSheetId: "char-target",
      casterOwnerId: "target", powerId: "call", token, rank: 2, createdRound: 1, maintainedRound: 1 }],
  };
  const minion = applySessionEvent(session(), { type: "register-participant", participantId: token, kind: "character" }).state;
  const result = executeCharacterNullify(state, minion, { ...request(), targetPowerId: "call", targetEffectId: "invocar",
    targetCharacter: character("target", [purchased]),
  }, vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(20).mockReturnValueOnce(1));
  expect(result.summary.outcome).toBe("nullified");
  expect(result.encounter.participants[token]).toBeUndefined();
  expect(result.session.participants[token]).toBeUndefined();
  expect(result.encounter.initiativeOrder).toEqual(base.initiativeOrder);
  expect(result.encounter.retiredSceneSummons).toMatchObject([{ token, templateId: "char-helper", canReturn: true }]);
});

it("matches shared or selected-effect descriptors in options and execution, never a sibling-only descriptor", () => {
  const actor = character("actor", [
    nullifyPower({ id: "magic", descriptors: [], effectDescriptors: { nulificar: ["MAGIA"] } }),
    nullifyPower({ id: "fire", descriptors: [], effectDescriptors: { nulificar: ["Fogo"] } }),
    nullifyPower({ id: "ice", descriptors: [], effectDescriptors: { nulificar: ["Gelo"] } }),
  ]);
  const target = character("target", [targetPower({
    descriptors: ["Magia"],
    effects: [effect("protecao", "Barreira ígnea"), effect("imunidade", "Barreira de gelo")],
    effectDescriptors: { protecao: ["Fogo", "mágia"], imunidade: ["Gelo"] },
  })]);
  const options = listCharacterNullifyOptions(actor, [{ participantId: "target", label: "Target", character: target }]);
  expect(options.targets[0].effects).toEqual([
    expect.objectContaining({ effectId: "protecao", descriptors: ["Magia", "Fogo"], compatiblePowerIds: ["magic", "fire"] }),
    expect.objectContaining({ effectId: "imunidade", descriptors: ["Magia", "Gelo"], compatiblePowerIds: ["magic", "ice"] }),
  ]);
  const wrongRoll = vi.fn();
  expect(() => executeCharacterNullify(startedEncounter(), session(),
    { ...request(), powerId: "ice", actorCharacter: actor, targetCharacter: target }, wrongRoll)).toThrow(/descriptors do not match/);
  expect(wrongRoll).not.toHaveBeenCalled();
  for (const powerId of ["magic", "fire"]) {
    const result = executeCharacterNullify(startedEncounter(), session(),
      { ...request(), powerId, actorCharacter: actor, targetCharacter: target }, vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(20).mockReturnValueOnce(1));
    expect(result.summary.outcome).toBe("nullified");
  }
});
