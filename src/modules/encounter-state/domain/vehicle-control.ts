import { hasRemoteControlVehicleFeature } from "../../character-assets";
import { isValidEncounterPosition } from "./area-geometry";
import type {
  EncounterParticipant,
  EncounterPosition,
  EncounterVehicleControlMode,
} from "./types";

export function isEncounterVehicleControlMode(
  value: unknown,
): value is EncounterVehicleControlMode {
  return value === "attached" || value === "remote";
}

export function resolveVehicleControl(
  participant: EncounterParticipant,
  requestedMode?: EncounterVehicleControlMode,
): { mode: EncounterVehicleControlMode; origin: EncounterPosition } {
  if (participant.vehicleProfile?.kind !== "vehicle") {
    throw new Error("vehicle control requires a vehicle profile");
  }
  if (
    participant.vehicleControlMode !== undefined &&
    !isEncounterVehicleControlMode(participant.vehicleControlMode)
  ) {
    throw new Error("vehicle control mode is invalid");
  }
  if (
    requestedMode !== undefined &&
    !isEncounterVehicleControlMode(requestedMode)
  ) {
    throw new Error("vehicle control mode is invalid");
  }

  const currentMode = participant.vehicleControlMode ?? "attached";
  const vehiclePosition = participant.vehiclePosition;
  if (currentMode === "remote") {
    if (!hasRemoteControlVehicleFeature(participant.vehicleProfile)) {
      throw new Error(
        "remote vehicle control requires the Remote Control feature",
      );
    }
    if (!isValidEncounterPosition(vehiclePosition)) {
      throw new Error(
        "remote vehicle control requires a safe vehicle position",
      );
    }
  } else if (vehiclePosition !== undefined) {
    throw new Error("vehicle position requires remote control mode");
  }

  const mode = requestedMode ?? currentMode;
  if (
    mode === "remote" &&
    !hasRemoteControlVehicleFeature(participant.vehicleProfile)
  ) {
    throw new Error(
      "remote vehicle control requires the Remote Control feature",
    );
  }

  if (mode === "attached" && currentMode === "remote") {
    if (
      !isValidEncounterPosition(participant.position) ||
      !isValidEncounterPosition(vehiclePosition)
    ) {
      throw new Error(
        "controller and remote vehicle positions are required before attaching",
      );
    }
    if (
      participant.position.x !== vehiclePosition.x ||
      participant.position.y !== vehiclePosition.y
    ) {
      throw new Error(
        "remote vehicle must be co-located with its controller before attaching",
      );
    }
  }

  const origin =
    mode === "remote" && currentMode === "remote"
      ? vehiclePosition
      : participant.position;
  if (!isValidEncounterPosition(origin)) {
    throw new Error(
      mode === "remote"
        ? "first remote vehicle operation requires the controller position"
        : "vehicle operation requires a current position",
    );
  }
  return { mode, origin };
}

export function withVehicleControlPosition(
  participant: EncounterParticipant,
  mode: EncounterVehicleControlMode,
  position: EncounterPosition,
): EncounterParticipant {
  const next: EncounterParticipant = {
    ...participant,
    vehicleControlMode: mode,
    ...(mode === "remote"
      ? { vehiclePosition: { x: position.x, y: position.y } }
      : { position: { x: position.x, y: position.y } }),
  };
  if (mode === "attached") {
    delete next.vehiclePosition;
  }
  return next;
}

export function withRemoteVehiclePosition(
  participant: EncounterParticipant,
  position: EncounterPosition | null,
): EncounterParticipant {
  if (position === null) {
    if (participant.vehicleControlMode !== "remote") {
      return participant;
    }
    if (
      !isValidEncounterPosition(participant.position) ||
      !isValidEncounterPosition(participant.vehiclePosition) ||
      participant.position.x !== participant.vehiclePosition.x ||
      participant.position.y !== participant.vehiclePosition.y
    ) {
      throw new Error(
        "remote vehicle must be co-located with its controller before attaching",
      );
    }
    const next: EncounterParticipant = {
      ...participant,
      vehicleControlMode: "attached",
    };
    delete next.vehiclePosition;
    return next;
  }

  if (participant.vehicleProfile?.kind !== "vehicle") {
    throw new Error("vehicle positioning requires a vehicle profile");
  }
  if (!hasRemoteControlVehicleFeature(participant.vehicleProfile)) {
    throw new Error(
      "remote vehicle positioning requires the Remote Control feature",
    );
  }
  if (!isValidEncounterPosition(position)) {
    throw new Error("vehicle position must contain safe integer x and y");
  }
  return {
    ...participant,
    vehicleControlMode: "remote",
    vehiclePosition: { x: position.x, y: position.y },
  };
}
