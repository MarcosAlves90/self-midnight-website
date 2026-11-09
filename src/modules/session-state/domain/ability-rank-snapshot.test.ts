import { describe, expect, it } from "vitest";

import {
  applySessionEvent,
  advanceSessionTurnDurations,
  createSessionState,
  getSessionDebilitatedAbilityIds,
  getSessionAbilityRankProjection,
} from "../index";
import {
  cloneBaseAbilityRankSnapshot,
  createBaseAbilityRankSnapshot,
} from "./ability-rank-snapshot";

const abilityEntries = [
  { id: "FOR", value: 2 },
  { id: "VIG", value: 0 },
  { id: "AGI", value: 3 },
  { id: "DES", value: 1 },
  { id: "LUT", value: 4 },
  { id: "INT", value: 2 },
  { id: "PRO", value: 5 },
  { id: "PRE", value: -1 },
] as const;

function createSnapshot() {
  return createBaseAbilityRankSnapshot(abilityEntries);
}

function registerCharacter(
  snapshot?: ReturnType<typeof createSnapshot>,
): ReturnType<typeof createSessionState> {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
    ...(snapshot === undefined ? {} : { baseAbilityRanks: snapshot }),
  }).state;
}

function applyWeakening(
  session: ReturnType<typeof createSessionState>,
  id: string,
  points: number,
  maximum: number,
  traitId = "VIG",
  progressive = false,
) {
  return applySessionEvent(session, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id,
      participantId: "hero-1",
      traitId,
      points,
      maximum,
      ...(progressive ? { progressive: true } : {}),
    },
  }).state;
}

describe("base ability rank snapshot", () => {
  it("creates the canonical eight-ability snapshot independently of input order", () => {
    const snapshot = createBaseAbilityRankSnapshot(
      [...abilityEntries].reverse(),
    );

    expect(snapshot).toEqual({
      FOR: 2,
      VIG: 0,
      AGI: 3,
      DES: 1,
      LUT: 4,
      INT: 2,
      PRO: 5,
      PRE: -1,
    });
  });

  it("rejects missing, duplicate, unknown, and non-integer entries", () => {
    expect(() =>
      createBaseAbilityRankSnapshot(abilityEntries.slice(0, -1)),
    ).toThrow();
    expect(() =>
      createBaseAbilityRankSnapshot([
        ...abilityEntries.slice(0, -1),
        { id: "FOR", value: 2 },
      ]),
    ).toThrow();
    expect(() =>
      createBaseAbilityRankSnapshot([
        ...abilityEntries.slice(0, -1),
        { id: "XYZ", value: 2 },
      ]),
    ).toThrow();
    expect(() =>
      createBaseAbilityRankSnapshot([
        ...abilityEntries.slice(0, -1),
        { id: "PRE", value: 1.5 },
      ]),
    ).toThrow();
  });

  it("OUTSIDE_OFFICIAL_LIMITS: accepts ability ranks outside the official -5..20 interval", () => {
    expect(() =>
      createBaseAbilityRankSnapshot([
        ...abilityEntries.slice(0, -1),
        { id: "PRE", value: -50 },
      ]),
    ).not.toThrow();
    expect(() =>
      createBaseAbilityRankSnapshot([
        ...abilityEntries.slice(0, -1),
        { id: "PRE", value: 21 },
      ]),
    ).not.toThrow();
  });

  it("OUTSIDE_OFFICIAL_LIMITS: rejects non-integer, non-finite and unsafe integer ranks", () => {
    for (const bad of [1.5, NaN, Infinity, -Infinity, 2 ** 53 + 1]) {
      expect(() =>
        createBaseAbilityRankSnapshot([
          ...abilityEntries.slice(0, -1),
          { id: "PRE", value: bad },
        ]),
      ).toThrow();
    }
  });

  it("OUTSIDE_OFFICIAL_LIMITS: marks a -50 base rank as debilitated in session projection", () => {
    const snapshot = createBaseAbilityRankSnapshot([
      ...abilityEntries.slice(0, -1),
      { id: "PRE", value: -50 },
    ]);
    const session = registerCharacter(snapshot);
    expect(
      getSessionAbilityRankProjection(session, "hero-1", "PRE"),
    ).toMatchObject({
      abilityId: "PRE",
      status: "known",
      baseRank: -50,
      effectiveRank: -50,
      debilitated: true,
    });
    expect(getSessionDebilitatedAbilityIds(session, "hero-1")).toEqual([
      "PRE",
    ]);
  });

  it("accepts boundary ranks -5 and 20", () => {
    expect(() =>
      createBaseAbilityRankSnapshot([
        ...abilityEntries.slice(0, -1),
        { id: "PRE", value: -5 },
      ]),
    ).not.toThrow();
    expect(() =>
      createBaseAbilityRankSnapshot([
        ...abilityEntries.slice(0, -1),
        { id: "PRE", value: 20 },
      ]),
    ).not.toThrow();
  });

  it("clones snapshots so caller mutation does not change the contract", () => {
    const source = createSnapshot();
    const clone = cloneBaseAbilityRankSnapshot(source);

    expect(clone).toEqual(source);
    expect(clone).not.toBe(source);
  });
});

describe("session ability rank projection", () => {
  it("stores a character snapshot, backfills it once, and rejects conflicts", () => {
    const snapshot = createSnapshot();
    const registered = registerCharacter(snapshot);
    const repeated = applySessionEvent(registered, {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      baseAbilityRanks: snapshot,
    });

    expect(registered.participants["hero-1"].baseAbilityRanks).toEqual(
      snapshot,
    );
    expect(repeated).toEqual({ state: registered, changed: false });

    const legacy = registerCharacter();
    const backfilled = applySessionEvent(legacy, {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      baseAbilityRanks: snapshot,
    });
    expect(backfilled.changed).toBe(true);
    expect(backfilled.state.participants["hero-1"].baseAbilityRanks).toEqual(
      snapshot,
    );

    const conflicting = createBaseAbilityRankSnapshot(
      abilityEntries.map((entry) =>
        entry.id === "VIG" ? { ...entry, value: 1 } : entry,
      ),
    );
    expect(() =>
      applySessionEvent(registered, {
        type: "register-participant",
        participantId: "hero-1",
        kind: "character",
        baseAbilityRanks: conflicting,
      }),
    ).toThrow("base ability ranks cannot change");
  });

  it("returns unavailable for a legacy session instead of assuming rank zero", () => {
    const projection = getSessionAbilityRankProjection(
      registerCharacter(),
      "hero-1",
      "VIG",
    );

    expect(projection).toEqual({
      abilityId: "VIG",
      status: "unavailable",
      reason: "missing-base-snapshot",
    });
    expect(
      getSessionDebilitatedAbilityIds(registerCharacter(), "hero-1"),
    ).toEqual([]);
  });

  it("distinguishes exactly -5 from below -5 and sums multiple weakened traits", () => {
    const snapshot = createSnapshot();
    const atLimit = applyWeakening(
      applyWeakening(registerCharacter(snapshot), "weak-1", 8, 8),
      "weak-2",
      2,
      2,
    );
    expect(getSessionAbilityRankProjection(atLimit, "hero-1", "VIG")).toEqual({
      abilityId: "VIG",
      status: "known",
      baseRank: 0,
      weakenedPoints: 10,
      effectiveRank: -5,
      debilitated: false,
    });
    expect(getSessionDebilitatedAbilityIds(atLimit, "hero-1")).toEqual([]);

    const belowLimit = applyWeakening(atLimit, "weak-3", 1, 1);
    expect(
      getSessionAbilityRankProjection(belowLimit, "hero-1", "VIG"),
    ).toMatchObject({
      effectiveRank: -6,
      debilitated: true,
    });
    expect(getSessionDebilitatedAbilityIds(belowLimit, "hero-1")).toEqual([
      "VIG",
    ]);
  });

  it("floors the remaining character rank instead of rounding the lost PP down", () => {
    const snapshot = createSnapshot();
    let session = registerCharacter(snapshot);
    session = applyWeakening(session, "weak-1", 1, 1, "FOR");

    expect(
      getSessionAbilityRankProjection(session, "hero-1", "FOR"),
    ).toMatchObject({
      baseRank: 2,
      weakenedPoints: 1,
      effectiveRank: 1,
      debilitated: false,
    });
  });

  it("aggregates localized ability trait ids with their canonical acronyms", () => {
    const snapshot = createSnapshot();
    const session = applyWeakening(
      registerCharacter(snapshot),
      "weak-vigor",
      12,
      12,
      "vigor",
    );

    expect(getSessionAbilityRankProjection(session, "hero-1", "VIG")).toEqual(
      expect.objectContaining({
        weakenedPoints: 12,
        effectiveRank: -6,
        debilitated: true,
      }),
    );
  });

  it("removes automatic debilitation when raw PP recovery reaches the -5 boundary", () => {
    const snapshot = createSnapshot();
    let session = registerCharacter(snapshot);
    session = applyWeakening(session, "weak-1", 11, 11);
    expect(getSessionDebilitatedAbilityIds(session, "hero-1")).toEqual(["VIG"]);

    const recovered = advanceSessionTurnDurations(session, "hero-1");
    expect(getSessionAbilityRankProjection(recovered, "hero-1", "VIG")).toMatchObject({
      weakenedPoints: 10,
      effectiveRank: -5,
      debilitated: false,
    });
    expect(getSessionDebilitatedAbilityIds(recovered, "hero-1")).toEqual([]);
  });
});
