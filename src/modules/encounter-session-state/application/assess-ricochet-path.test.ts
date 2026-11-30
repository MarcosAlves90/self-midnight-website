import { describe, expect, it } from "vitest";
import { assessRicochetPath } from "./assess-ricochet-path";
import type { EncounterState } from "@/modules/encounter-state";

const scene: Pick<EncounterState, "participants" | "lineOfEffectBlockers"> = {
  participants: {
    actor: { id: "actor", label: "Ator", initiative: 20, position: { x: 0, y: 0 } },
    target: { id: "target", label: "Alvo", initiative: 10, position: { x: 8, y: 0 } },
  },
  lineOfEffectBlockers: [{ id: "north", start: { x: 0, y: 3 }, end: { x: 8, y: 3 } }],
};
const turn = { surfaceId: "north", point: { x: 4, y: 3 } };

describe("confirmed Ricochet geometry", () => {
  it("accepts the committed surface with two clear segments and counts full travel distance", () => {
    expect(assessRicochetPath(scene, "actor", "target", 1, [turn])).toEqual({ status: "verified", distanceFeet: 10 });
  });

  it("does not pass through a planned surface or an unplanned obstruction", () => {
    const crossed = { ...scene, participants: {
      ...scene.participants, target: { ...scene.participants.target, position: { x: 8, y: 4 } },
    } };
    expect(assessRicochetPath(crossed, "actor", "target", 1, [turn]).status).toBe("unavailable");
    const obstructed = { ...scene, lineOfEffectBlockers: [
      ...scene.lineOfEffectBlockers!,
      { id: "obstacle", start: { x: 2, y: 0 }, end: { x: 2, y: 3 } },
    ] };
    expect(assessRicochetPath(obstructed, "actor", "target", 1, [turn]).status).toBe("unavailable");
  });

  it("rejects absent, forged, over-budget or ambiguous corner waypoints", () => {
    for (const points of [[], [turn, turn], [{ ...turn, surfaceId: "forged" }],
      [{ ...turn, point: { x: 0, y: 3 } }]])
      expect(assessRicochetPath(scene, "actor", "target", 1, points).status).toBe("unavailable");
  });
});
