import { describe, expect, it, vi } from "vitest";
import { applySessionEvent } from "@/modules/session-state";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { applyEncounterEvent } from "@/modules/encounter-state";
import {
  consumeEncounterFeint,
  isVulnerableToFeint,
} from "@/modules/encounter-state/domain/feint-maneuver";
import {
  consumeRedirectTrick,
  wasTrickedForRedirect,
} from "@/modules/encounter-state/domain/redirect-trick";
import { executeFeint, parseFeintInput } from "./execute-feint";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const action = { actorId: "actor", targetId: "holder", expectedVersion: 3 };
const roll = (a: number, b: number) =>
  vi.fn().mockReturnValueOnce(a).mockReturnValueOnce(b);
const insight = {
  ...INITIAL_SKILLS.find((s) => s.id === "INTUICAO")!,
  value: 5,
};

describe("Feint (Deluxe Hero's Handbook, pp. 119 and 249)", () => {
  it("uses the better opposing skill and adds only directional vulnerability", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const result = executeFeint(
      encounter,
      session,
      action,
      actor,
      { ...holder, skills: [insight] },
      roll(18, 6),
    );
    expect(result.summary).toMatchObject({
      outcome: "success",
      opposeWith: "INTUICAO",
      expiresAfterRound: 2,
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(encounter.participants.actor.feintManeuver).toBeUndefined();
    expect(isVulnerableToFeint(result.encounter, "actor", "holder")).toBe(true);
    expect(isVulnerableToFeint(result.encounter, "object", "holder")).toBe(
      false,
    );
    expect(isVulnerableToFeint(result.encounter, "actor", "object")).toBe(
      false,
    );
    expect(session.participants.holder.conditions).toEqual([]);
    expect(
      consumeEncounterFeint(result.encounter, "actor").participants.actor
        .feintManeuver,
    ).toBeUndefined();
  });

  it("binds Finta Ágil to trained Acrobatics or real available movement with the canonical opposing skills", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const trained = (id: string, value: number) => ({
      ...INITIAL_SKILLS.find((skill) => skill.id === id)!,
      value,
    });
    const sheet = {
      ...actor,
      skills: [trained("ACRO", 6)],
      advantages: [{ id: "agile", advantageId: "finta_agil", ranks: 1 }],
    };
    const defender = {
      ...holder,
      skills: [trained("ACRO", 4), trained("ENGANACAO", 20)],
    };
    const agile = executeFeint(
      encounter,
      session,
      { ...action, method: "agile-acrobatics" },
      sheet,
      defender,
      roll(10, 10),
    );
    expect(agile.summary).toMatchObject({
      method: "agile-acrobatics",
      opposeWith: "ACRO",
      checkTotal: 16,
      resistanceTotal: 14,
      outcome: "success",
    });
    const ground = executeFeint(
      encounter,
      session,
      { ...action, method: "agile-ground" },
      sheet,
      defender,
      roll(18, 10),
    );
    expect(ground.summary).toMatchObject({
      method: "agile-ground",
      checkTotal: 18,
      resistanceTotal: 14,
    });
    const dice = vi.fn();
    expect(() =>
      executeFeint(
        encounter,
        session,
        { ...action, method: "agile-flight" },
        sheet,
        defender,
        dice,
      ),
    ).toThrow(/movimento/);
    expect(() =>
      executeFeint(
        encounter,
        session,
        { ...action, method: "agile-ground" },
        actor,
        defender,
        dice,
      ),
    ).toThrow(/Finta Ágil/);
    expect(dice).not.toHaveBeenCalled();
  });

  it("Sobressaltar uses Intimidation and chooses the target's best Intuition, Intimidation or Will", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const skill = {
      ...INITIAL_SKILLS.find(({ id }) => id === "INTIMIDACAO")!,
      value: 6,
    };
    const sheet = {
      ...actor,
      skills: [skill],
      advantages: [{ id: "startle", advantageId: "sobressaltar", ranks: 1 }],
    };
    const defender = {
      ...holder,
      defenses: { ...holder.defenses!, vontade: 8 },
    };
    const result = executeFeint(
      encounter,
      session,
      { ...action, method: "startle" },
      sheet,
      defender,
      roll(14, 6),
    );
    expect(result.summary).toMatchObject({
      method: "startle",
      opposeWith: "VONTADE",
      checkTotal: 20,
      resistanceTotal: 14,
      outcome: "success",
    });
    expect(() =>
      parseFeintInput({ ...action, method: "startle", redirectTrick: true }),
    ).toThrow(/Redirecionar/);
    expect(() => parseFeintInput({ ...action, method: "forged" })).toThrow(
      /Método/,
    );
  });

  it("transfers only a successful Feint to the declared allies and consumes it against the exact target", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const allies = ["ally-one", "ally-two"];
    const withAllies = {
      ...encounter,
      participants: {
        ...encounter.participants,
        ...Object.fromEntries(
          allies.map((id) => [
            id,
            { id, label: id, characterId: id, initiative: 1 },
          ]),
        ),
      },
      initiativeOrder: [...encounter.initiativeOrder, ...allies],
      actionsByParticipant: {
        ...encounter.actionsByParticipant,
        ...Object.fromEntries(
          allies.map((id) => [id, { standard: 1, move: 1, free: 1 }]),
        ),
      },
    };
    const registered = allies.reduce(
      (s, participantId) =>
        applySessionEvent(s, {
          type: "register-participant",
          participantId,
          kind: "character",
        }).state,
      session,
    );
    const sheet = {
      ...actor,
      advantages: [{ id: "setup", advantageId: "preparar_aliado", ranks: 2 }],
    };
    const request = { ...action, setUpAllyIds: allies };
    const resolution = executeFeint(
      withAllies,
      registered,
      request,
      sheet,
      holder,
      roll(19, 3),
    );
    expect(resolution.summary).toMatchObject({
      outcome: "success",
      setUpAllyIds: allies,
    });
    expect(resolution.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(isVulnerableToFeint(resolution.encounter, "actor", "holder")).toBe(
      false,
    );
    expect(
      isVulnerableToFeint(resolution.encounter, allies[0], "holder", false),
    ).toBe(true);
    expect(
      isVulnerableToFeint(
        consumeEncounterFeint(resolution.encounter, allies[0], "object"),
        allies[0],
        "holder",
      ),
    ).toBe(true);
    const consumed = consumeEncounterFeint(
      resolution.encounter,
      allies[0],
      "holder",
    );
    expect(isVulnerableToFeint(consumed, allies[0], "holder")).toBe(false);
    expect(isVulnerableToFeint(consumed, allies[1], "holder")).toBe(true);
    expect(
      isVulnerableToFeint({ ...consumed, round: 3 }, allies[1], "holder"),
    ).toBe(false);
    expect(
      executeFeint(withAllies, registered, request, sheet, holder, roll(2, 19))
        .encounter.setUpFeints,
    ).toBeUndefined();
  });

  it("rejects over-rank, an unperceiving ally and duplicate recipients before any die", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const withAlly = {
      ...encounter,
      participants: {
        ...encounter.participants,
        ally: { id: "ally", label: "Ally", characterId: "ally", initiative: 1 },
      },
    };
    const registered = applySessionEvent(session, {
      type: "register-participant",
      participantId: "ally",
      kind: "character",
    }).state;
    const sleeping = applySessionEvent(registered, {
      type: "apply-condition",
      condition: {
        id: "asleep",
        participantId: "ally",
        conditionId: "asleep",
        label: "Dormindo",
        components: ["condition"],
      },
    }).state;
    const dice = vi.fn(() => 19);
    const request = { ...action, setUpAllyIds: ["ally"] };
    expect(() =>
      executeFeint(withAlly, registered, request, actor, holder, dice),
    ).toThrow(/graduação/);
    const sheet = {
      ...actor,
      advantages: [{ id: "setup", advantageId: "preparar_aliado", ranks: 1 }],
    };
    expect(() =>
      executeFeint(withAlly, sleeping, request, sheet, holder, dice),
    ).toThrow(/aptos/);
    expect(() =>
      parseFeintInput({ ...action, setUpAllyIds: ["ally", "ally"] }),
    ).toThrow(/distintos/);
    expect(dice).not.toHaveBeenCalled();
  });

  it("records successful Trick separately from Feint and binds it to the exact opponent", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const sheet = {
      ...actor,
      advantages: [{ id: "redirect", advantageId: "redirecionar", ranks: 1 }],
    };
    const request = { ...action, redirectTrick: true as const };
    const ready = executeFeint(
      encounter,
      session,
      request,
      sheet,
      holder,
      roll(19, 3),
    );
    expect(ready.summary).toMatchObject({
      redirectTrick: true,
      outcome: "success",
    });
    expect(ready.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(isVulnerableToFeint(ready.encounter, "actor", "holder")).toBe(false);
    expect(wasTrickedForRedirect(ready.encounter, "holder", "actor")).toBe(
      true,
    );
    expect(wasTrickedForRedirect(ready.encounter, "object", "actor")).toBe(
      false,
    );
    expect(
      wasTrickedForRedirect(
        consumeRedirectTrick(ready.encounter, "holder", "actor"),
        "holder",
        "actor",
      ),
    ).toBe(false);
    let round = applyEncounterEvent(ready.encounter, {
      type: "advance-turn",
    }).state;
    expect(wasTrickedForRedirect(round, "holder", "actor")).toBe(true);
    while (round.round === 1)
      round = applyEncounterEvent(round, { type: "advance-turn" }).state;
    expect(round.activeParticipantId).toBe("actor");
    expect(round.redirectTricks).toBeUndefined();
  });

  it("applies Trick backfire only against that opponent when failing by two degrees", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const sheet = {
      ...actor,
      advantages: [{ id: "redirect", advantageId: "redirecionar", ranks: 1 }],
    };
    const request = { ...action, redirectTrick: true as const };
    expect(() =>
      executeFeint(encounter, session, request, actor, holder, roll(18, 2)),
    ).toThrow(/vantagem/);
    const failed = executeFeint(
      encounter,
      session,
      request,
      sheet,
      holder,
      roll(2, 19),
    );
    expect(failed.summary).toMatchObject({
      redirectTrick: true,
      outcome: "failed",
      backfired: true,
    });
    expect(isVulnerableToFeint(failed.encounter, "holder", "actor")).toBe(true);
    expect(isVulnerableToFeint(failed.encounter, "object", "actor")).toBe(
      false,
    );
    expect(wasTrickedForRedirect(failed.encounter, "holder", "actor")).toBe(
      false,
    );
    expect(() =>
      parseFeintInput({ ...request, setUpAllyIds: ["someone"] }),
    ).toThrow(/combina/);
  });

  it("expires at the end of the actor's next turn and survives the preceding turns", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    let next = executeFeint(
      encounter,
      session,
      action,
      actor,
      holder,
      roll(18, 6),
    ).encounter;
    while (next.round === 1) {
      expect(isVulnerableToFeint(next, "actor", "holder")).toBe(true);
      next = applyEncounterEvent(next, { type: "advance-turn" }).state;
    }
    expect(isVulnerableToFeint(next, "actor", "holder")).toBe(true);
    next = applyEncounterEvent(next, { type: "advance-turn" }).state;
    expect(next.participants.actor.feintManeuver).toBeUndefined();
  });

  it.each([false, true])(
    "lets a dazed actor feint without a full action during surprise=%s",
    (surprise) => {
      const data = disarmFixture();
      const encounter = surprise
        ? {
            ...data.encounter,
            surpriseRound: { actingIds: ["actor"] },
            actionsByParticipant: {
              ...data.encounter.actionsByParticipant,
              actor: { standard: 1, move: 0, free: 1 },
            },
          }
        : data.encounter;
      const session = applySessionEvent(data.session, {
        type: "apply-condition",
        condition: {
          id: "dazed-before-turn",
          participantId: "actor",
          conditionId: "dazed",
          label: "Tonto",
          components: ["dazed"],
        },
      }).state;
      const next = executeFeint(
        encounter,
        session,
        action,
        data.actor,
        data.holder,
        roll(18, 6),
      );
      expect(next.encounter.actionsByParticipant.actor).toEqual({
        standard: 0,
        move: 0,
        free: 1,
      });
      expect(() =>
        executeFeint(
          next.encounter,
          session,
          action,
          data.actor,
          data.holder,
          roll(18, 6),
        ),
      ).toThrow();
      expect(() =>
        applyEncounterEvent(
          encounter,
          { type: "spend-action", participantId: "actor", actionType: "full" },
          session,
        ),
      ).toThrow();
    },
  );

  it("spends a standard action on a failed opposed check", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const result = executeFeint(
      encounter,
      session,
      action,
      actor,
      holder,
      roll(2, 20),
    );
    expect(result.summary.outcome).toBe("failed");
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.encounter.participants.actor.feintManeuver).toBeUndefined();
  });

  it("does not roll for a foreign sheet or submit a client-selected bonus", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const dice = vi.fn(() => 20);
    expect(() =>
      executeFeint(
        encounter,
        session,
        action,
        { ...actor, userId: "someone" },
        holder,
        dice,
      ),
    ).toThrow();
    expect(dice).not.toHaveBeenCalled();
    expect(parseFeintInput(action)).toEqual(action);
    expect(() => parseFeintInput({ ...action, bonus: 5 })).toThrow();
  });
});

it("offers only the feinting character's actual die to presentation", () => {
  const { encounter, session, actor, holder } = disarmFixture();
  const observed = vi.fn();
  executeFeint(encounter, session, action, actor, holder, roll(18, 6), observed);
  expect(observed.mock.calls).toEqual([[18]]);
});
