import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "../index";
import { createBaseAbilityRankSnapshot } from "./ability-rank-snapshot";
import { clampSessionWeakenLoss } from "./session-weaken-limit";

const snapshotEntries = [
  { id: "FOR", value: 2 },
  { id: "VIG", value: 0 },
  { id: "AGI", value: 3 },
  { id: "DES", value: 1 },
  { id: "LUT", value: 4 },
  { id: "INT", value: 2 },
  { id: "PRO", value: 5 },
  { id: "PRE", value: -1 },
] as const;

function createSession(withSnapshot = true) {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
    ...(withSnapshot
      ? {
          baseAbilityRanks: createBaseAbilityRankSnapshot(snapshotEntries),
        }
      : {}),
  }).state;
}

function applyWeakening(
  session: ReturnType<typeof createSession>,
  id: string,
  traitId: string,
  points: number,
) {
  return applySessionEvent(session, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id,
      participantId: "hero-1",
      traitId,
      points,
      maximum: 20,
    },
  }).state;
}

describe("clampSessionWeakenLoss", () => {
  it("allows a loss while the effective ability rank is exactly -5", () => {
    const session = applyWeakening(createSession(), "vig-1", "vigor", 10);

    expect(clampSessionWeakenLoss(session, "hero-1", "VIG", 2)).toBe(2);
  });

  it("blocks a new loss after the floored remaining rank becomes debilitated", () => {
    const session = applyWeakening(createSession(), "vig-1", "vigor", 11);

    expect(clampSessionWeakenLoss(session, "hero-1", "VIG", 2)).toBe(0);
  });

  it("aggregates localized and acronym trait ids through the same ability", () => {
    const session = applyWeakening(createSession(), "vig-1", "vigor", 8);
    const withSecondSource = applyWeakening(session, "vig-2", "VIG", 3);

    expect(clampSessionWeakenLoss(withSecondSource, "hero-1", "vigor", 2)).toBe(
      0,
    );
  });

  it("preserves legacy behavior when the rank snapshot is unavailable", () => {
    const session = createSession(false);

    expect(clampSessionWeakenLoss(session, "hero-1", "VIG", 2)).toBe(2);
  });

  it("blocks an explicitly debilitated ability even without a snapshot", () => {
    const registered = createSession(false);
    const session = applySessionEvent(registered, {
      type: "apply-condition",
      condition: {
        id: "condition-1",
        participantId: "hero-1",
        conditionId: "debilitated-stamina",
        label: "Debilitated Stamina",
        components: ["debilitated"],
      },
    }).state;

    expect(clampSessionWeakenLoss(session, "hero-1", "vigor", 2)).toBe(0);
  });

  it("does not classify non-ability traits as debilitated abilities", () => {
    const session = applyWeakening(createSession(), "vig-1", "vigor", 12);

    expect(clampSessionWeakenLoss(session, "hero-1", "investigacao", 2)).toBe(
      2,
    );
  });

  it("does not mutate the session while evaluating the loss", () => {
    const session = applyWeakening(createSession(), "vig-1", "vigor", 12);
    const before = structuredClone(session);

    clampSessionWeakenLoss(session, "hero-1", "VIG", 2);

    expect(session).toEqual(before);
  });
});
