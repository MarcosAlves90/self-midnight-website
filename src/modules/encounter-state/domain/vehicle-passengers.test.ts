import { describe, expect, it } from "vitest";

import type { EquipmentVehicleProfile } from "@/modules/character-assets";
import {
  applyEncounterEvent,
  attachVehicleToEncounterParticipant,
  createEncounterState,
} from "./encounter-state";
import type { EncounterEvent, EncounterParticipant } from "./types";

const vehicleProfile = (
  passengerCapacity?: number,
  features: readonly string[] = [],
): EquipmentVehicleProfile =>
  ({
    kind: "vehicle",
    size: "medium",
    strength: 0,
    speed: [{ mode: "ground", effectId: "speed", rank: 2 }],
    defense: 0,
    toughness: 5,
    ...(passengerCapacity === undefined ? {} : { passengerCapacity }),
    ...(features.length === 0 ? {} : { features }),
  }) as EquipmentVehicleProfile;

function participant(
  id: string,
  initiative: number,
  position = { x: 0, y: 0 },
  profile?: EquipmentVehicleProfile,
): EncounterParticipant {
  return {
    id,
    characterId: `character-${id}`,
    userId: `user-${id}`,
    label: id,
    initiative,
    position,
    ...(profile
      ? {
          vehicleAssetId: `asset-${id}`,
          vehicleLabel: `${id} vehicle`,
          vehicleProfile: profile,
        }
      : {}),
  };
}

function startedEncounter(
  options: { passengerCapacity?: number } = { passengerCapacity: 2 },
  additionalParticipants: readonly EncounterParticipant[] = [],
): ReturnType<typeof createEncounterState> {
  let state = createEncounterState("vehicle-passengers-scene");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: participant(
      "driver",
      10,
      { x: 0, y: 0 },
      vehicleProfile(options.passengerCapacity, ["Remote Control"]),
    ),
  }).state;
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: participant("rider", 20),
  }).state;
  for (const additionalParticipant of additionalParticipants) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: additionalParticipant,
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function event(event: Record<string, unknown>): EncounterEvent {
  return event as EncounterEvent;
}

describe("vehicle passengers", () => {
  it("boards at the vehicle position and consumes the passenger's move action", () => {
    const state = startedEncounter();
    const moveActions = state.actionsByParticipant?.rider?.move;

    const result = applyEncounterEvent(
      state,
      event({
        type: "board-vehicle",
        passengerId: "rider",
        vehicleParticipantId: "driver",
      }),
    );

    expect(result.state.participants.rider.ridingVehicleParticipantId).toBe(
      "driver",
    );
    expect(result.state.actionsByParticipant?.rider?.move).toBe(
      (moveActions ?? 0) - 1,
    );
    expect(result.state.participants.rider.position).toEqual({ x: 0, y: 0 });
    expect(() =>
      applyEncounterEvent(result.state, {
        type: "set-position",
        participantId: "rider",
        position: { x: 0, y: 0 },
      }),
    ).toThrow(/leave the vehicle/i);
  });

  it("rejects boarding when capacity is unknown or the rider is not co-located", () => {
    const unknownCapacity = startedEncounter({});
    expect(() =>
      applyEncounterEvent(
        unknownCapacity,
        event({
          type: "board-vehicle",
          passengerId: "rider",
          vehicleParticipantId: "driver",
        }),
      ),
    ).toThrow(/capacity/i);

    let apart = createEncounterState("apart");
    apart = applyEncounterEvent(apart, {
      type: "add-participant",
      participant: participant("driver", 10, { x: 0, y: 0 }, vehicleProfile(2)),
    }).state;
    apart = applyEncounterEvent(apart, {
      type: "add-participant",
      participant: participant("rider", 20, { x: 10, y: 0 }),
    }).state;
    apart = applyEncounterEvent(apart, { type: "start-encounter" }).state;

    expect(() =>
      applyEncounterEvent(
        apart,
        event({
          type: "board-vehicle",
          passengerId: "rider",
          vehicleParticipantId: "driver",
        }),
      ),
    ).toThrow(/position/i);
  });

  it("enforces the configured seat count and prevents replacing a vehicle with riders aboard", () => {
    const full = startedEncounter({ passengerCapacity: 1 }, [
      participant("rider-2", 19),
    ]);
    const boarded = applyEncounterEvent(
      full,
      event({
        type: "board-vehicle",
        passengerId: "rider",
        vehicleParticipantId: "driver",
      }),
    ).state;
    const nextPassengerTurn = applyEncounterEvent(boarded, {
      type: "advance-turn",
    }).state;
    expect(() =>
      applyEncounterEvent(
        nextPassengerTurn,
        event({
          type: "board-vehicle",
          passengerId: "rider-2",
          vehicleParticipantId: "driver",
        }),
      ),
    ).toThrow(/capacity/i);
    expect(() =>
      attachVehicleToEncounterParticipant(boarded, {
        participantId: "driver",
        vehicleAssetId: "replacement-asset",
        vehicleLabel: "Replacement",
        vehicleProfile: vehicleProfile(1),
      }),
    ).toThrow(/passengers are onboard/i);
  });

  it("moves embarked passengers with the vehicle without changing their turn identity", () => {
    const started = startedEncounter();
    const boarded = applyEncounterEvent(
      started,
      event({
        type: "board-vehicle",
        passengerId: "rider",
        vehicleParticipantId: "driver",
      }),
    ).state;
    const driverTurn = applyEncounterEvent(boarded, {
      type: "advance-turn",
    }).state;
    const moved = applyEncounterEvent(driverTurn, {
      type: "move-vehicle",
      participantId: "driver",
      mode: "ground",
      position: { x: 10, y: 0 },
      controlMode: "attached",
    }).state;

    expect(moved.participants.rider.position).toEqual({ x: 10, y: 0 });
    expect(moved.participants.rider.ridingVehicleParticipantId).toBe("driver");
    expect(moved.participants.rider.id).toBe("rider");
    expect(moved.participants.rider.initiative).toBe(20);
  });

  it("moves passengers with a remotely controlled vehicle", () => {
    const started = startedEncounter();
    const boarded = applyEncounterEvent(
      started,
      event({
        type: "board-vehicle",
        passengerId: "rider",
        vehicleParticipantId: "driver",
      }),
    ).state;
    const driverTurn = applyEncounterEvent(boarded, {
      type: "advance-turn",
    }).state;
    const moved = applyEncounterEvent(driverTurn, {
      type: "move-vehicle",
      participantId: "driver",
      mode: "ground",
      position: { x: 10, y: 0 },
      controlMode: "remote",
    }).state;

    expect(moved.participants.driver.position).toEqual({ x: 0, y: 0 });
    expect(moved.participants.driver.vehiclePosition).toEqual({ x: 10, y: 0 });
    expect(moved.participants.rider.position).toEqual({ x: 10, y: 0 });

    const coLocated = applyEncounterEvent(moved, {
      type: "set-position",
      participantId: "driver",
      position: { x: 10, y: 0 },
    }).state;
    const attached = applyEncounterEvent(coLocated, {
      type: "set-vehicle-position",
      participantId: "driver",
      position: null,
    }).state;
    expect(attached.participants.driver.vehicleControlMode).toBe("attached");
    expect(attached.participants.driver.vehiclePosition).toBeUndefined();
    expect(attached.participants.rider.position).toEqual({ x: 10, y: 0 });
  });

  it("GM canvas reposition leaves the active turn and its action budget intact while carrying riders", () => {
    const started = startedEncounter();
    const occupied = applyEncounterEvent(started, {
      type: "board-vehicle", passengerId: "rider", vehicleParticipantId: "driver",
    }).state;
    const driverTurn = applyEncounterEvent(occupied, { type: "advance-turn" }).state;
    const remotelyPlaced = applyEncounterEvent(driverTurn, {
      type: "set-vehicle-position", participantId: "driver", position: { x: 15, y: 5 },
    }).state;

    expect(remotelyPlaced.participants.driver.position).toEqual({ x: 0, y: 0 });
    expect(remotelyPlaced.participants.driver.vehiclePosition).toEqual({ x: 15, y: 5 });
    expect(remotelyPlaced.participants.rider).toMatchObject({
      id: "rider", ridingVehicleParticipantId: "driver", position: { x: 15, y: 5 },
    });
    expect(remotelyPlaced.activeParticipantId).toBe(driverTurn.activeParticipantId);
    expect(remotelyPlaced.round).toBe(driverTurn.round);
    expect(remotelyPlaced.initiativeOrder).toEqual(driverTurn.initiativeOrder);
    expect(remotelyPlaced.actionsByParticipant).toEqual(driverTurn.actionsByParticipant);
    expect(() => applyEncounterEvent(remotelyPlaced, {
      type: "set-vehicle-position", participantId: "driver", position: null,
    })).toThrow(/co-located/);
  });

  it("disembarks at the current vehicle position on a later move action", () => {
    const started = startedEncounter();
    const boarded = applyEncounterEvent(
      started,
      event({
        type: "board-vehicle",
        passengerId: "rider",
        vehicleParticipantId: "driver",
      }),
    ).state;
    const driverTurn = applyEncounterEvent(boarded, {
      type: "advance-turn",
    }).state;
    const moved = applyEncounterEvent(driverTurn, {
      type: "move-vehicle",
      participantId: "driver",
      mode: "ground",
      position: { x: 10, y: 0 },
      controlMode: "attached",
    }).state;
    const nextRound = applyEncounterEvent(moved, {
      type: "advance-turn",
    }).state;

    const result = applyEncounterEvent(
      nextRound,
      event({
        type: "leave-vehicle",
        passengerId: "rider",
      }),
    );

    expect(result.state.participants.rider.ridingVehicleParticipantId).toBe(
      undefined,
    );
    expect(result.state.participants.rider.position).toEqual({ x: 10, y: 0 });
    expect(result.state.actionsByParticipant?.rider?.move).toBe(0);
  });
});
