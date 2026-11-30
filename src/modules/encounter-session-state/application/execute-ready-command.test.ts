import { describe, expect, it } from "vitest";
import { applySessionEvent } from "@/modules/session-state";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { executeReadyCommand, parseReadyInput } from "./execute-ready-command";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const declare = {
  operation: "declare",
  actorId: "actor",
  expectedVersion: 3,
  actionKind: "move",
  action: "Correr até a porta",
  trigger: "Ao soar o alarme",
  destination: { x: 20, y: 0 },
} as const;
const react = {
  operation: "confirm-adjudicated",
  actorId: "actor",
  activeId: "holder",
  expectedVersion: 4,
} as const;

describe("ready a real map movement", () => {
  it("spends standard on declaration and moves only when the trigger is confirmed", () => {
    const { encounter, session } = disarmFixture();
    expect(() => parseReadyInput({ ...declare, actionKind: "free" })).toThrow();
    expect(() =>
      parseReadyInput({ ...declare, destination: { x: 1.5, y: 0 } }),
    ).toThrow();
    const declared = executeReadyCommand(
      encounter,
      session,
      parseReadyInput(declare),
    );
    expect(declared.actionsByParticipant.actor).toMatchObject({
      standard: 0,
      move: 1,
    });
    expect(declared.participants.actor.position).toEqual({ x: 0, y: 0 });
    expect(declared.participants.actor.readiedAction?.destination).toEqual(
      declare.destination,
    );
    const turn = applyEncounterEvent(declared, { type: "advance-turn" }).state;
    const moved = executeReadyCommand(turn, session, react);
    expect(moved.participants.actor.position).toEqual(declare.destination);
    expect(moved.activeParticipantId).toBe("holder");
    expect(moved.actionsByParticipant.actor).toMatchObject({
      standard: 0,
      move: 1,
    });
    expect(() => executeReadyCommand(moved, session, react)).toThrow();
  });

  it("uses a real standard allowance for a dazed combatant in the opening round", () => {
    const { encounter, session } = disarmFixture();
    const dazed = applySessionEvent(session, {
      type: "apply-condition",
      condition: { id: "opening-daze", participantId: "actor", conditionId: "dazed", label: "Tonto", components: ["dazed"] },
    }).state;
    const opening = {
      ...encounter,
      surpriseRound: { actingIds: ["actor"] },
      actionsByParticipant: { ...encounter.actionsByParticipant, actor: { standard: 1, move: 0, free: 1 } },
    };
    const result = executeReadyCommand(opening, dazed, declare);
    expect(result.participants.actor.readiedAction).toBeDefined();
    expect(result.actionsByParticipant.actor).toEqual({ standard: 0, move: 0, free: 1 });
    expect(() => executeReadyCommand(result, dazed, declare)).toThrow();
  });

  it("checks the path again at reaction time before any initiative or movement changes", () => {
    const { encounter, session } = disarmFixture();
    const declared = executeReadyCommand(encounter, session, declare);
    const shifted = applyEncounterEvent(declared, {
      type: "set-position",
      participantId: "actor",
      position: { x: -40, y: 0 },
    }).state;
    const next = applyEncounterEvent(shifted, { type: "advance-turn" }).state;
    expect(() => executeReadyCommand(next, session, react)).toThrow(/30 pés/);
    expect(next.participants.actor.readiedAction).toBeDefined();
  });

  it("uses the current linked sheet's ground Speed when declaring and resolving a move", () => {
    const { encounter, session, actor } = disarmFixture();
    const speedster = {
      ...actor,
      powers: [{
        id: "speed",
        name: "Velocidade",
        rank: 1,
        descriptors: [],
        modifiers: [],
        effects: [{
          id: "velocidade",
          name: "Velocidade",
          baseCost: 1,
          description: "",
          category: "movimento",
          action: "livre",
          range: "pessoal",
          duration: "sustentado",
        }],
      }],
    } satisfies typeof actor;
    const destination = { x: 60, y: 0 };
    const declared = executeReadyCommand(
      encounter, session, { ...declare, destination }, speedster,
    );
    const turn = applyEncounterEvent(declared, { type: "advance-turn" }).state;
    expect(() => executeReadyCommand(turn, session, react, actor)).toThrow(/30/);
    expect(turn.participants.actor.readiedAction?.destination).toEqual(destination);
    expect(executeReadyCommand(turn, session, react, speedster)
      .participants.actor.position).toEqual(destination);
  });
});
