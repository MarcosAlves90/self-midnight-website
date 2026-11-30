import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { applyEncounterEvent } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { managePrivateSensoryEffect } from "./manage-private-sensory-effect";
import { reconcilePrivateSensoryEffects } from "./sensory-scene-state";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

function fixture() {
  const { actor, encounter: state, session } = disarmFixture();
  actor.powers = [
    { id: "veil", name: "Camuflagem", rank: 2, descriptors: [], modifiers: [],
      effects: EFFECTS.filter(({ id }) => id === "camuflagem"),
      effectOptions: { camuflagem: { encounterSensoryScope: "normal-sight" } } },
    { id: "remote", name: "Sentido Remoto", rank: 1, descriptors: [], modifiers: [],
      effects: EFFECTS.filter(({ id }) => id === "sentido-remoto"),
      effectOptions: { "sentido-remoto": { encounterSensoryScope: "visual", ppCost: 2 } } },
    { id: "image", name: "Ilusão", rank: 4, descriptors: [], modifiers: [],
      effects: EFFECTS.filter(({ id }) => id === "ilusao"),
      effectOptions: { ilusao: { encounterSensoryScope: "visual", ppCost: 2 } } },
  ];
  const encounter: EncounterDocument & { session: typeof session } = {
    id: state.id, state, session, title: "Teste", version: 4, status: "active",
    adminId: "gm", participantUserIds: ["actor", "holder"], createdAt: new Date(0), updatedAt: new Date(0),
  };
  const roundTwo = (from: typeof state) => {
    let next = from;
    do next = applyEncounterEvent(next, { type: "advance-turn" }).state;
    while (next.round < 2 || next.activeParticipantId !== "actor");
    return next;
  };
  return { encounter, actor, roundTwo };
}
const base = { actorId: "actor", expectedVersion: 4 };

it("does not leak the remote origin to shared state or accept a point beyond the profile's range", () => {
  const { encounter, actor } = fixture();
  const command = { ...base, kind: "set-remote-origin", powerId: "remote", origin: { x: 60, y: 0 } } as const;
  const result = managePrivateSensoryEffect(encounter, command, actor, []);
  expect(result.effect).toMatchObject({ kind: "remote", origin: { x: 60, y: 0 } });
  expect(JSON.stringify(result.state)).not.toContain('"origin"');
  expect(() => managePrivateSensoryEffect(encounter, { ...command, origin: { x: 61, y: 0 } }, actor, []))
    .toThrow(/alcance/);
  expect(() => managePrivateSensoryEffect(encounter, { ...command, powerId: "phantom" }, actor, []))
    .toThrow(/disponível/);
});

it("expires Camouflage only after the participant finishes their next own turn without renewing", () => {
  const { encounter, actor, roundTwo } = fixture();
  const created = managePrivateSensoryEffect(encounter, { ...base, kind: "start-concealment", powerId: "veil" }, actor, []);
  const active = [created.effect!];
  const start = roundTwo(created.state);
  expect(start.completedTurnRoundByParticipant?.actor).toBe(1);
  expect(reconcilePrivateSensoryEffects({ ...encounter, state: start }, active)).toHaveLength(1);
  const delayed = applyEncounterEvent(start, { type: "delay-turn", participantId: "actor" }).state;
  expect(delayed.completedTurnRoundByParticipant?.actor).toBe(1);
  const ended = applyEncounterEvent(start, { type: "advance-turn" }).state;
  expect(ended.completedTurnRoundByParticipant?.actor).toBe(2);
  expect(reconcilePrivateSensoryEffects({ ...encounter, state: ended }, active)).toEqual([]);
});

it.each(["active", "static"] as const)("pays a first action and then the %s Illusion's next upkeep", (shape) => {
  const { encounter, actor, roundTwo } = fixture();
  const command = { ...base, kind: "set-illusion", powerId: "image", volumeRank: 4, perceivedRegion: true, shape } as const;
  const first = managePrivateSensoryEffect(encounter, command, actor, []);
  expect(first.state.actionsByParticipant.actor.standard).toBe(0);
  const second = managePrivateSensoryEffect({ ...encounter, state: roundTwo(first.state) }, command, actor, [first.effect!]);
  expect(second.state.actionsByParticipant.actor.standard).toBe(shape === "active" ? 0 : 1);
  expect(second.effect?.maintainedRound).toBe(2);
});
