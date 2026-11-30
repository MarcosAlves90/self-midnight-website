import { expect, it, vi } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { applyEncounterEvent } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { executeSensoryChallenge } from "./execute-sensory-challenge";
import { managePrivateSensoryEffect } from "./manage-private-sensory-effect";
import { getSensoryReceiptView } from "./sensory-private-receipt";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const basics = { actorId: "actor", targetId: "holder", expectedVersion: 4 };
const read = { ...basics, kind: "read-mind", observedSenseId: "normal-sight", path: "clear", powerId: "mind" } as const;

function scene() {
  const { encounter: state, session, actor, holder } = disarmFixture();
  actor.powers = [
    { id: "mind", name: "Leitura", rank: 8, modifiers: [], descriptors: [],
      effects: EFFECTS.filter(({ id }) => id === "leitura-mental") },
    { id: "image", name: "Ilusão", rank: 4, modifiers: [], descriptors: [],
      effects: EFFECTS.filter(({ id }) => id === "ilusao"),
      effectOptions: { ilusao: { encounterSensoryScope: "visual", ppCost: 2 } } },
  ];
  const current: EncounterDocument & { session: typeof session } = {
    id: state.id, state, session, version: 4, status: "active", title: "Treino privado", adminId: "gm",
    participantUserIds: ["actor", "holder"], createdAt: new Date(0), updatedAt: new Date(0),
  };
  const wrap = (from: typeof state) => {
    let next = from;
    do next = applyEncounterEvent(next, { type: "advance-turn" }).state;
    while (next.round < 2 || next.activeParticipantId !== "actor");
    return next;
  };
  return { current, actor, holder, wrap };
}

const roller = (...values: number[]) => vi.fn(() => {
  const roll = values.shift();
  if (roll === undefined) throw new Error("Rolagem inesperada");
  return roll;
});

it("uses a precise purchased observation and a standard action, then settles exactly once after the target's turn", () => {
  const { current, actor, holder, wrap } = scene();
  const d20 = roller(6, 3);
  expect(() => executeSensoryChallenge(current, { ...read, observedSenseId: "normal-hearing" },
    actor, holder, [], undefined, undefined, d20)).toThrow(/preciso/);
  expect(d20).not.toHaveBeenCalled();
  const done = executeSensoryChallenge(current, read, actor, holder, [], undefined, undefined, d20);
  expect(done.state.actionsByParticipant.actor.standard).toBe(0);
  expect(done.challenge).toMatchObject({ kind: "mind", contact: "memory" });
  expect(getSensoryReceiptView(current, "holder", done.receipt)).toBeUndefined();
  const confirmation = { ...basics, kind: "settle-mind-reading", powerId: "mind" } as const;
  expect(() => executeSensoryChallenge(current, confirmation, actor, holder, [], done.challenge, undefined, roller()))
    .toThrow(/nova resistência/);
  const later = { ...current, state: wrap(done.state) };
  const saved = executeSensoryChallenge(later, confirmation, actor, holder, [], done.challenge, undefined, roller(20));
  expect(saved.challenge).toMatchObject({ contact: "resisted", lastTargetTurn: 1 });
  expect(() => executeSensoryChallenge(later, confirmation, actor, holder, [], saved.challenge, undefined, roller()))
    .toThrow(/nova resistência/);
});

it("requires and spends a single real Extra Effort after a severe resisted attempt", () => {
  const { current, actor, holder, wrap } = scene();
  const failed = executeSensoryChallenge(current, read, actor, holder, [], undefined, undefined, roller(1, 20));
  expect(failed.challenge).toMatchObject({ contact: "resisted", retry: true });
  const next = { ...current, state: wrap(failed.state) };
  expect(() => executeSensoryChallenge(next, read, actor, holder, [], failed.challenge, undefined, roller())).toThrow(/Esforço Extra/);
  const retried = executeSensoryChallenge(next, { ...read, useExtraEffort: true }, actor, holder, [], failed.challenge, undefined, roller(8, 3));
  expect(retried.session.participants.actor.extraEffort).toMatchObject({ usedTurnKey: "2:actor", pendingFatigue: 1 });
  expect(retried.challenge).toMatchObject({ kind: "mind", retry: false });
});

it("does not reroll an illusion merely because it was maintained, and does not reveal its caster", () => {
  const { current, actor, holder } = scene();
  const active = managePrivateSensoryEffect(current, {
    kind: "set-illusion", actorId: "actor", powerId: "image", expectedVersion: 4,
    volumeRank: 4, shape: "static", perceivedRegion: true,
  }, actor, []).effect!;
  const observe = { ...basics, kind: "observe-illusion", powerId: "image", interacting: true, proof: false } as const;
  const miss = executeSensoryChallenge(current, observe, actor, holder, [active], undefined, undefined, roller(3));
  expect(miss.challenge).toMatchObject({ recognition: "believed" });
  expect(getSensoryReceiptView(current, "holder", miss.receipt)).toBeUndefined();
  const noReroll = roller();
  const repeat = executeSensoryChallenge(current, observe, actor, holder, [active], miss.challenge, undefined, noReroll);
  expect(repeat.challenge).toMatchObject({ recognition: "believed" });
  expect(noReroll).not.toHaveBeenCalled();
  const proven = executeSensoryChallenge(current, { ...observe, proof: true }, actor, holder, [active], miss.challenge, undefined, noReroll);
  expect(getSensoryReceiptView(current, "holder", proven.receipt))
    .toMatchObject({ actorId: "holder", outcome: { recognition: "recognized" } });
});

it("recognizes a visual illusion without rolling only when the opposing sense actually bought Counters Illusion", () => {
  const { current, actor, holder } = scene();
  holder.powers = [{ id: "see-through", name: "Sentidos", rank: 2, modifiers: [], descriptors: [],
    effects: EFFECTS.filter(({ id }) => id === "sentidos"),
    effectOptions: { sentidos: { selections: { "contra-ataca-ilusao": 2 }, encounterSensoryScope: "counter-illusion-visual" } },
  }];
  const active = managePrivateSensoryEffect(current, {
    kind: "set-illusion", actorId: "actor", powerId: "image", expectedVersion: 4,
    volumeRank: 4, shape: "static", perceivedRegion: true,
  }, actor, []).effect!;
  const d20 = roller();
  const seen = executeSensoryChallenge(current, { ...basics, kind: "observe-illusion", powerId: "image",
    interacting: false, proof: false }, actor, holder, [active], undefined, undefined, d20);
  expect(seen.challenge).toMatchObject({ recognition: "recognized" });
  expect(d20).not.toHaveBeenCalled();
});
