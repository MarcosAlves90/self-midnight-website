import { describe, expect, it, vi } from "vitest";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import {
  advanceSessionDurations,
  applySessionEvent,
  collectSessionConditionModifiers,
  createSessionState,
} from "@/modules/session-state";
import { advanceEncounterTurn } from "../domain/advance-encounter-turn";
import {
  executeDemoralize,
  parseDemoralizeInput,
  type DemoralizeInput,
} from "./execute-demoralize";

function sheet(
  userId: string,
  adjustments: Partial<CharacterDocument> = {},
): CharacterDocument {
  return {
    id: `sheet-${userId}`,
    userId,
    version: 1,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    identity: {
      name: userId,
      heroName: userId,
    } as CharacterDocument["identity"],
    attributes: INITIAL_ATTRIBUTES.map((attribute) => ({
      ...attribute,
      value: 0,
    })),
    skills: [],
    powers: [],
    advantages: [],
    status: { powerLevel: 10, extraPoints: 0 },
    customDescriptors: [],
    ...adjustments,
  };
}

function skill(id: string, value: number) {
  return { ...INITIAL_SKILLS.find((entry) => entry.id === id)!, value };
}

function setup() {
  let encounter = createEncounterState("demoralize-test");
  let session = createSessionState();
  for (const id of ["actor", "target"]) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant: {
        id,
        userId: id,
        characterId: `sheet-${id}`,
        label: id,
        initiative: id === "actor" ? 12 : 6,
      },
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return {
    encounter: applyEncounterEvent(encounter, { type: "start-encounter" })
      .state,
    session,
  };
}

const standard: DemoralizeInput = {
  expectedVersion: 4,
  actorId: "actor",
  targetId: "target",
  method: "intimidation",
  interaction: "understands",
  leverage: 0,
};
function roller(a: number, b: number, c = 1) {
  return vi
    .fn()
    .mockReturnValueOnce(a)
    .mockReturnValueOnce(b)
    .mockReturnValueOnce(c);
}

describe("Demoralize (Handbook pp. 114, 122, 140, 249)", () => {
  it.each([
    [16, "impaired", 3],
    [17, "disabled", 4],
  ] as const)(
    "uses the exact four-degree threshold for roll %s",
    (d20, outcome, degree) => {
      const { encounter, session } = setup();
      const result = executeDemoralize(
        encounter,
        session,
        standard,
        sheet("actor"),
        sheet("target"),
        "gm",
        roller(d20, 2),
      );
      expect(result.occurrence).toMatchObject({
        outcome,
        degree,
        adjudicatorId: "gm",
      });
      expect(result.encounter.actionsByParticipant.actor).toMatchObject({
        standard: 0,
        move: 1,
      });
      expect(result.session.participants.target.conditions[0]).toMatchObject({
        conditionId: outcome,
        source: "demoralize",
        effectSource: result.occurrence.id,
        duration: { kind: "rounds", remaining: 2 },
      });
    },
  );

  it("can demoralize once while dazed with only the opening standard allowance", () => {
    const { encounter, session } = setup();
    const dazed = applySessionEvent(session, {
      type: "apply-condition",
      condition: { id: "opening-daze", participantId: "actor", conditionId: "dazed", label: "Tonto", components: ["dazed"] },
    }).state;
    const opening = {
      ...encounter,
      surpriseRound: { actingIds: ["actor"] },
      actionsByParticipant: { ...encounter.actionsByParticipant, actor: { standard: 1, move: 0, free: 1 } },
    };
    const result = executeDemoralize(opening, dazed, standard, sheet("actor"), sheet("target"), "gm", roller(16, 2));
    expect(result.occurrence.outcome).toBe("impaired");
    expect(result.encounter.actionsByParticipant.actor).toEqual({ standard: 0, move: 0, free: 1 });
    expect(() => executeDemoralize(result.encounter, dazed, standard, sheet("actor"), sheet("target"), "gm", roller(16, 2))).toThrow();
  });

  it("uses the better active resistance instead of fixed 10 + bonus", () => {
    const { encounter, session } = setup();
    const target = sheet("target", {
      skills: [skill("INTUICAO", 4)],
      defenses: {
        aparar: 0,
        esquiva: 0,
        fortitude: 0,
        resistencia: 0,
        vontade: 6,
      },
    });
    const result = executeDemoralize(
      encounter,
      session,
      standard,
      sheet("actor"),
      target,
      "gm",
      roller(15, 11),
    );
    expect(result.occurrence).toMatchObject({
      outcome: "failed",
      resistance: "will",
      checkTotal: 15,
      resistanceTotal: 17,
      degree: 0,
    });
    expect(result.session).toBe(session);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("uses Will's projected defense plus exactly one active condition penalty", () => {
    const { encounter, session } = setup();
    const impaired = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "will-impaired",
        participantId: "target",
        conditionId: "impaired",
        label: "Impaired",
        components: ["condition"],
      },
    }).state;
    const target = sheet("target", {
      defenses: {
        aparar: 0,
        esquiva: 0,
        fortitude: 0,
        resistencia: 0,
        vontade: 6,
      },
    });
    const result = executeDemoralize(
      encounter,
      impaired,
      standard,
      sheet("actor"),
      target,
      "gm",
      roller(15, 8),
    );
    expect(result.occurrence).toMatchObject({
      resistance: "will",
      resistanceTotal: 12,
      outcome: "impaired",
    });
  });

  it("uses Deception and includes it among resistances only with Provocar", () => {
    const { encounter, session } = setup();
    const target = sheet("target", {
      skills: [skill("ENGANACAO", 9), skill("INTUICAO", 4)],
    });
    const actor = sheet("actor", { skills: [skill("ENGANACAO", 4)] });
    const input = { ...standard, method: "taunt" as const };
    expect(() =>
      executeDemoralize(
        encounter,
        session,
        input,
        actor,
        target,
        "gm",
        roller(12, 10),
      ),
    ).toThrow(/Provocar/);
    actor.advantages = [{ id: "taunt", advantageId: "provocar", ranks: 1 }];
    expect(
      executeDemoralize(
        encounter,
        session,
        input,
        actor,
        target,
        "gm",
        roller(12, 10),
      ).occurrence,
    ).toMatchObject({
      resistance: "deception",
      checkTotal: 16,
      resistanceTotal: 19,
    });
    expect(
      executeDemoralize(
        encounter,
        session,
        standard,
        actor,
        target,
        "gm",
        roller(12, 10),
      ).occurrence.resistance,
    ).toBe("insight");
  });

  it("records separately adjudicated communication and applies the Intellect −5 penalty", () => {
    const { encounter, session } = setup();
    const target = sheet("target");
    target.attributes.find(({ id }) => id === "INT")!.value = -5;
    const result = executeDemoralize(
      encounter,
      session,
      { ...standard, interaction: "cannot-understand", leverage: 2 },
      sheet("actor"),
      target,
      "gm",
      roller(18, 2),
    );
    expect(result.occurrence).toMatchObject({
      interaction: "cannot-understand",
      checkTotal: 10,
      outcome: "impaired",
    });
  });

  it.each(["immune", "unaware"] as const)(
    "never rolls or changes target for %s",
    (interaction) => {
      const { encounter, session } = setup();
      const roll = vi.fn();
      const result = executeDemoralize(
        encounter,
        session,
        { ...standard, interaction },
        sheet("actor"),
        sheet("target"),
        "gm",
        roll,
      );
      expect(roll).not.toHaveBeenCalled();
      expect(result.occurrence.outcome).toBe("blocked");
      expect(result.session).toBe(session);
    },
  );

  it("keeps a separately sourced duplicate through expiry without stacking penalties", () => {
    const { encounter, session } = setup();
    const independent = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "other:condition",
        participantId: "target",
        conditionId: "impaired",
        label: "Other Impaired",
        components: ["condition"],
        source: "other",
      },
    }).state;
    const result = executeDemoralize(
      encounter,
      independent,
      standard,
      sheet("actor"),
      sheet("target"),
      "gm",
      roller(10, 7),
    );
    expect(result.occurrence.outcome).toBe("impaired");
    const reloaded = JSON.parse(
      JSON.stringify(result.session),
    ) as typeof result.session;
    expect(reloaded.participants.target.conditions).toHaveLength(2);
    expect(
      collectSessionConditionModifiers(
        reloaded.participants.target.conditions,
        "pericia",
      ),
    ).toEqual([{ label: "Other Impaired", value: -2 }]);
    let current = { encounter: result.encounter, session: reloaded };
    for (let turn = 0; turn < 4; turn += 1) {
      current = advanceEncounterTurn(current.encounter, current.session);
      const active = current.session.participants.target.conditions;
      expect(active.map(({ id }) => id)).toContain("other:condition");
      expect(active).toHaveLength(turn === 3 ? 1 : 2);
    }
    expect(current.encounter.round).toBe(result.encounter.round + 2);
  });

  it("keeps stronger Demoralize until it expires, then reveals the newer weaker result", () => {
    const { encounter, session } = setup();
    const older = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "old-demoralize",
        participantId: "target",
        conditionId: "disabled",
        label: "Disabled",
        components: ["condition"],
        source: "demoralize",
        duration: { kind: "rounds", remaining: 1 },
      },
    }).state;
    const newAttempt = executeDemoralize(
      encounter,
      older,
      standard,
      sheet("actor"),
      sheet("target"),
      "gm",
      roller(10, 12),
    );
    expect(newAttempt.occurrence.outcome).toBe("impaired");
    expect(
      collectSessionConditionModifiers(
        newAttempt.session.participants.target.conditions,
        "pericia",
      ),
    ).toEqual([{ label: "Disabled", value: -5 }]);
    const next = advanceSessionDurations(newAttempt.session);
    expect(next.participants.target.conditions.map(({ id }) => id)).toEqual([
      newAttempt.occurrence.conditionInstanceId,
    ]);
    expect(
      collectSessionConditionModifiers(
        next.participants.target.conditions,
        "pericia",
      ),
    ).toEqual([{ label: "Prejudicado", value: -2 }]);
  });

  it("uses the only standard action when Dazed and rejects after spending Move", () => {
    const { encounter, session } = setup();
    const dazed = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "daze",
        participantId: "actor",
        conditionId: "dazed",
        label: "Dazed",
        components: ["condition"],
      },
    }).state;
    const result = executeDemoralize(
      encounter,
      dazed,
      standard,
      sheet("actor"),
      sheet("target"),
      "gm",
      roller(10, 2),
    );
    expect(result.encounter.actionsByParticipant.actor).toMatchObject({
      standard: 0,
      move: 0,
    });
    const afterMove = applyEncounterEvent(encounter, {
      type: "spend-action",
      participantId: "actor",
      actionType: "move",
    }).state;
    const notRolled = vi.fn();
    expect(() =>
      executeDemoralize(
        afterMove,
        dazed,
        standard,
        sheet("actor"),
        sheet("target"),
        "gm",
        notRolled,
      ),
    ).toThrow();
    expect(notRolled).not.toHaveBeenCalled();
  });

  it("rejects off-turn, forged sheet, wrong target and a second Standard", () => {
    const { encounter, session } = setup();
    const roll = roller(10, 3);
    const actor = sheet("actor");
    const target = sheet("target");
    expect(() =>
      executeDemoralize(
        encounter,
        session,
        { ...standard, actorId: "target" },
        actor,
        target,
        "gm",
        roll,
      ),
    ).toThrow(/turno/);
    expect(() =>
      executeDemoralize(
        encounter,
        session,
        standard,
        actor,
        sheet("unknown"),
        "gm",
        roll,
      ),
    ).toThrow(/fichas/);
    const first = executeDemoralize(
      encounter,
      session,
      standard,
      actor,
      target,
      "gm",
      roll,
    );
    expect(() =>
      executeDemoralize(
        first.encounter,
        first.session,
        standard,
        actor,
        target,
        "gm",
        vi.fn(),
      ),
    ).toThrow();
  });

  it("parses only version, actor, target and explicit GM context", () => {
    expect(parseDemoralizeInput(standard)).toEqual(standard);
    for (const bad of [
      { ...standard, checkTotal: 99 },
      { ...standard, expectedVersion: 0 },
      { ...standard, interaction: "unverified" },
    ]) {
      expect(() => parseDemoralizeInput(bad)).toThrow();
    }
  });
});

it("does not expose the target's resistance die through the acting character's observer", () => {
  const { encounter, session } = setup();
  const observed = vi.fn();
  executeDemoralize(encounter, session, standard, sheet("actor"), sheet("target"), "gm", roller(16, 4), observed);
  expect(observed.mock.calls).toEqual([[16]]);
});
