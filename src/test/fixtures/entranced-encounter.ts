import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function createEntrancedVehicleFixture(conditionId: string) {
  const participantId = "owner-1";
  const setup = applyEncounterEvent(createEncounterState("encounter-1"), {
    type: "add-participant",
    participant: {
      id: participantId,
      userId: participantId,
      characterId: "hero-1",
      label: "Piloto",
      initiative: 10,
      position: { x: 0, y: 0 },
      vehicleAssetId: "vehicle-1",
      vehicleLabel: "Viatura",
      vehicleProfile: {
        kind: "vehicle",
        size: "medium",
        strength: 0,
        speed: [{ mode: "ground", effectId: "speed", rank: 5 }],
        defense: 0,
        toughness: 5,
      },
    },
  }).state;
  const state = applyEncounterEvent(setup, { type: "start-encounter" }).state;
  const ready = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId,
    kind: "character",
  }).state;
  const session = applySessionEvent(ready, {
    type: "apply-condition",
    condition: {
      id: "vehicle-trance",
      participantId,
      conditionId,
      label: "Em Transe",
      components: ["action"],
    },
  }).state;
  const document = {
    id: "encounter-1",
    adminId: "admin-1",
    title: "Piloto em transe",
    participantUserIds: [participantId],
    status: "active",
    state,
    session,
    version: 1,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  } satisfies EncounterDocument;
  return {
    document,
    participantId,
    spend: {
      type: "spend-action",
      participantId,
      actionType: "standard",
    } as const,
    drive: {
      type: "move-vehicle",
      participantId,
      mode: "ground",
      position: { x: 30, y: 0 },
    } as const,
    place: {
      type: "set-position",
      participantId,
      position: { x: 5, y: 0 },
    } as const,
    breakTrance: {
      type: "break-entrancement-threat",
      participantId,
      conditionInstanceId: "vehicle-trance",
    } as const,
  };
}
