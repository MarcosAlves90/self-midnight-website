import { isValidEncounterPosition } from "./area-geometry";
import type { EncounterParticipant, EncounterPosition } from "./types";

export function getEncounterVehiclePosition(
  participant: EncounterParticipant,
): EncounterPosition | undefined {
  if (participant.vehicleProfile?.kind !== "vehicle") return undefined;
  const position =
    participant.vehicleControlMode === "remote"
      ? participant.vehiclePosition
      : participant.position;
  return isValidEncounterPosition(position) ? position : undefined;
}

export function getVehiclePassengerParticipantIds(
  participants: Readonly<Record<string, EncounterParticipant>>,
  vehicleParticipantId: string,
): string[] {
  return Object.values(participants)
    .filter(
      (participant) =>
        participant.ridingVehicleParticipantId === vehicleParticipantId,
    )
    .map((participant) => participant.id);
}

export function withVehiclePassengerPositions(
  participants: Readonly<Record<string, EncounterParticipant>>,
  vehicleParticipantId: string,
  position: EncounterPosition,
): Record<string, EncounterParticipant> {
  if (!isValidEncounterPosition(position)) {
    throw new Error(
      "vehicle passenger position must contain safe integer x and y",
    );
  }
  const updatedParticipants: Record<string, EncounterParticipant> = {
    ...participants,
  };

  const movePassengers = (
    carrierParticipantId: string,
    carrierPosition: EncounterPosition,
    visitedCarriers: ReadonlySet<string>,
  ): void => {
    if (visitedCarriers.has(carrierParticipantId)) {
      throw new Error("vehicle passenger relationships contain a cycle");
    }
    const nextVisitedCarriers = new Set(visitedCarriers);
    nextVisitedCarriers.add(carrierParticipantId);

    for (const passenger of Object.values(updatedParticipants)) {
      if (passenger.ridingVehicleParticipantId !== carrierParticipantId) {
        continue;
      }
      updatedParticipants[passenger.id] = {
        ...passenger,
        position: { ...carrierPosition },
      };

      if (
        passenger.vehicleAssetId !== undefined &&
        passenger.vehicleProfile?.kind === "vehicle" &&
        passenger.vehicleControlMode !== "remote"
      ) {
        movePassengers(passenger.id, carrierPosition, nextVisitedCarriers);
      }
    }
  };

  movePassengers(vehicleParticipantId, position, new Set());
  return updatedParticipants;
}

export function validateVehiclePassengerRelationships(
  participants: Readonly<Record<string, EncounterParticipant>>,
): void {
  const passengersByVehicle = new Map<string, EncounterParticipant[]>();

  for (const participant of Object.values(participants)) {
    const carrierId = participant.ridingVehicleParticipantId;
    if (carrierId === undefined) continue;
    if (typeof carrierId !== "string" || carrierId.trim() === "") {
      throw new Error("passenger vehicle participant id must be non-empty");
    }
    if (
      participant.kind === "object" ||
      participant.characterId === undefined
    ) {
      throw new Error("only a character participant can ride in a vehicle");
    }

    const carrier = participants[carrierId];
    if (
      carrier === undefined ||
      carrier.kind === "object" ||
      carrier.characterId === undefined ||
      carrier.vehicleAssetId === undefined ||
      carrier.vehicleProfile?.kind !== "vehicle"
    ) {
      throw new Error(
        "passenger carrier must be a deployed vehicle participant",
      );
    }

    const capacity = carrier.vehicleProfile.passengerCapacity;
    if (capacity === undefined) {
      throw new Error("vehicle passenger capacity is unknown");
    }
    if (!Number.isSafeInteger(capacity) || capacity < 0) {
      throw new Error(
        "vehicle passenger capacity must be a safe non-negative integer",
      );
    }

    const vehiclePosition = getEncounterVehiclePosition(carrier);
    if (
      vehiclePosition === undefined ||
      !isValidEncounterPosition(participant.position) ||
      participant.position.x !== vehiclePosition.x ||
      participant.position.y !== vehiclePosition.y
    ) {
      throw new Error("passenger position must match the vehicle position");
    }

    const vehiclePassengers = passengersByVehicle.get(carrierId) ?? [];
    vehiclePassengers.push(participant);
    passengersByVehicle.set(carrierId, vehiclePassengers);
  }

  for (const [vehicleParticipantId, passengers] of passengersByVehicle) {
    const vehicle = participants[vehicleParticipantId];
    const capacity = vehicle?.vehicleProfile?.passengerCapacity;
    if (capacity === undefined || passengers.length > capacity) {
      throw new Error("vehicle passenger capacity is exceeded");
    }
  }

  for (const participant of Object.values(participants)) {
    const visited = new Set<string>();
    let current: EncounterParticipant | undefined = participant;
    while (current?.ridingVehicleParticipantId !== undefined) {
      if (visited.has(current.id)) {
        throw new Error("vehicle passenger relationships contain a cycle");
      }
      visited.add(current.id);
      current = participants[current.ridingVehicleParticipantId];
    }
  }
}
