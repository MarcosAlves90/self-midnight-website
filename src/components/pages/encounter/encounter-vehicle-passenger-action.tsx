"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useState } from "react";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import {
  getEncounterVehiclePosition,
  getVehiclePassengerParticipantIds,
  isValidEncounterPosition,
} from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { Button } from "@/components/ui/button";
import { getEncounterActorParticipantId } from "./encounter-ui";

export interface EncounterVehiclePassengerActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
  isAdministrator: boolean;
  isExecuting?: boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
}

export function EncounterVehiclePassengerAction({
  encounter,
  currentUserId,
  isAdministrator,
  isExecuting = false,
  onApplyEvent,
}: EncounterVehiclePassengerActionProps) {
  const state = encounter.state;
  const passengerId = isAdministrator
    ? state.activeParticipantId
    : getEncounterActorParticipantId(state, currentUserId);
  const passenger = passengerId ? state.participants[passengerId] : undefined;
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const canSpendMove =
    state.started &&
    passengerId !== null &&
    (state.actionsByParticipant[passengerId]?.move ?? 0) > 0;

  if (
    passengerId === null ||
    !passenger ||
    passenger.kind === "object" ||
    passenger.characterId === undefined
  ) {
    return (
      <section className="space-y-2 rounded-lg border border-slate-700 bg-slate-900/60 p-3">
        <h3 className="font-medium">Passageiros</h3>
        <p className="text-sm text-muted-foreground">
          Um personagem precisa estar no turno ativo para embarcar ou
          desembarcar.
        </p>
      </section>
    );
  }

  const currentVehicle = passenger.ridingVehicleParticipantId
    ? state.participants[passenger.ridingVehicleParticipantId]
    : undefined;
  if (passenger.ridingVehicleParticipantId !== undefined) {
    return (
      <section className="space-y-3 rounded-lg border border-slate-700 bg-slate-900/60 p-3">
        <div>
          <h3 className="font-medium">Passageiros</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {passenger.label} está a bordo de{" "}
            {currentVehicle?.vehicleLabel ??
              currentVehicle?.label ??
              "um veículo"}
            .
            {passenger.position &&
              ` Posição atual ${passenger.position.x}, ${passenger.position.y}.`}
          </p>
        </div>
        {!canSpendMove && (
          <p role="status" className="text-xs text-amber-300">
            É necessária uma ação de movimento disponível no turno ativo.
          </p>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={isExecuting || !canSpendMove}
          onClick={() =>
            void onApplyEvent({ type: "leave-vehicle", passengerId })
          }
        >
          Desembarcar · ação de movimento
        </Button>
      </section>
    );
  }

  const nearbyVehicles = Object.values(state.participants).filter((vehicle) => {
    if (
      vehicle.id === passenger.id ||
      vehicle.kind === "object" ||
      vehicle.characterId === undefined ||
      vehicle.vehicleAssetId === undefined ||
      vehicle.vehicleProfile?.kind !== "vehicle"
    ) {
      return false;
    }
    const position = getEncounterVehiclePosition(vehicle);
    return (
      position !== undefined &&
      isValidEncounterPosition(passenger.position) &&
      position.x === passenger.position.x &&
      position.y === passenger.position.y
    );
  });
  const boardableVehicles = nearbyVehicles.filter((vehicle) => {
    const capacity = vehicle.vehicleProfile?.passengerCapacity;
    return (
      typeof capacity === "number" &&
      Number.isSafeInteger(capacity) &&
      capacity >= 0 &&
      getVehiclePassengerParticipantIds(state.participants, vehicle.id).length <
        capacity
    );
  });
  const unknownCapacityCount = nearbyVehicles.filter(
    (vehicle) => vehicle.vehicleProfile?.passengerCapacity === undefined,
  ).length;
  const resolvedVehicleId = boardableVehicles.some(
    (vehicle) => vehicle.id === selectedVehicleId,
  )
    ? selectedVehicleId
    : (boardableVehicles[0]?.id ?? "");

  return (
    <section className="space-y-3 rounded-lg border border-slate-700 bg-slate-900/60 p-3">
      <div>
        <h3 className="font-medium">Passageiros</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {passenger.label} precisa estar na mesma posição do veículo. A
          capacidade cadastrada considera passageiros além do operador.
        </p>
      </div>
      {boardableVehicles.length > 0 ? (
        <div className="space-y-2">
          <label
            htmlFor="vehicle-passenger-target"
            className="text-sm font-medium"
          >
            Veículo disponível
          </label>
          <NativeSelect
            id="vehicle-passenger-target"
            value={resolvedVehicleId}
            onChange={(event) => setSelectedVehicleId(event.target.value)}
            disabled={isExecuting}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            {boardableVehicles.map((vehicle) => {
              const capacity = vehicle.vehicleProfile?.passengerCapacity ?? 0;
              const passengerCount = getVehiclePassengerParticipantIds(
                state.participants,
                vehicle.id,
              ).length;
              return (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.vehicleLabel ?? vehicle.label} · {passengerCount}/
                  {capacity} passageiros
                </option>
              );
            })}
          </NativeSelect>
          {!canSpendMove && (
            <p role="status" className="text-xs text-amber-300">
              É necessária uma ação de movimento disponível no turno ativo.
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={isExecuting || !canSpendMove || !resolvedVehicleId}
            onClick={() =>
              void onApplyEvent({
                type: "board-vehicle",
                passengerId,
                vehicleParticipantId: resolvedVehicleId,
              })
            }
          >
            Embarcar · ação de movimento
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nenhum veículo com vaga está na mesma posição.
        </p>
      )}
      {unknownCapacityCount > 0 && (
        <p role="status" className="text-xs text-amber-300">
          {unknownCapacityCount === 1
            ? "A capacidade de passageiros de um veículo próximo não foi informada; embarque indisponível."
            : "Há veículos próximos sem capacidade de passageiros informada; embarque indisponível."}
        </p>
      )}
    </section>
  );
}
