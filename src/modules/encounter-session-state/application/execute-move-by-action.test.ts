import { describe, expect, it } from "vitest";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { isMoveByDistanceAllowed } from "@/modules/encounter-state/domain/move-by";
import { applySessionEvent } from "@/modules/session-state";
import { executeMoveByAction } from "./execute-move-by-action";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const before = { participantId: "actor", phase: "before", destination: { x: 12, y: 0 } } as const;
const after = { participantId: "actor", phase: "after", destination: { x: 30, y: 0 } } as const;

function fixture() {
  const { actor, encounter, session } = disarmFixture();
  return {
    actor: {
      ...actor, advantages: [{ id: "move", advantageId: "mover_por_acao", ranks: 1 }],
    },
    encounter,
    session,
  };
}

describe("Move-by Action", () => {
  it("pre-pays exactly one move and resumes only after an actual standard action", () => {
    const { actor, encounter, session } = fixture();
    const started = executeMoveByAction(encounter, session, before, actor);
    expect(started.moveBySequence).toMatchObject({ standardUsed: false, maximumFeet: 30 });
    expect(started.actionsByParticipant.actor).toMatchObject({ move: 0, standard: 1 });
    expect(started.participants.actor.position).toEqual(before.destination);
    expect(() => executeMoveByAction(started, session, after, actor)).toThrow(/ação padrão/);
    const acted = applyEncounterEvent(started, {
      type: "begin-defend", participantId: "actor",
    }, session).state;
    expect(acted.moveBySequence?.standardUsed).toBe(true);
    const finished = executeMoveByAction(acted, session, after, actor);
    expect(finished.participants.actor.position).toEqual(after.destination);
    expect(finished.actionsByParticipant.actor).toMatchObject({ move: 0, standard: 0 });
    expect(finished.moveBySequence).toBeUndefined();
    expect(() => executeMoveByAction(finished, session, after, actor)).toThrow();
    expect(encounter.participants.actor.position).toEqual({ x: 0, y: 0 });
  });

  it("binds both segments to the total distance, not net displacement", () => {
    const { actor, encounter, session } = fixture();
    const started = executeMoveByAction(encounter, session, {
      ...before, destination: { x: 18, y: 0 },
    }, actor);
    const acted = applyEncounterEvent(started, {
      type: "spend-action", participantId: "actor", actionType: "standard",
    }, session).state;
    expect(() => executeMoveByAction(acted, session, {
      ...after, destination: { x: 0, y: 0 },
    }, actor)).toThrow(/juntos/);
    expect(() => executeMoveByAction(acted, session, {
      ...after, destination: { x: 30, y: 1 },
    }, actor)).toThrow(/juntos/);
    expect(executeMoveByAction(acted, session, after, actor).participants.actor.position).toEqual(after.destination);
    expect(isMoveByDistanceAllowed({ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 6, y: 8 }, 10)).toBe(true);
    expect(isMoveByDistanceAllowed({ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 6, y: 9 }, 10)).toBe(false);
  });

  it("does not treat converting a standard, another move, or the next turn as the paid pair", () => {
    const { actor, encounter, session } = fixture();
    const started = executeMoveByAction(encounter, session, before, actor);
    const converted = applyEncounterEvent(started, {
      type: "convert-action", participantId: "actor", from: "standard", to: "move",
    }, session).state;
    expect(converted.moveBySequence).toBeUndefined();
    expect(() => executeMoveByAction(converted, session, after, actor)).toThrow(/ação padrão/);
    const externallyMoved = applyEncounterEvent(started, {
      type: "set-position", participantId: "actor", position: { x: 13, y: 0 },
    }, session).state;
    expect(externallyMoved.moveBySequence).toBeUndefined();
    expect(applyEncounterEvent(started, { type: "advance-turn" }, session).state.moveBySequence).toBeUndefined();
  });

  it("revalidates the sheet, actor, movement condition and occupied destination", () => {
    const { actor, encounter, session } = fixture();
    expect(() => executeMoveByAction(encounter, session, before, { ...actor, advantages: [] })).toThrow(/vantagem/);
    expect(() => executeMoveByAction(encounter, session, { ...before, destination: { x: 3, y: 4 } }, actor)).toThrow(/ocupado/);
    const started = executeMoveByAction(encounter, session, before, actor);
    const acted = applyEncounterEvent(started, {
      type: "spend-action", participantId: "actor", actionType: "standard",
    }, session).state;
    const hindered = applySessionEvent(session, { type: "apply-condition", condition: {
      id: "slow", participantId: "actor", conditionId: "hindered", label: "Lento",
      components: ["hindered"],
    } }).state;
    expect(() => executeMoveByAction(acted, hindered, after, actor)).toThrow(/destino|ultrapassam/i);
  });
});
