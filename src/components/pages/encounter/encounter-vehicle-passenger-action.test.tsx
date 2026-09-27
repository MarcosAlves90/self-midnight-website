import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
  type EncounterParticipant,
} from "@/modules/encounter-state";
import type { EquipmentVehicleProfile } from "@/modules/character-assets";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterVehiclePassengerAction } from "./encounter-vehicle-passenger-action";

const vehicleProfile: EquipmentVehicleProfile = {
  kind: "vehicle",
  size: "medium",
  strength: 0,
  speed: [{ mode: "ground", effectId: "speed", rank: 2 }],
  defense: 0,
  toughness: 5,
  passengerCapacity: 1,
};

function activePassengerEncounter(): EncounterDocument {
  let state = createEncounterState("passenger-ui");
  const participants: EncounterParticipant[] = [
    {
      id: "driver",
      userId: "driver-user",
      characterId: "driver-character",
      label: "Condutor",
      initiative: 10,
      position: { x: 0, y: 0 },
      vehicleAssetId: "vehicle-asset",
      vehicleLabel: "Carro de fuga",
      vehicleProfile,
    },
    {
      id: "rider",
      userId: "rider-user",
      characterId: "rider-character",
      label: "Passageiro",
      initiative: 20,
      position: { x: 0, y: 0 },
    },
  ];
  for (const participant of participants) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant,
    }).state;
  }
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  return { state } as EncounterDocument;
}

describe("EncounterVehiclePassengerAction", () => {
  it("offers a nearby vehicle with its manually configured capacity", () => {
    const onApplyEvent = vi.fn(async () => undefined);
    const markup = renderToStaticMarkup(
      createElement(EncounterVehiclePassengerAction, {
        encounter: activePassengerEncounter(),
        currentUserId: "rider-user",
        isAdministrator: false,
        onApplyEvent,
      }),
    );

    expect(markup).toContain("Passageiro precisa estar na mesma posição");
    expect(markup).toContain("Carro de fuga · 0/1 passageiros");
    expect(markup).toContain("Embarcar · ação de movimento");
    expect(markup).toContain('value="driver"');
    expect(onApplyEvent).not.toHaveBeenCalled();
  });

  it("shows a separate disembark action for a participant already aboard", () => {
    let state = activePassengerEncounter().state;
    state = applyEncounterEvent(state, {
      type: "board-vehicle",
      passengerId: "rider",
      vehicleParticipantId: "driver",
    }).state;
    state = {
      ...state,
      actionsByParticipant: {
        ...state.actionsByParticipant,
        rider: { ...state.actionsByParticipant.rider!, move: 1 },
      },
    };
    const markup = renderToStaticMarkup(
      createElement(EncounterVehiclePassengerAction, {
        encounter: { state } as EncounterDocument,
        currentUserId: "rider-user",
        isAdministrator: false,
        onApplyEvent: async () => undefined,
      }),
    );

    expect(markup).toContain("Passageiro está a bordo de Carro de fuga");
    expect(markup).toContain("Desembarcar · ação de movimento");
    expect(markup).not.toContain("Embarcar · ação de movimento");
  });
});
