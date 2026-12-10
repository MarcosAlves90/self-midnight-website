import { describe, expect, it } from "vitest";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { assessAreaSpatialTarget, assessDirectSpatialTarget, withDirectPowerTargets } from "./spatial-target-eligibility";

import { disarmFixture } from "./unarmed-disarm.test-fixture";

function fixture() {
  let state = createEncounterState("space");
  for (const [id, position] of [
    ["actor", { x: 0, y: 0 }], ["target", { x: 30, y: 0 }], ["missing", undefined],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant", participant: { id, label: id, initiative: 1, ...(position ? { position } : {}) },
    }).state;
  }
  return state;
}

const ranged = { rank: 1, range: "ranged", rangeExtraRanks: 0, diminishedRangeRanks: 0 } as const;
const origin = { x: 0, y: 0 };
const partial = {
  type: "set-direct-attack-visibility", attackerId: "actor", targetId: "target",
  cover: "partial", concealment: "known-location", expectedVersion: 1,
} as const;

describe("shared spatial decisions", () => {
  it("separates unavailable coordinates from a measured maximum", () => {
    expect(assessDirectSpatialTarget(fixture(), "actor", "missing", ranged, [])).toMatchObject({ status: "awaiting-map", legacyFallback: false });
    expect(assessDirectSpatialTarget(fixture(), "actor", "target", { ...ranged, range: "close" }, [])).toMatchObject({ status: "outside-range" });
    expect(assessDirectSpatialTarget(fixture(), "actor", "target", ranged, [])).toMatchObject({ status: "verified", attackPenalty: -2 });
  });

  it("lists eligible target IDs per sheet effect, not per encounter member", () => {
    let state = fixture();
    for (const [id, x] of [["adjacent", 5], ["far", 101]] as const) {
      state = applyEncounterEvent(state, {
        type: "add-participant", participant: { id, label: id, initiative: 1, position: { x, y: 0 } },
      }).state;
    }
    const powers = ["affliction", "weaken"].map((id) => ({ id, name: id, rank: 1, effects: [], modifiers: [], descriptors: [] }));
    const attacks = [
      { powerId: "affliction", effectId: "aflicao", rank: 1, range: "close" as const },
      { powerId: "weaken", effectId: "enfraquecer", rank: 1, range: "ranged" as const },
      { powerId: "missing-power", effectId: "aflicao", rank: 1, range: "ranged" as const },
    ];
    const { session } = disarmFixture();
    const targets = ["adjacent", "target", "far", "missing"].map((participantId) => ({ participantId }));
    const result = withDirectPowerTargets(attacks, targets, state, session, "actor", { powers });
    expect(result.map(({ eligibleTargetIds }) => eligibleTargetIds)).toEqual([
      ["adjacent"], ["adjacent", "target"], [],
    ]);
    const blocked = applyEncounterEvent(state, {
      type: "add-line-of-effect-blocker",
      blocker: { id: "wall", start: { x: 15, y: -1 }, end: { x: 15, y: 1 } },
    }).state;
    expect(withDirectPowerTargets(attacks, targets, blocked, session, "actor", { powers })
      .map(({ eligibleTargetIds }) => eligibleTargetIds)).toEqual([["adjacent"], ["adjacent"], []]);
  });

  it("only leaves range to the GM in an uncharted legacy encounter", () => {
    let scene = fixture();
    for (const id of ["actor", "target"]) {
      scene = applyEncounterEvent(scene, { type: "set-position", participantId: id, position: null }).state;
    }
    expect(assessDirectSpatialTarget(scene, "actor", "target", ranged, [])).toMatchObject({
      status: "awaiting-map", legacyFallback: true,
    });
    scene = applyEncounterEvent(scene, { type: "set-position", participantId: "missing", position: { x: 20, y: 0 } }).state;
    expect(assessDirectSpatialTarget(scene, "actor", "target", ranged, [])).toMatchObject({
      status: "awaiting-map", legacyFallback: false,
    });
  });

  it("keeps precise focus scoped to direct checks and range distinct", () => {
    const source = applyEncounterEvent(fixture(), partial).state;
    const precise = [{ id: "precise", advantageId: "ataque_preciso", ranks: 1, preciseAttackFocuses: ["ranged-cover" as const] }];
    expect(assessDirectSpatialTarget(source, "actor", "target", ranged, precise)).toEqual({
      status: "verified", attackPenalty: -2, modifiers: [{ label: "Ocultação", value: -5 }],
    });
    expect(assessAreaSpatialTarget(source, "actor", "target", origin, () => true, { kind: "dodge-area" }))
      .toEqual({ status: "verified", dodgeCoverBonus: 2 });
  });

  it("does not share cover between different origins or give Dodge to Perception range", () => {
    const source = applyEncounterEvent(fixture(), { ...partial, cover: "heavy" }).state;
    expect(assessAreaSpatialTarget(source, "actor", "target", origin, () => true, { kind: "dodge-area" }))
      .toEqual({ status: "verified", dodgeCoverBonus: 5 });
    expect(assessAreaSpatialTarget(source, "actor", "target", { x: 1, y: 0 }, () => true, { kind: "dodge-area" }))
      .toEqual({ status: "verified", dodgeCoverBonus: 0 });
    expect(assessAreaSpatialTarget(source, "actor", "target", origin, () => true, { kind: "perception-cover" }))
      .toEqual({ status: "verified", dodgeCoverBonus: 0 });
  });

  it("separates solid blockade and the selected accurate sense without leaking details", () => {
    const source = applyEncounterEvent(fixture(), {
      type: "add-line-of-effect-blocker",
      blocker: { id: "hidden-wall", start: { x: 15, y: -1 }, end: { x: 15, y: 1 } },
    }).state;
    expect(assessAreaSpatialTarget(source, "actor", "target", origin, () => true, { kind: "perception-cover" }))
      .toEqual({ status: "unavailable" });
    expect(assessAreaSpatialTarget(source, "actor", "target", origin, () => true, { kind: "perception-sense", sense: "visual" }))
      .toEqual({ status: "verified", dodgeCoverBonus: 0 });
    const blocked = { ...source, perceptionBlockers: [{ participantId: "target", sense: "visual" }] };
    expect(assessAreaSpatialTarget(blocked, "actor", "target", origin, () => true, { kind: "perception-sense", sense: "visual" }))
      .toEqual({ status: "unavailable" });
    expect(assessAreaSpatialTarget(blocked, "actor", "target", origin, () => true, { kind: "perception-sense", sense: "auditory" }))
      .toEqual({ status: "verified", dodgeCoverBonus: 0 });
  });
});
