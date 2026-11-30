import { expect, it } from "vitest";
import {
  applyEncounterEvent, createEncounterState, getEncounterReactionDispatchId, type EncounterState,
} from "@/modules/encounter-state";
import { selectNextReactionDispatchForExecution } from "@/modules/encounter-state/domain/reaction-dispatch-selection";
import { advanceEncounterTurn, settleEncounterAfterDelay } from "../domain/advance-encounter-turn";
import { executeMoveByAction } from "./execute-move-by-action";
import { executeReadyCommand } from "./execute-ready-command";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const reload = (encounter: EncounterState) => JSON.parse(JSON.stringify(encounter)) as EncounterState;

it("keeps Defend active across a split move and expires it on the next actual incoming turn", () => {
  const { encounter: withMapObject, session, actor } = disarmFixture();
  const roster = [withMapObject.participants.actor, withMapObject.participants.holder].reduce((draft, participant) =>
    applyEncounterEvent(draft, { type: "add-participant", participant }).state, createEncounterState(withMapObject.id));
  const encounter = applyEncounterEvent(roster, { type: "start-encounter" }).state;
  actor.advantages = [{ id: "adv", advantageId: "mover_por_acao", ranks: 1 }];
  const first = executeMoveByAction(encounter, session, { participantId: "actor", phase: "before", destination: { x: -15, y: 0 } }, actor);
  expect(() => executeMoveByAction(reload(first), session, {
    participantId: "actor", phase: "after", destination: { x: -30, y: 0 },
  }, actor)).toThrow(/padrão/);
  const defended = applyEncounterEvent(reload(first), { type: "begin-defend", participantId: "actor" }, session).state;
  expect(() => executeMoveByAction(defended, session, { participantId: "actor", phase: "after", destination: { x: -31, y: 0 } }, actor))
    .toThrow(/limite/);
  const complete = executeMoveByAction(reload(defended), session,
    { participantId: "actor", phase: "after", destination: { x: -30, y: 0 } }, actor);
  expect(complete.participants.actor.defending).toBe(true);
  expect(complete.actionsByParticipant.actor).toMatchObject({ standard: 0, move: 0 });
  expect(() => executeMoveByAction(reload(complete), session,
    { participantId: "actor", phase: "after", destination: { x: -32, y: 0 } }, actor)).toThrow();
  const other = advanceEncounterTurn(complete, session);
  expect(other.encounter.participants.actor.defending).toBe(true);
  const returned = applyEncounterEvent(other.encounter, { type: "delay-turn", participantId: "holder" }, other.session).state;
  expect(returned.activeParticipantId).toBe("actor");
  expect(returned.participants.actor.defending).toBeUndefined();
  expect(settleEncounterAfterDelay(returned, other.session)).toBeDefined();
});

it("does not fire a persisted Ready without the eligible current trigger, and keeps priority without a second turn", () => {
  const { encounter, session } = disarmFixture();
  const tied = { ...encounter, participants: { ...encounter.participants,
    holder: { ...encounter.participants.holder, initiative: encounter.participants.actor.initiative },
  } };
  const ready = executeReadyCommand(tied, session, {
    actorId: "actor", operation: "declare", expectedVersion: 4, actionKind: "move",
    action: "Dar um passo", trigger: "Noah avança", destination: { x: -5, y: 0 },
  });
  const next = advanceEncounterTurn(ready, session);
  const valid = { actorId: "actor", operation: "confirm-adjudicated", activeId: "holder", expectedVersion: 6 } as const;
  expect(() => executeReadyCommand(reload(next.encounter), next.session, { ...valid, activeId: "missing" })).toThrow();
  const occupied = { ...next.encounter, participants: { ...next.encounter.participants,
    holder: { ...next.encounter.participants.holder, position: { x: -5, y: 0 } },
  } };
  expect(() => executeReadyCommand(reload(occupied), next.session, valid)).toThrow(/ocupado/);
  const executed = executeReadyCommand(reload(next.encounter), next.session, valid);
  expect(executed.activeParticipantId).toBe("holder");
  expect(executed.initiativeOrder.slice(0, 2)).toEqual(["actor", "holder"]);
  expect(executed.participants.actor.position).toEqual({ x: -5, y: 0 });
  expect(() => executeReadyCommand(reload(executed), next.session, valid)).toThrow(/preparada/);
});

it("picks only an eligible reaction from the active window and never redelivers a completed one after reloading", () => {
  const { encounter } = disarmFixture();
  const trigger = { id: "actual-hit", kind: "attacked", participantId: "holder", sourceParticipantId: "actor" } as const;
  const observed = applyEncounterEvent(encounter, { type: "record-reaction-trigger", trigger }).state;
  const id = getEncounterReactionDispatchId(trigger.id, "holder", "shield", "deflect");
  const recorded = applyEncounterEvent(observed, { type: "record-reaction-dispatches", dispatches: [{
    id, triggerId: trigger.id, actorId: "holder", powerId: "shield", effectId: "deflect",
  }] }).state;
  const window = { triggerIds: [trigger.id] };
  expect(selectNextReactionDispatchForExecution(reload(recorded), { authorizedActorIds: ["actor"] }, window)).toBeUndefined();
  expect(selectNextReactionDispatchForExecution(reload(recorded), { authorizedActorIds: ["holder"] }, window)?.id).toBe(id);
  const claimed = applyEncounterEvent(reload(recorded), { type: "claim-reaction-dispatches",
    claims: [{ dispatchId: id, actorId: "holder", claimId: "worker-1" }],
  }).state;
  expect(selectNextReactionDispatchForExecution(claimed, { authorizedActorIds: ["holder"] }, window)).toBeUndefined();
  const completed = applyEncounterEvent(claimed, { type: "complete-reaction-dispatches", dispatchIds: [id] }).state;
  expect(selectNextReactionDispatchForExecution(reload(completed), { authorizedActorIds: ["holder"] }, window)).toBeUndefined();
});

it("reuses the live Environment movement penalty for Ready and split movement", () => {
  const { encounter, session, actor, holder } = disarmFixture();
  actor.advantages = [{ id: "adv", advantageId: "mover_por_acao", ranks: 1 }];
  const field = { ...encounter, activeSceneEnvironment: [{ participantId: "holder", ownerId: holder.userId,
    sheetId: holder.id, powerId: "wind", mode: "impeded-movement", tier: 1, rank: 1,
    startedVersion: 3, maintainedRound: 1 }] as const };
  expect(() => executeReadyCommand(field, session, { actorId: "actor", expectedVersion: 4,
    operation: "declare", actionKind: "move", action: "Avançar", trigger: "Sinal", destination: { x: -20, y: 0 },
  })).toThrow();
  expect(() => executeMoveByAction(field, session, { participantId: "actor", phase: "before", destination: { x: -20, y: 0 } }, actor)).toThrow();
  const first = executeMoveByAction(field, session, { participantId: "actor", phase: "before", destination: { x: -10, y: 0 } }, actor);
  const standard = applyEncounterEvent(first, { type: "begin-defend", participantId: "actor" }, session).state;
  const last = executeMoveByAction(standard, session, { participantId: "actor", phase: "after", destination: { x: -15, y: 0 } }, actor);
  expect(last.participants.actor.position).toEqual({ x: -15, y: 0 });
});
