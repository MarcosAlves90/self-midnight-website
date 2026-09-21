"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import {
  getEncounterActorParticipantId,
} from "./encounter-ui";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import type { EquipmentVehicleMovementMode } from "@/modules/character-assets";
import { getVehicleMovementDistanceFeet as getCanonicalVehicleMovementDistanceFeet } from "@/modules/encounter-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EncounterVehicleMoveActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
  participantId?: string | null;
  isExecuting?: boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
}

const MODE_LABELS: Record<EquipmentVehicleMovementMode, string> = {
  ground: "Solo",
  water: "Água",
  air: "Ar",
  space: "Espaço",
  special: "Especial",
};

function parseCoordinate(value: string): number | null {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function EncounterVehicleMoveAction({
  encounter,
  currentUserId,
  participantId,
  isExecuting = false,
  onApplyEvent,
}: EncounterVehicleMoveActionProps) {
  const resolvedParticipantId =
    participantId ??
    getEncounterActorParticipantId(encounter.state, currentUserId);
  const participant = resolvedParticipantId
    ? encounter.state.participants[resolvedParticipantId]
    : undefined;
  const profile = participant?.vehicleProfile;
  const modes = useMemo(() => profile?.speed ?? [], [profile]);
  const [mode, setMode] = useState<EquipmentVehicleMovementMode>(
    modes[0]?.mode ?? "ground",
  );
  const [x, setX] = useState(String(participant?.position?.x ?? ""));
  const [y, setY] = useState(String(participant?.position?.y ?? ""));
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setMode(modes[0]?.mode ?? "ground");
    setX(String(participant?.position?.x ?? ""));
    setY(String(participant?.position?.y ?? ""));
    setValidationError(null);
  }, [modes, participant?.position?.x, participant?.position?.y]);

  const selectedMovement = modes.find((candidate) => candidate.mode === mode);
  const selectedDistance = selectedMovement
    ? getCanonicalVehicleMovementDistanceFeet(selectedMovement.rank)
    : null;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!resolvedParticipantId || !selectedMovement) {
      setValidationError("Selecione um participante com veículo e modo disponíveis.");
      return;
    }
    const parsedX = parseCoordinate(x);
    const parsedY = parseCoordinate(y);
    if (parsedX === null || parsedY === null) {
      setValidationError("Informe coordenadas inteiras e seguras para o destino.");
      return;
    }
    setValidationError(null);
    void onApplyEvent({
      type: "move-vehicle",
      participantId: resolvedParticipantId,
      mode,
      position: { x: parsedX, y: parsedY },
    });
  };

  if (!participant || profile?.kind !== "vehicle") {
    return (
      <p className="rounded-md border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm text-slate-300">
        Selecione o participante ativo com um veículo anexado.
      </p>
    );
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <div>
        <h3 className="font-medium">Mover veículo</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {participant.vehicleLabel ?? participant.label} · a posição do
          participante é movida pelo evento autorizado do encontro.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="vehicle-move-mode">Modo de movimento</Label>
        <select
          id="vehicle-move-mode"
          value={mode}
          onChange={(event) =>
            setMode(event.target.value as EquipmentVehicleMovementMode)
          }
          disabled={isExecuting || modes.length === 0}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          {modes.map((movement) => (
            <option key={movement.mode} value={movement.mode}>
              {MODE_LABELS[movement.mode]} · rank {movement.rank}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted-foreground">
          Velocidade disponível: {selectedDistance ?? "—"} pés por ação de
          movimento.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="vehicle-move-x">Destino X (pés)</Label>
          <Input
            id="vehicle-move-x"
            type="number"
            step="1"
            value={x}
            onChange={(event) => setX(event.target.value)}
            disabled={isExecuting}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="vehicle-move-y">Destino Y (pés)</Label>
          <Input
            id="vehicle-move-y"
            type="number"
            step="1"
            value={y}
            onChange={(event) => setY(event.target.value)}
            disabled={isExecuting}
          />
        </div>
      </div>

      {validationError && (
        <p role="alert" className="text-sm text-destructive">
          {validationError}
        </p>
      )}

      <Button type="submit" disabled={isExecuting || modes.length === 0}>
        {isExecuting ? "Movendo…" : "Mover veículo"}
      </Button>
    </form>
  );
}
