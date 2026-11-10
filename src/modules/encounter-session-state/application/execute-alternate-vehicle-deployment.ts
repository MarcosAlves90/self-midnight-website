import { executeEquipmentOnHand } from "@/modules/asset-uses";
import {
  getAlternateVehicleGroup,
  getCharacterAssetOperationalProfileViolations,
} from "@/modules/character-assets";
import {
  attachVehicleToEncounterParticipant,
  type DeployAlternateVehicleCommand,
  type EncounterState,
} from "@/modules/encounter-state";
import type { SessionState } from "@/modules/session-state";

export interface AlternateVehicleDeploymentResult {
  encounter: EncounterState;
  session: SessionState;
  spentHeroPoint: boolean;
}

function assertRequest(event: DeployAlternateVehicleCommand): void {
  if (typeof event !== "object" || event === null || Array.isArray(event)) {
    throw new Error("vehicle deployment command must be an object");
  }
  const expected = new Set(["type", "participantId", "assetId"]);
  const keys = Object.keys(event);
  if (keys.length !== expected.size || keys.some((key) => !expected.has(key))) {
    throw new Error("vehicle deployment command contains invalid fields");
  }
  if (event.type !== "deploy-alternate-vehicle") {
    throw new Error("vehicle deployment command type is invalid");
  }
  if (typeof event.participantId !== "string" || !event.participantId.trim()) {
    throw new Error("vehicle deployment participant id is required");
  }
  if (typeof event.assetId !== "string" || !event.assetId.trim()) {
    throw new Error("vehicle deployment asset id is required");
  }
}

export function executeAlternateVehicleDeployment(
  encounter: EncounterState,
  session: SessionState,
  event: DeployAlternateVehicleCommand,
): AlternateVehicleDeploymentResult {
  assertRequest(event);
  const participant = encounter.participants[event.participantId];
  if (
    !participant ||
    participant.kind === "object" ||
    participant.characterId === undefined
  ) {
    throw new Error("vehicle deployment requires a character participant");
  }
  if (participant.vehicleAssetId === event.assetId) {
    throw new Error("vehicle is already attached");
  }

  const sessionParticipant = session.participants[event.participantId];
  if (!sessionParticipant || sessionParticipant.kind === "object") {
    throw new Error("vehicle deployment requires a character session snapshot");
  }
  const assets = sessionParticipant.equipmentAssets;
  if (!assets) {
    throw new Error("encounter has no frozen Equipment asset snapshot");
  }
  if (assets.filter((asset) => asset.id === event.assetId).length !== 1) {
    throw new Error(
      "vehicle asset is missing or duplicated in the session snapshot",
    );
  }

  const group = getAlternateVehicleGroup(assets, event.assetId);
  if (!group) {
    throw new Error(
      "vehicle does not belong to a valid Alternate Vehicles group",
    );
  }
  const vehicle = group.vehicles.find((asset) => asset.id === event.assetId);
  if (
    !vehicle ||
    vehicle.kind !== "equipment" ||
    vehicle.profile?.kind !== "vehicle"
  ) {
    throw new Error("selected asset is not a valid Equipment vehicle");
  }
  for (const groupVehicle of group.vehicles) {
    const violations = getCharacterAssetOperationalProfileViolations(
      groupVehicle,
      "asset",
    );
    if (violations.some((violation) => violation.severity === "error")) {
      throw new Error(
        "Alternate Vehicles group contains an invalid vehicle profile",
      );
    }
  }

  const alreadyOnHand =
    sessionParticipant.onHandAssetIds?.includes(vehicle.id) ?? false;
  const onHand = alreadyOnHand
    ? { session, spentHeroPoint: false }
    : (() => {
        const execution = executeEquipmentOnHand(
          session,
          assets,
          { participantId: event.participantId, assetId: vehicle.id },
          "approved",
        );
        return { session: execution.session, spentHeroPoint: true };
      })();

  const attachment = attachVehicleToEncounterParticipant(encounter, {
    participantId: event.participantId,
    vehicleAssetId: vehicle.id,
    vehicleLabel: vehicle.name,
    vehicleProfile: vehicle.profile,
  });
  if (!attachment.changed) {
    throw new Error("vehicle deployment did not change the attachment");
  }

  return {
    encounter: attachment.state,
    session: onHand.session,
    spentHeroPoint: onHand.spentHeroPoint,
  };
}
