import { describe, expect, it } from "vitest";

import {
  ABSENT_ABILITY_IDS,
  applySessionEvent,
  createSessionEventJournal,
  createSessionState,
  getSessionAbsentAbilityIds,
  hasSessionAbsentAbility,
  parseSessionEventJournal,
  replaySessionEventJournal,
  serializeSessionEventJournal,
  type AbilityId,
  type SessionEventRecord,
} from "../index";

const allAbilityIds: readonly AbilityId[] = [
  "FOR",
  "VIG",
  "AGI",
  "DES",
  "LUT",
  "INT",
  "PRO",
  "PRE",
];

function register(
  absentAbilities?: readonly AbilityId[],
): ReturnType<typeof createSessionState> {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "object-1",
    kind: "object",
    ...(absentAbilities === undefined ? {} : { absentAbilities }),
  }).state;
}

describe("absent ability session contract", () => {
  it("exposes the eight canonical abilities in stable order", () => {
    expect(ABSENT_ABILITY_IDS).toEqual(allAbilityIds);
  });

  it("normalizes explicit metadata, scopes queries, and preserves the input", () => {
    const input: AbilityId[] = ["PRE", "FOR"];
    const state = register(input);

    expect(input).toEqual(["PRE", "FOR"]);
    expect(state.participants["object-1"].absentAbilities).toEqual([
      "FOR",
      "PRE",
    ]);
    expect(getSessionAbsentAbilityIds(state, "object-1")).toEqual([
      "FOR",
      "PRE",
    ]);
    expect(hasSessionAbsentAbility(state, "object-1", "FOR")).toBe(true);
    expect(hasSessionAbsentAbility(state, "object-1", "VIG")).toBe(false);
    expect(getSessionAbsentAbilityIds(state, "missing")).toEqual([]);
  });

  it("rejects unknown and duplicate ability ids before mutating state", () => {
    const state = createSessionState();

    expect(() =>
      applySessionEvent(state, {
        type: "register-participant",
        participantId: "object-1",
        kind: "object",
        absentAbilities: ["FOR", "FOR"],
      }),
    ).toThrow("absent abilities must not contain duplicates");
    expect(() =>
      applySessionEvent(state, {
        type: "register-participant",
        participantId: "object-1",
        kind: "object",
        absentAbilities: ["UNKNOWN" as AbilityId],
      }),
    ).toThrow("absent abilities contain an unknown ability");
    expect(state).toEqual({ participants: {} });
  });

  it("supports idempotent registration, legacy backfill, and immutable metadata", () => {
    const registered = register(["FOR"]);
    const repeated = applySessionEvent(registered, {
      type: "register-participant",
      participantId: "object-1",
      kind: "object",
      absentAbilities: ["FOR"],
    });
    expect(repeated).toEqual({ state: registered, changed: false });

    const legacy = register();
    const backfilled = applySessionEvent(legacy, {
      type: "register-participant",
      participantId: "object-1",
      kind: "object",
      absentAbilities: ["VIG"],
    });
    expect(backfilled.changed).toBe(true);
    expect(getSessionAbsentAbilityIds(backfilled.state, "object-1")).toEqual([
      "VIG",
    ]);

    const omitted = applySessionEvent(backfilled.state, {
      type: "register-participant",
      participantId: "object-1",
      kind: "object",
    });
    expect(omitted).toEqual({ state: backfilled.state, changed: false });

    expect(() =>
      applySessionEvent(backfilled.state, {
        type: "register-participant",
        participantId: "object-1",
        kind: "object",
        absentAbilities: ["PRE"],
      }),
    ).toThrow("absent abilities cannot change");
  });

  it("clones query results and preserves an explicitly empty list", () => {
    const state = register([]);
    const selected = getSessionAbsentAbilityIds(state, "object-1");

    expect(selected).toEqual([]);
    expect(selected).not.toBe(state.participants["object-1"].absentAbilities);
    (selected as AbilityId[]).push("FOR");
    expect(state.participants["object-1"].absentAbilities).toEqual([]);
  });

  it("round-trips absent abilities through the existing journal envelope", () => {
    const record: SessionEventRecord = {
      eventId: "absent-ability-event-1",
      revision: 1,
      recordedAt: 1_000,
      source: "test",
      event: {
        type: "register-participant",
        participantId: "ghost-1",
        kind: "character",
        absentAbilities: ["VIG", "PRE"],
      },
    };
    const parsed = parseSessionEventJournal(
      serializeSessionEventJournal(createSessionEventJournal([record])),
    );
    const replayed = replaySessionEventJournal(parsed);

    expect(getSessionAbsentAbilityIds(replayed, "ghost-1")).toEqual([
      "VIG",
      "PRE",
    ]);
  });
});
