import { describe, expect, it } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
  startEncounterStateWithInitiative,
} from "../../encounter-state";
import { getActiveDefenseCondition } from "../../character-defense/domain/project-character-defenses";
import {
  applySessionEvent,
  createSessionState,
  getSessionActionRestriction,
} from "../../session-state";
import { parseEncounterAwareness } from "../../encounter-state/domain/surprise-round";
import type { EncounterAwarenessChoice } from "../../encounter-state/domain/types";
import { advanceEncounterTurn } from "../domain/advance-encounter-turn";
import { applyOpeningSurprise } from "./apply-opening-surprise";

const choices: EncounterAwarenessChoice[] = [
  { participantId: "rouxinol", status: "surprised" },
  { participantId: "ceu", status: "ready", sense: "vision" },
  { participantId: "ponte", status: "warned", sense: "hearing" },
  { participantId: "orbita", status: "surprised" },
  { participantId: "farol", status: "ready" },
];

function fixture() {
  let encounter = createEncounterState("scene");
  let session = createSessionState();
  for (const [index, { participantId }] of choices.entries()) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant: {
        id: participantId,
        label: participantId,
        initiative: 20 - index,
        ...(participantId === "orbita"
          ? { canAvoidSurpriseVulnerability: true }
          : {}),
      },
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId,
      kind: "character",
    }).state;
  }
  return { encounter, session };
}

describe("opening surprise round", () => {
  it("keeps full initiative, skips ineligible turns and limits ready combatants to one action plus free actions", () => {
    const initial = fixture();
    const started = startEncounterStateWithInitiative(
      initial.encounter,
      () => 10,
      choices,
    );
    const encounter = started.state;
    expect(encounter.initiativeOrder).toEqual(
      choices.map((choice) => choice.participantId),
    );
    expect(encounter.activeParticipantId).toBe("ceu");
    expect(encounter.actionsByParticipant.ceu).toEqual({
      standard: 1,
      move: 0,
      free: 1,
    });
    expect(encounter.actionsByParticipant.ponte).toEqual({
      standard: 0,
      move: 0,
      free: 0,
    });
    expect(() =>
      applyEncounterEvent(encounter, {
        type: "spend-action",
        participantId: "ceu",
        actionType: "move",
      }),
    ).toThrow();
    expect(() =>
      applyEncounterEvent(encounter, {
        type: "spend-action",
        participantId: "ceu",
        actionType: "full",
      }),
    ).toThrow();
    expect(() =>
      applyEncounterEvent(encounter, {
        type: "spend-action",
        participantId: "ponte",
        actionType: "reaction",
      }),
    ).toThrow("não age");
    const converted = applyEncounterEvent(encounter, {
      type: "convert-action",
      participantId: "ceu",
      from: "standard",
      to: "move",
    }).state;
    const spent = applyEncounterEvent(converted, {
      type: "spend-action",
      participantId: "ceu",
      actionType: "move",
    }).state;
    expect(spent.actionsByParticipant.ceu).toEqual({
      standard: 0,
      move: 0,
      free: 1,
    });
    expect(() =>
      applyEncounterEvent(spent, {
        type: "spend-action",
        participantId: "ceu",
        actionType: "standard",
      }),
    ).toThrow();
    expect(() =>
      applyEncounterEvent(spent, {
        type: "spend-action",
        participantId: "ceu",
        actionType: "free",
      }),
    ).not.toThrow();
  });

  it("applies the correct defenses, expires only the opening conditions and resumes initiative after reopening", () => {
    const initial = fixture();
    const started = startEncounterStateWithInitiative(
      initial.encounter,
      () => 10,
      choices,
    ).state;
    let session = applyOpeningSurprise(started, initial.session, choices)!;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "independent",
        participantId: "orbita",
        conditionId: "vulnerable",
        label: "Vulnerável por outra fonte",
        components: ["vulnerable"],
      },
    }).state;
    expect(getSessionActionRestriction(session, "rouxinol")).toBe("stunned");
    expect(getActiveDefenseCondition(session, "rouxinol")).toBe("vulneravel");
    expect(getSessionActionRestriction(session, "orbita")).toBe("stunned");
    expect(
      session.participants.orbita.conditions.map(
        ({ conditionId }) => conditionId,
      ),
    ).toEqual(["stunned", "vulnerable"]);
    expect(getSessionActionRestriction(session, "ponte")).toBe("none");
    expect(getActiveDefenseCondition(session, "ponte")).toBe("normal");
    expect(JSON.stringify(started)).not.toContain("hearing");
    const saved = JSON.parse(
      JSON.stringify({ encounter: started, session }),
    ) as { encounter: typeof started; session: typeof session };
    const next = advanceEncounterTurn(saved.encounter, saved.session);
    expect(next.encounter.activeParticipantId).toBe("farol");
    expect(next.encounter.actionsByParticipant.farol.move).toBe(0);
    expect(getActiveDefenseCondition(next.session, "rouxinol")).toBe(
      "vulneravel",
    );
    const normal = advanceEncounterTurn(next.encounter, next.session);
    expect(normal.encounter.surpriseRound).toBeUndefined();
    expect(normal.encounter.activeParticipantId).toBe("rouxinol");
    expect(normal.encounter.actionsByParticipant.rouxinol).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
    expect(getSessionActionRestriction(normal.session, "rouxinol")).toBe(
      "none",
    );
    expect(getActiveDefenseCondition(normal.session, "rouxinol")).toBe(
      "normal",
    );
    expect(
      normal.session.participants.orbita.conditions.map(({ id }) => id),
    ).toEqual(["independent"]);
    expect(
      startEncounterStateWithInitiative(normal.encounter, () => 10, choices)
        .changed,
    ).toBe(false);
  });

  it.each(["ready", "surprised"] as const)(
    "does not add a round when every combatant is %s",
    (status) => {
      const { encounter } = fixture();
      const selection = choices.map(({ participantId }) => ({
        participantId,
        status,
      }));
      const first = startEncounterStateWithInitiative(
        encounter,
        () => 10,
        selection,
      ).state;
      expect(first.surpriseRound).toBeUndefined();
      expect(first.activeParticipantId).toBe("rouxinol");
      expect(first.actionsByParticipant.rouxinol.move).toBe(1);
    },
  );

  it("rejects stale/incomplete rosters, repeated participants and hidden fields", () => {
    const { encounter } = fixture();
    expect(() =>
      startEncounterStateWithInitiative(encounter, () => 10, choices.slice(1)),
    ).toThrow("todos os combatentes");
    expect(() => parseEncounterAwareness([choices[0], choices[0]])).toThrow();
    expect(() =>
      parseEncounterAwareness([{ participantId: "x", status: "warned" }]),
    ).toThrow();
    expect(() =>
      parseEncounterAwareness([{ ...choices[0], source: "private NPC" }]),
    ).toThrow();
  });
});
