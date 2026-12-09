import { expect, it, vi } from "vitest";
import {
  decideAdventureLuck, openAdventureLuckRoll, startAdventureLuckSession, transitionAdventureLuck,
} from "./adventure-session";

const start = () => startAdventureLuckSession({ id: "adventure", gmId: "gm", encounterId: "map-a", seriesPowerLevel: 10 });
const open = (state: ReturnType<typeof start>, characterId = "hero", encounterId = state.activeEncounterId) =>
  openAdventureLuckRoll(state, { id: "roll", participantId: "token", label: "Skill", ownerId: "player",
    characterId, encounterId, revision: state.revision, modifier: 5, difficulty: 15, initialD20: 7 });
const context = (state: ReturnType<typeof start>, encounterId = state.activeEncounterId) => ({
  revision: state.revision, encounterId, userId: "player", activeParticipantId: "token",
  decision: "luck" as const, currentRank: 2,
});
const move = (state: ReturnType<typeof start>, map: string, advanceRound?: true) =>
  transitionAdventureLuck(state, { gmId: "gm", revision: state.revision, verifiedEncounterId: map, advanceRound });

it("serializes spending per adventure round across maps while preserving the superior die", () => {
  const state = start();
  const roller = vi.fn(() => 3);
  const first = decideAdventureLuck(state, open(state), context(state), roller);
  expect(first.roll.finalD20).toBe(13);
  expect(roller).toHaveBeenCalledTimes(1);
  const sameRound = move(first.session, "map-b");
  expect(() => decideAdventureLuck(sameRound, open(sameRound), context(sameRound), roller)).toThrow();
  const nextRound = move(sameRound, "map-b", true);
  const second = decideAdventureLuck(nextRound, open(nextRound), context(nextRound), roller);
  expect(roller).toHaveBeenCalledTimes(2);
  expect(Object.values(second.session.pools)[0]?.spentRounds).toHaveLength(2);
});

it("rejects stale revisions and foreign adventures, but idempotently replays the exact original receipt", () => {
  const state = start();
  const roller = vi.fn(() => 16);
  const pending = open(state);
  const first = decideAdventureLuck(state, pending, context(state), roller);
  expect(() => decideAdventureLuck(first.session, pending, context(state), roller)).toThrow(/adventure changed/i);
  const switched: ReturnType<typeof start> = JSON.parse(JSON.stringify(move(first.session, "map-b")));
  const receipt = JSON.parse(JSON.stringify(first.roll)) as typeof first.roll;
  expect(decideAdventureLuck(switched, receipt, context(state), roller).session).toBe(switched);
  expect(() => decideAdventureLuck(switched, receipt, context(switched), roller)).toThrow(/map/i);
  expect(() => decideAdventureLuck({ ...state, id: "new" }, receipt, context(state), roller)).toThrow();
  expect(() => decideAdventureLuck(state, pending, { ...context(state), userId: "other" }, roller)).toThrow();
  expect(roller).toHaveBeenCalledTimes(1);
});

it("does not open rolls on stale or inactive maps", () => {
  const state = start();
  expect(() => open(state, "hero", "map-b")).toThrow();
  expect(() => transitionAdventureLuck(state, { gmId: "player", revision: 1, verifiedEncounterId: "map-b" })).toThrow();
  expect(() => startAdventureLuckSession({ id: ".", gmId: "gm", encounterId: "a", seriesPowerLevel: 10 })).toThrow();
});
