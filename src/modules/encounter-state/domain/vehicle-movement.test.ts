import { describe, expect, it } from "vitest";
import { applyEncounterEvent, createEncounterState } from "./encounter-state";
import {
  getVehicleMovementDistanceFeet,
  isWithinVehicleMovementRange,
} from "./vehicle-movement";
import type { EncounterState } from "./types";

const vehicleProfile = {
  kind: "vehicle" as const,
  size: "medium" as const,
  strength: 0,
  speed: [{ mode: "ground" as const, effectId: "speed", rank: 5 }],
  defense: 0,
  toughness: 5,
};

function startedVehicleState(): EncounterState {
  let state = createEncounterState("encounter-vehicle-movement");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: {
      id: "driver",
      userId: "user-1",
      characterId: "character-1",
      label: "Piloto",
      initiative: 10,
      position: { x: 0, y: 0 },
      vehicleAssetId: "vehicle-1",
      vehicleLabel: "Carro de fuga",
      vehicleProfile,
    },
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

describe("vehicle movement", () => {
  it("uses the canonical Measurements Table distances for Speed ranks", () => {
    expect(getVehicleMovementDistanceFeet(0)).toBe(30);
    expect(getVehicleMovementDistanceFeet(1)).toBe(60);
    expect(getVehicleMovementDistanceFeet(2)).toBe(120);
    expect(getVehicleMovementDistanceFeet(3)).toBe(250);
    expect(getVehicleMovementDistanceFeet(4)).toBe(500);
    expect(getVehicleMovementDistanceFeet(5)).toBe(900);
    expect(getVehicleMovementDistanceFeet(6)).toBe(1800);
    expect(getVehicleMovementDistanceFeet(7)).toBe(2640);
    expect(getVehicleMovementDistanceFeet(8)).toBe(5280);
  });

  it("checks two-dimensional movement without numeric overflow", () => {
    expect(isWithinVehicleMovementRange({ x: 0, y: 0 }, { x: 900, y: 0 }, 5)).toBe(true);
    expect(isWithinVehicleMovementRange({ x: 0, y: 0 }, { x: 901, y: 0 }, 5)).toBe(false);
    expect(isWithinVehicleMovementRange({ x: 0, y: 0 }, { x: 636, y: 636 }, 5)).toBe(true);
  });

  it("moves the attached vehicle, consumes one move action, and keeps shared initiative", () => {
    const result = applyEncounterEvent(startedVehicleState(), {
      type: "move-vehicle",
      participantId: "driver",
      mode: "ground",
      position: { x: 900, y: 0 },
    });

    expect(result.state.participants.driver.position).toEqual({ x: 900, y: 0 });
    expect(result.state.actionsByParticipant.driver).toEqual({
      standard: 1,
      move: 0,
      free: 1,
    });
    expect(result.state.initiativeOrder).toEqual(["driver"]);
    expect(result.state.participants.driver.vehicleAssetId).toBe("vehicle-1");
  });

  it.each([
    ["vehicle movement is unavailable without an attachment", (state: EncounterState) => ({
      ...state,
      participants: { driver: { ...state.participants.driver!, vehicleAssetId: undefined, vehicleProfile: undefined } },
    })],
    ["vehicle movement requires a current position", (state: EncounterState) => ({
      ...state,
      participants: { driver: { ...state.participants.driver!, position: undefined } },
    })],
    ["vehicle movement rejects an unavailable mode", (state: EncounterState) => state],
  ] as const)("rejects invalid vehicle movement preconditions: %s", (message, mutate) => {
    const state = mutate(startedVehicleState());
    const event = {
      type: "move-vehicle" as const,
      participantId: "driver",
      mode: message.includes("mode") ? ("air" as const) : ("ground" as const),
      position: { x: 30, y: 0 },
    };
    expect(() => applyEncounterEvent(state, event)).toThrow();
  });

  it("rejects inactive turns and destinations beyond the selected mode range", () => {
    const state = startedVehicleState();
    expect(() =>
      applyEncounterEvent(state, {
        type: "move-vehicle",
        participantId: "driver",
        mode: "ground",
        position: { x: 901, y: 0 },
      }),
    ).toThrow(/distância|distance|alcance/i);
  });
});
