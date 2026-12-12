import { setEncounterSecondChanceApproval } from "@/modules/encounter-state/domain/second-chance-approvals";
import type { Power } from "@/modules/powers";
import { projectEncounterGrabConditions } from "@/modules/encounter-state/domain/grab-maneuver";
import { applySessionEvent } from "@/modules/session-state";
import { describe, expect, it, vi } from "vitest";
import { getDamageResistancePenalty } from "./execute-character-damage-attack";
import {
  executeGrabFromSheets,
  resolveGrabCommandState,
} from "./execute-grab-from-sheets";
import { parseGrabInput } from "./parse-grab-input";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const input = {
  kind: "grab",
  actorId: "actor",
  targetId: "holder",
  expectedVersion: 3,
} as const;

describe("Agarrar uses authoritative attack and resistance facts", () => {
  it("uses the attack before resistance and reads rank from the actor's sheet", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const dice = vi.fn().mockReturnValueOnce(13).mockReturnValueOnce(11);
    const result = executeGrabFromSheets(
      encounter,
      session,
      input,
      actor,
      holder,
      dice,
    );
    expect(dice).toHaveBeenCalledTimes(2);
    expect(result.outcome).toBe("holding");
    expect(result.encounter.participants.actor.grabHold).toMatchObject({
      rank: 4,
      degree: 1,
    });
  });

  it("does not roll or spend for a foreign sheet, unavailable target, or untrusted facts", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const dice = vi.fn(() => 20);
    expect(() =>
      executeGrabFromSheets(
        encounter,
        session,
        input,
        actor,
        { ...holder, userId: "other" },
        dice,
      ),
    ).toThrow();
    expect(() =>
      executeGrabFromSheets(
        encounter,
        session,
        { ...input, targetId: "object" },
        actor,
        holder,
        dice,
      ),
    ).toThrow();
    expect(dice).not.toHaveBeenCalled();
    expect(() => parseGrabInput({ ...input, rank: 99 })).toThrow();
    expect(() => parseGrabInput({ ...input, expectedVersion: 0 })).toThrow();
    expect(() => parseGrabInput({ ...input, actorId: " actor " })).toThrow();
    expect(parseGrabInput(input)).toEqual(input);
  });
});

it("uses one standard action for an authoritative Fast Grab: attack, ordinary Damage, then hold resistance", () => {
  const { encounter, session, actor, holder } = disarmFixture();
  const dice = vi
    .fn()
    .mockReturnValueOnce(13)
    .mockReturnValueOnce(3)
    .mockReturnValueOnce(11);
  const fast = { ...input, kind: "fast-grab" } as const;
  expect(() =>
    executeGrabFromSheets(encounter, session, fast, actor, holder, dice),
  ).toThrow(/vantagem/);
  expect(dice).not.toHaveBeenCalled();
  const trained = {
    ...actor,
    advantages: [{ id: "adv-fast", advantageId: "agarrar_rapido", ranks: 1 }],
  };
  const observeOwnFace = vi.fn();
  const result = resolveGrabCommandState(
    encounter,
    session,
    fast,
    trained,
    holder,
    dice,
    observeOwnFace,
  );
  expect(dice).toHaveBeenCalledTimes(3);
  expect(observeOwnFace.mock.calls).toEqual([[13]]);
  expect(result.state.actionsByParticipant.actor).toMatchObject({
    standard: 0,
    move: 1,
  });
  expect(result.state.participants.actor.grabHold?.targetId).toBe("holder");
  expect(getDamageResistancePenalty(result.session.participants.holder)).toBe(
    -1,
  );
});

it("keeps a Fast Grab natural-20 hit but denies critical Damage against a non-minion", () => {
  const { encounter, session, actor, holder } = disarmFixture();
  const trained = { ...actor, advantages: [{ id: "fast", advantageId: "agarrar_rapido", ranks: 1 }] };
  const go = (minionParticipantIds: string[]) => resolveGrabCommandState(
    { ...encounter, minionParticipantIds }, session, { ...input, kind: "fast-grab" }, trained, holder,
    vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(19).mockReturnValueOnce(11),
  );
  const normal = go([]);
  const fromMinion = go(["actor"]);
  expect(normal.state.lastGrab?.outcome).toBe("holding");
  expect(getDamageResistancePenalty(normal.session.participants.holder)).toBe(-1);
  expect(fromMinion.state.lastGrab?.outcome).toBe("holding");
  expect(getDamageResistancePenalty(fromMinion.session.participants.holder)).toBe(0);
});

it.each([[11, 2], [12, undefined]] as const)(
  "binds a minion only if it actually fails the Grab resistance (%s)",
  (save, degree) => {
    const { encounter, session, actor, holder } = disarmFixture();
    const result = executeGrabFromSheets({ ...encounter, minionParticipantIds: ["holder"] }, session,
      input, actor, holder, vi.fn().mockReturnValueOnce(13).mockReturnValueOnce(save));
    expect(result.encounter.participants.actor.grabHold?.degree).toBe(degree);
  },
);

it("retains the unarmed Damage when the target resists a Fast Grab", () => {
  const { encounter, session, actor, holder } = disarmFixture();
  const dice = vi
    .fn()
    .mockReturnValueOnce(13)
    .mockReturnValueOnce(3)
    .mockReturnValueOnce(12);
  const fast = { ...input, kind: "fast-grab" } as const;
  const trained = {
    ...actor,
    advantages: [{ id: "adv-fast", advantageId: "agarrar_rapido", ranks: 1 }],
  };
  const result = resolveGrabCommandState(
    encounter,
    session,
    fast,
    trained,
    holder,
    dice,
  );
  expect(result.state.lastGrab?.outcome).toBe("resisted");
  expect(result.state.participants.actor.grabHold).toBeUndefined();
  expect(getDamageResistancePenalty(result.session.participants.holder)).toBe(
    -1,
  );
});

it("does not give ordinary Grab the unarmed specialty, but uses it on the Fast Grab strike", () => {
  const f = disarmFixture();
  const actor = {
    ...f.actor,
    skills: [
      {
        id: "unarmed",
        name: "Desarmado",
        attribute: "LUT",
        parentId: "COMBATE_CORPO_A_CORPO",
        specialization: "Desarmado",
        value: 6,
      },
    ],
    advantages: [{ id: "fast", advantageId: "agarrar_rapido", ranks: 1 }],
  };
  const ordinary = vi.fn(() => 3);
  expect(
    executeGrabFromSheets(
      f.encounter,
      f.session,
      input,
      actor,
      f.holder,
      ordinary,
    ).outcome,
  ).toBe("missed");
  expect(ordinary).toHaveBeenCalledTimes(1);
  const dice = vi
    .fn()
    .mockReturnValueOnce(3)
    .mockReturnValueOnce(19)
    .mockReturnValueOnce(11);
  expect(
    executeGrabFromSheets(
      f.encounter,
      f.session,
      { ...input, kind: "fast-grab" },
      actor,
      f.holder,
      dice,
    ).outcome,
  ).toBe("holding");
  expect(dice).toHaveBeenCalledTimes(3);
});

it("counts weakened Fighting once for the actual Grab attack check", () => {
  const f = disarmFixture();
  const weakened = applySessionEvent(f.session, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: "weakened-fighting",
      participantId: "actor",
      traitId: "LUT",
      points: 2,
      maximum: 5,
    },
  }).state;
  const dice = vi.fn().mockReturnValueOnce(5).mockReturnValueOnce(11);
  expect(
    executeGrabFromSheets(f.encounter, weakened, input, f.actor, f.holder, dice)
      .outcome,
  ).toBe("holding");
  expect(dice).toHaveBeenCalledTimes(2);
});

describe("Agarrar Dodge resistance with Weaken", () => {
  const cases = [
    {
      description: "subtracts directly weakened Dodge",
      strength: 2,
      loss: 4,
      die: 9,
      total: 12,
      trait: "dodge",
      outcome: "holding",
    },
    {
      description: "switches to Strength when it becomes the better resistance",
      strength: 5,
      loss: 4,
      die: 9,
      total: 14,
      trait: "strength",
      outcome: "resisted",
    },
    {
      description: "does not subtract more than the purchased Dodge",
      strength: 0,
      loss: 7,
      die: 12,
      total: 14,
      trait: "dodge",
      outcome: "resisted",
    },
    {
      description: "does not halve resistance when Vulnerable",
      strength: 1,
      loss: 4,
      die: 11,
      total: 14,
      trait: "dodge",
      outcome: "resisted",
      condition: "vulnerable",
    },
    {
      description: "does not zero resistance when Defenseless",
      strength: 1,
      loss: 4,
      die: 11,
      total: 14,
      trait: "dodge",
      outcome: "resisted",
      condition: "defenseless",
    },
    {
      description: "combines separate Agility and Dodge losses",
      strength: 0,
      loss: 4,
      agilityLoss: 2,
      die: 12,
      total: 14,
      trait: "dodge",
      outcome: "resisted",
    },
  ];

  it.each(cases)(
    "$description",
    ({
      strength,
      loss,
      die,
      total,
      trait,
      outcome,
      condition,
      agilityLoss,
    }) => {
      const f = disarmFixture();
      const holder = {
        ...f.holder,
        attributes: f.holder.attributes.map((attribute) =>
          attribute.id === "FOR"
            ? { ...attribute, value: strength }
            : attribute.id === "AGI"
              ? { ...attribute, value: 2 }
              : attribute,
        ),
        defenses: {
          aparar: 0,
          fortitude: 0,
          resistencia: 0,
          vontade: 0,
          ...f.holder.defenses,
          esquiva: 5,
        },
      };
      let session = applySessionEvent(f.session, {
        type: "apply-weakened-trait",
        weakenedTrait: {
          id: "weakened-dodge",
          participantId: "holder",
          traitId: "esquiva",
          points: loss,
          maximum: loss,
        },
      }).state;
      if (agilityLoss !== undefined) {
        session = applySessionEvent(session, {
          type: "apply-weakened-trait",
          weakenedTrait: {
            id: "weakened-agility",
            participantId: "holder",
            traitId: "AGI",
            points: agilityLoss,
            maximum: agilityLoss,
          },
        }).state;
      }
      if (condition !== undefined) {
        session = applySessionEvent(session, {
          type: "apply-condition",
          condition: {
            id: "active-defense-condition",
            participantId: "holder",
            conditionId: condition,
            label: condition,
            source: "test",
            duration: { kind: "rounds", remaining: 1 },
            components: ["condition"],
          },
        }).state;
      }
      const dice = vi.fn().mockReturnValueOnce(13).mockReturnValueOnce(die);
      const action = executeGrabFromSheets(
        f.encounter,
        session,
        input,
        f.actor,
        holder,
        dice,
      );
      expect(action).toMatchObject({
        outcome,
        result: { resistance: trait, check: { total } },
      });
      expect(dice).toHaveBeenCalledTimes(2);
    },
  );
});

it("allows optional Dexterity only with Grabbing Finesse and projects no vulnerability even with Strength", () => {
  const f = disarmFixture();
  const selectDex = { ...input, useDexterity: true } as const;
  const never = vi.fn(() => 20);
  expect(() =>
    executeGrabFromSheets(
      f.encounter,
      f.session,
      selectDex,
      f.actor,
      f.holder,
      never,
    ),
  ).toThrow(/Finesse/);
  expect(never).not.toHaveBeenCalled();
  expect(() => parseGrabInput({ ...input, useDexterity: false })).toThrow();
  expect(parseGrabInput(selectDex)).toEqual(selectDex);
  const actor = {
    ...f.actor,
    attributes: f.actor.attributes.map((attr) =>
      attr.id === "DES" ? { ...attr, value: 8 } : attr,
    ),
    advantages: [
      { id: "finesse", advantageId: "finesse_de_agarrar", ranks: 1 },
    ],
  };
  for (const [command, rank] of [
    [input, 4],
    [selectDex, 8],
  ] as const) {
    const roll = vi.fn().mockReturnValueOnce(13).mockReturnValueOnce(11);
    const result = executeGrabFromSheets(
      f.encounter,
      f.session,
      command,
      actor,
      f.holder,
      roll,
    );
    expect(result.encounter.participants.actor.grabHold).toMatchObject({
      rank,
      grabbingFinesse: true,
      improvedGrab: false,
    });
    expect([
      ...projectEncounterGrabConditions(result.encounter, "actor"),
    ]).toEqual(["hindered"]);
    expect(roll).toHaveBeenCalledTimes(2);
  }
});

it("repeats only an approved failed Grab resistance before the hold is stored", () => {
  const { encounter, session, actor, holder } = disarmFixture();
  const focus = { kind: "maneuver", maneuver: "grab" } as const;
  const purchased = { ...holder, advantages: [{ id: "retry", advantageId: "segunda_chance", ranks: 1,
    secondChanceFocuses: [focus] }] };
  const board = setEncounterSecondChanceApproval(encounter, "holder", purchased, focus, true);
  const dice = vi.fn().mockReturnValueOnce(13).mockReturnValueOnce(11).mockReturnValueOnce(12);
  const result = executeGrabFromSheets(board, session, input, actor, purchased, dice);
  expect(result.outcome).toBe("resisted");
  expect(result.encounter.participants.actor.grabHold).toBeUndefined();
  expect(dice).toHaveBeenCalledTimes(3);
  const noApproval = vi.fn().mockReturnValueOnce(13).mockReturnValueOnce(11).mockReturnValueOnce(12);
  expect(executeGrabFromSheets(encounter, session, input, actor, purchased, noApproval).outcome).toBe("holding");
  expect(noApproval).toHaveBeenCalledTimes(2);
});

describe("Extra Limbs during Grab", () => {
  const power: Power = { id: "arms", name: "Extra arms", rank: 8, descriptors: [], modifiers: [],
    effects: [{ id: "membros-extras", name: "Extra Limbs", baseCost: 1, description: "",
      category: "geral", action: "nenhuma", range: "pessoal", duration: "permanente" }],
  };

  it.each([[1, 12, 15], [5, 16, 19], [8, 16, 19]])(
    "rank %i alters Grab resistance only, without changing the stored rank or action budget",
    (limbRank, saveDie, dc) => {
      const { encounter, session, actor, holder } = disarmFixture();
      const chosen = { ...power, rank: limbRank };
      const armed = { ...actor, powers: [chosen] };
      const command = { ...input, extraLimbs: { powerId: chosen.id, allocation: "all" as const } };
      const baseline = executeGrabFromSheets(encounter, session, input, armed, holder,
        vi.fn().mockReturnValueOnce(13).mockReturnValueOnce(saveDie));
      expect(baseline.outcome).toBe("resisted");
      const roll = vi.fn().mockReturnValueOnce(13).mockReturnValueOnce(saveDie);
      const result = executeGrabFromSheets(encounter, session, command, armed, holder, roll);
      expect(result).toMatchObject({ outcome: "holding", result: { check: { request: { target: { value: dc } } } } });
      expect(result.encounter.participants.actor.grabHold).toMatchObject({ rank: 4, improvedGrab: false });
      expect(result.encounter.actionsByParticipant.actor).toMatchObject({ standard: 0, move: 1 });
      expect(roll).toHaveBeenCalledTimes(2);
      const cutoff = executeGrabFromSheets(encounter, session, command, armed, holder,
        vi.fn().mockReturnValueOnce(13).mockReturnValueOnce(saveDie + 1));
      expect(cutoff.outcome).toBe("resisted");
      const miss = vi.fn().mockReturnValueOnce(2);
      expect(executeGrabFromSheets(encounter, session, command, armed, holder, miss).outcome).toBe("missed");
      expect(miss).toHaveBeenCalledTimes(1);
    },
  );

  it.each([false,true])("projects the Improved Grab benefit and respects Distracting (%s)", (distracting) => {
    const { encounter, session, actor, holder } = disarmFixture();
    const selected = distracting ? { ...power, modifiers: [{ id: "d", modifierId: "distracao",
      modifier: { id: "distracao", name: "Distracting", description: "", type: "falha" as const, costPerRank: -1 },
    }] } : power;
    const result = executeGrabFromSheets(encounter, session,
      { ...input, extraLimbs: { powerId: selected.id, allocation: "spare" } },
      { ...actor, powers: [selected] }, holder, vi.fn().mockReturnValueOnce(13).mockReturnValueOnce(11));
    expect(result.encounter.participants.actor.grabHold?.improvedGrab).toBe(true);
    expect(projectEncounterGrabConditions(result.encounter, "actor").has("vulnerable")).toBe(distracting);
  });

  it("rejects missing, inactive/incompatible, or forged source and modifier data without rolling", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const attack = { ...input, extraLimbs: { powerId: power.id, allocation: "all" as const } };
    const dice = vi.fn(() => 20);
    expect(() => executeGrabFromSheets(encounter, session, attack, actor, holder, dice)).toThrow(/disponíveis/);
    const switching = { ...power, effectOptions: { "membros-extras": { duration: "sustentado" as const } } };
    expect(() => executeGrabFromSheets(encounter, session, attack, { ...actor, powers: [switching] }, holder, dice))
      .toThrow(/disponíveis/);
    expect(dice).not.toHaveBeenCalled();
    expect(() => parseGrabInput({ ...attack, extraLimbs: { ...attack.extraLimbs, rank: 999 } })).toThrow();
    expect(() => parseGrabInput({ ...attack, kind: "fast-grab" })).toThrow();
    expect(parseGrabInput(attack)).toEqual(attack);
  });
});
