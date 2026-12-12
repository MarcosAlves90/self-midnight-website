import { describe, expect, it } from "vitest";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { isPublishedDiceEvent, projectPublishedEventDice } from "./published-event-dice";

const fixture = (state: Record<string, unknown>, version = 18, tabletop = true) =>
  ({ state, version, tabletop, status: "active" }) as unknown as EncounterDocument;
const maneuver = { type: "vehicle-maneuver", participantId: "pc", maneuverId: "tight-turn", mode: "ground",
  position: { x: 0, y: 0 } } as const;
const pursuit = { type: "resolve-vehicle-pursuit", pursuerParticipantId: "one", pursuedParticipantId: "two" } as
  Parameters<typeof projectPublishedEventDice>[0];
const attempt = { participantId: "pc", maneuverId: "tight-turn", check: { request: { d20: 2 }, total: 21 } };

describe("public dice projected from committed vehicle outcomes", () => {
  it("projects the visible die, not its total; skips unrelated, stale, routine and non-tabletop actions", () => {
    expect(projectPublishedEventDice(maneuver, fixture({ lastVehicleManeuver: attempt }), 17)).toEqual({
      faces: [2], subjectIds: ["pc"],
    });
    expect(projectPublishedEventDice(maneuver, fixture({ lastVehicleManeuver: attempt }), 18)).toBeUndefined();
    expect(projectPublishedEventDice(maneuver, fixture({ lastVehicleManeuver: attempt }, 18, false), 17)).toBeUndefined();
    expect(projectPublishedEventDice(maneuver, fixture({
      lastVehicleManeuver: { ...attempt, participantId: "other" },
    }), 17)).toBeUndefined();
    expect(projectPublishedEventDice(maneuver, fixture({
      lastVehicleManeuver: { ...attempt, check: { request: { d20: 20, rollSource: "ultimate-effort" } } },
    }), 17)).toBeUndefined();
    expect(isPublishedDiceEvent({ type: "start-encounter" })).toBe(false);
  });

  it("includes only actual pursuit draws including a tie break, not automatic failures or stored totals", () => {
    const data = { pursuerParticipantId: "one", pursuedParticipantId: "two",
      pursuer: { kind: "resolved", d20: 6 }, pursued: { kind: "resolved", d20: 18 }, tieBreak: { d20: 14 } };
    expect(projectPublishedEventDice(pursuit, fixture({ lastVehiclePursuit: data }), 17)).toEqual({
      faces: [6, 18, 14], subjectIds: ["one", "two"],
    });
    expect(projectPublishedEventDice(pursuit, fixture({ lastVehiclePursuit: {
      ...data, pursued: { kind: "automatic-failure", d20: 9 }, tieBreak: undefined,
    } }), 17)?.faces).toEqual([6]);
  });
});
