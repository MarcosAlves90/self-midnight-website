import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { expect, it } from "vitest";

import { startAdventureLuckSession } from "./adventure-session";
import { transferAdventureMap, type AdventureMapSnapshot } from "./adventure-map-transfer";

const start = () => startAdventureLuckSession({ id: "story", gmId: "gm", encounterId: "a", seriesPowerLevel: 10 });
function map(id: string, owner: string, balance: number): AdventureMapSnapshot {
  const { encounter, session } = disarmFixture();
  return {
    encounter: { ...encounter, id, participants: { ...encounter.participants,
      actor: { ...encounter.participants.actor, userId: owner } } },
    session: { ...session, participants: { ...session.participants,
      actor: { ...session.participants.actor, heroPoints: balance } } },
    gmId: "gm", version: 2, status: "active",
  };
}
const request = () => ({
  adventure: start(), previous: map("a", "actor", 0), target: map("b", "actor", 99),
  revision: 1, gmId: "gm", bank: {}, hasOpenRoll: false, expectedPreviousVersion: 2, expectedTargetVersion: 2,
});

it("keeps a zero balance across map switches, token changes and storage reload", () => {
  const first = request();
  const result = transferAdventureMap(first);
  expect(result.targetSession.participants.actor.heroPoints).toBe(0);
  expect(result.adventure.round).toBe(first.adventure.round);
  expect(first.previous.session.participants.actor.heroPoints).toBe(0);
  expect(first.target.session.participants.actor.heroPoints).toBe(99);
  const outgoing = { ...first.target, session: result.targetSession };
  const next = transferAdventureMap({ ...first, previous: outgoing, target: { ...first.previous, status: "active" },
    revision: result.adventure.revision, adventure: JSON.parse(JSON.stringify(result.adventure)),
    bank: JSON.parse(JSON.stringify(result.bank)) });
  expect(next.targetSession.participants.actor.heroPoints).toBe(0);
});

it("separates identical sheet IDs from different owners", () => {
  const first = request();
  const result = transferAdventureMap({ ...first, target: map("b", "other-owner", 99) });
  expect(result.targetSession.participants.actor.heroPoints).toBe(1);
  expect(result.bank).toMatchObject({ '["actor","char-actor"]': 0, '["other-owner","char-actor"]': 1 });
});

it("rejects active-roll, stale-version, foreign-map and ambiguous-sheet writes", () => {
  const first = request();
  expect(() => transferAdventureMap({ ...first, hasOpenRoll: true })).toThrow(/open check/);
  expect(() => transferAdventureMap({ ...first, revision: 0 })).toThrow(/adventure changed/);
  expect(() => transferAdventureMap({ ...first, expectedTargetVersion: 1 })).toThrow(/map changed/);
  expect(() => transferAdventureMap({ ...first, target: { ...first.target, gmId: "other" } })).toThrow(/adventure GM/);
  const duplicated = { ...first.target, encounter: { ...first.target.encounter,
    participants: { ...first.target.encounter.participants,
      holder: { ...first.target.encounter.participants.actor, id: "holder" } } } };
  expect(() => transferAdventureMap({ ...first, target: duplicated })).toThrow(/twice/);
});
