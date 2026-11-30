import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import { createMaintainedMovementOptions } from "@/modules/power-uses/domain/maintained-movement";
import { reconcileSessionMovement } from "@/modules/power-uses/domain/movement-effect-session";
import { adjudicateDeviceLifecycle } from "@/modules/asset-uses/domain/device-lifecycle";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { getActiveElongation } from "./active-elongation";
import { manageMovementEffect } from "./manage-movement-effect";
import { assessDirectSpatialTarget } from "./spatial-target-eligibility";

const power = { id: "stretch", name: "Alongamento", rank: 2, effects: EFFECTS.filter(({ id }) => id === "alongamento"),
  modifiers: [], descriptors: [] };
function fixture() {
  const { encounter, session } = disarmFixture();
  const sources = createMaintainedMovementOptions([power]);
  const prepared = applySessionEvent(session, { type: "register-participant", participantId: "actor",
    kind: "character", movementEffects: sources }).state;
  const positioned = (x: number) => applyEncounterEvent(encounter, { type: "set-position", participantId: "holder",
    position: { x, y: 0 } }).state;
  const active = manageMovementEffect(encounter, prepared, 1, {
    type: "manage-movement-effect", participantId: "actor", powerId: "stretch", operation: "activate", expectedVersion: 1,
  }).session;
  return { encounter, prepared, positioned, active };
}

it("supports explicit free activation, size + rank reach, exact map boundary and solid blockers", () => {
  const { encounter, prepared, positioned, active } = fixture();
  expect(getActiveElongation(encounter, prepared, "actor")).toBeUndefined();
  expect(getActiveElongation(encounter, active, "actor")).toEqual({ rank: 2, reachFeet: 30 });
  const range = { range: "close", rank: 2 } as const;
  const at = (x: number) => assessDirectSpatialTarget(positioned(x), "actor", "holder", range, [], active);
  expect(at(30).status).toBe("verified");
  expect(at(31).status).toBe("outside-range");
  const blocked = applyEncounterEvent(positioned(30), { type: "add-line-of-effect-blocker", blocker: {
    id: "wall", start: { x: 15, y: -5 }, end: { x: 15, y: 5 },
  } }).state;
  expect(assessDirectSpatialTarget(blocked, "actor", "holder", range, [], active).status).toBe("unavailable");
  expect(assessDirectSpatialTarget(positioned(101), "actor", "holder", { range: "ranged", rank: 1 }, [], active).status).toBe("outside-range");
  expect(assessDirectSpatialTarget(positioned(6), "actor", "holder", range, [], prepared).status).toBe("outside-range");
});

it("does not keep reach after source loss, interruption or a missed maintenance round", () => {
  const { encounter, active } = fixture();
  const device = { id: "emitter", kind: "device" as const, name: "Emissor", pointCost: 5, linkedPowerIds: [power.id] };
  const lost = adjudicateDeviceLifecycle(active, [device], new Set([power.id]), {
    participantId: "actor", assetId: device.id, operation: "off-action-loss",
  });
  expect(getActiveElongation(encounter, lost, "actor")).toBeUndefined();
  expect(getActiveElongation({ ...encounter, round: 3 }, active, "actor")).toBeUndefined();
  const lapsed = reconcileSessionMovement(active, { completedOwnTurn: { participantId: "actor", round: 2 } });
  expect(getActiveElongation({ ...encounter, round: 2 }, lapsed, "actor")).toBeUndefined();
  expect(getActiveElongation(encounter, active, "holder")).toBeUndefined();
  expect(createMaintainedMovementOptions([{ ...power, effectOptions: { alongamento: { range: "perto" } } }])).toEqual([]);
});
