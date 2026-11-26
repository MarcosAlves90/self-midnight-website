import { expect, it } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { advanceEncounterTurn } from "@/modules/encounter-session-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { parseEncounterEvent } from "@/app/api/encounters/encounter-api";
import {
  canUseEncounterExtraAction,
  resolveEncounterExtraAction,
} from "./resolve-encounter-extra-action";

function fixture() {
  let state = createEncounterState("scene");
  let session = createSessionState();
  for (const [id, initiative] of [
    ["alice", 22],
    ["bob", 12],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label: id, initiative },
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  return { state, session };
}

it("uses authoritative state, grants one standard action, and applies fatigue on the next own turn", () => {
  const { state, session } = fixture();
  const resolved = resolveEncounterExtraAction(
    state,
    session,
    "alice",
    state.round,
  );
  expect(resolved.encounter.actionsByParticipant.alice.standard).toBe(
    state.actionsByParticipant.alice.standard + 1,
  );
  expect(resolved.session.participants.alice.extraEffort.pendingFatigue).toBe(
    1,
  );
  expect(resolved.session.participants.alice.conditions).toHaveLength(0);
  expect(() =>
    resolveEncounterExtraAction(
      resolved.encounter,
      resolved.session,
      "alice",
      state.round,
    ),
  ).toThrow(/indisponível/);
  const bob = advanceEncounterTurn(resolved.encounter, resolved.session);
  expect(bob.session.participants.alice.extraEffort.pendingFatigue).toBe(1);
  const alice = advanceEncounterTurn(bob.encounter, bob.session);
  expect(alice.session.participants.alice.extraEffort.pendingFatigue).toBe(0);
  expect(alice.session.participants.alice.conditions).toContainEqual(
    expect.objectContaining({ conditionId: "fatigado" }),
  );
  expect(() =>
    resolveEncounterExtraAction(
      alice.encounter,
      alice.session,
      "alice",
      state.round,
    ),
  ).toThrow(/indisponível/);
});

it("does not allow off-turn, missing-session, or condition-blocked use", () => {
  const { state, session } = fixture();
  expect(canUseEncounterExtraAction(state, session, "bob")).toBe(false);
  expect(canUseEncounterExtraAction(state, undefined, "alice")).toBe(false);
  const dazed = {
    ...session,
    participants: {
      ...session.participants,
      alice: {
        ...session.participants.alice,
        conditions: [{ id: "dazed", participantId: "alice", conditionId: "dazed", label: "Dazed", components: [] }],
      },
    },
  };
  expect(
    canUseEncounterExtraAction(state, dazed as typeof session, "alice"),
  ).toBe(false);
});

it("does not accept a client-selected action count or turn key", () => {
  const event = {
    type: "use-extra-effort-action",
    participantId: "alice",
    round: 1,
  };
  expect(parseEncounterEvent({ event })).toEqual(event);
  expect(() =>
    parseEncounterEvent({ event: { ...event, turnKey: "other" } }),
  ).toThrow();
  expect(() =>
    parseEncounterEvent({ event: { ...event, round: 0 } }),
  ).toThrow();
});
