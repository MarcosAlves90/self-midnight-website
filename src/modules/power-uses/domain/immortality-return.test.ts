import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { expect, it } from "vitest";
import { applyDueImmortality, getImmortalityDue, isImmortalityDue, type ImmortalityOccurrence } from "./immortality-return";

it("uses the printed time ladder for a return 30 minutes after death at rank 11", () => {
  expect(getImmortalityDue(11, 100, 5)).toEqual({ kind: "scene-time", timeRank: 8, dueSceneSeconds: 1900 });
  expect(getImmortalityDue(1, 0, 5)).toEqual({ kind: "scene-time", timeRank: 18, dueSceneSeconds: 1209600 });
  expect(getImmortalityDue(19, 0, 5)).toEqual({ kind: "scene-time", timeRank: 0, dueSceneSeconds: 6 });
});

it("recognizes a new round only, with a single matching death occurrence and cleared limitation", () => {
  const record: ImmortalityOccurrence = { participantId: "hero", deathConditionId: "death-42", powerId: "power",
    due: getImmortalityDue(20, 0, 2), limitationPending: false };
  const facts = { currentDeathConditionId: "death-42", sceneSeconds: 250, round: 3, atRoundStart: true };
  expect(isImmortalityDue(record, facts)).toBe(true);
  expect(isImmortalityDue(record, { ...facts, round: 2 })).toBe(false);
  expect(isImmortalityDue(record, { ...facts, atRoundStart: false })).toBe(false);
  expect(isImmortalityDue(record, { ...facts, currentDeathConditionId: "another-death" })).toBe(false);
  expect(isImmortalityDue({ ...record, limitationPending: true }, facts)).toBe(false);
});

it("rejects invalid or overflowing timestamps rather than scheduling an immediate return", () => {
  expect(() => getImmortalityDue(0, 0, 1)).toThrow();
  expect(() => getImmortalityDue(11, Number.MAX_SAFE_INTEGER, 1)).toThrow();
  expect(() => getImmortalityDue(20, 0, Number.MAX_SAFE_INTEGER)).toThrow();
});

it("clears damage and all Hero Points exactly once without erasing unrelated conditions", () => {
  let session = applySessionEvent(createSessionState(), { type: "register-participant", participantId: "hero", kind: "character" }).state;
  for (const [id, conditionId, source] of [
    ["death", "morto", "gm-adjudication"],
    ["damage-staggered", "abatido", "damage-resistance"],
    ["other-staggered", "abatido", "power:another"],
  ]) {
    session = applySessionEvent(session, { type: "apply-condition", condition: { id, participantId: "hero", conditionId, source,
      label: conditionId, components: ["condition"] } }).state;
  }
  const occurrence: ImmortalityOccurrence = { participantId: "hero", deathConditionId: "death", powerId: "immortal",
    due: getImmortalityDue(20, 0, 2), limitationPending: false };
  const clock = { sceneSeconds: 0, round: 3, atRoundStart: true };
  expect(applyDueImmortality(session, { ...occurrence, limitationPending: true }, clock).session).toBe(session);
  expect(applyDueImmortality(session, { ...occurrence, deathConditionId: "stale" }, clock).session).toBe(session);
  const returned = applyDueImmortality(session, occurrence, clock);
  expect(returned.restored).toBe(true);
  expect(returned.session.participants.hero.heroPoints).toBe(0);
  expect(session.participants.hero.heroPoints).toBe(1);
  expect(returned.session.participants.hero.conditions.map(({ id }) => id)).toEqual(["other-staggered"]);
  expect(applyDueImmortality(returned.session, occurrence, clock).session).toBe(returned.session);
});
