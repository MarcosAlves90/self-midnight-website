"use client";

import { getEffectiveVehicleMovements } from "@/modules/character-assets/domain/vehicle-construction";

import { NativeSelect } from "@/components/ui/native-select";
import { useMemo, useState, type FormEvent } from "react";
import type {
  EncounterEventCommand,
  EncounterVehicleControlMode,
} from "@/modules/encounter-state";
import { getEncounterActorParticipantId } from "./encounter-ui";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import {
  hasRemoteControlVehicleFeature,
  type EquipmentVehicleMovementMode,
} from "@/modules/character-assets";
import {
  VEHICLE_MANEUVER_DEFINITIONS,
  getVehicleManeuverDefinition,
  getVehicleMovementDistanceFeet as getCanonicalVehicleMovementDistanceFeet,
  type VehicleManeuverId,
} from "@/modules/encounter-state";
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
  const modes = useMemo(() => getEffectiveVehicleMovements(profile), [profile]);
  const vehicleOrigin =
    participant?.vehicleControlMode === "remote"
      ? participant.vehiclePosition
      : participant?.position;
  const vehicleFormSource = JSON.stringify([
    participant?.id ?? null,
    participant?.vehicleControlMode ?? "attached",
    vehicleOrigin?.x ?? null,
    vehicleOrigin?.y ?? null,
  ]);
  const [mode, setMode] = useState<EquipmentVehicleMovementMode>(
    modes[0]?.mode ?? "ground",
  );
  const [controlMode, setControlMode] = useState<EncounterVehicleControlMode>(
    participant?.vehicleControlMode ?? "attached",
  );
  const [maneuverId, setManeuverId] = useState<VehicleManeuverId | "normal">(
    "normal",
  );
  const [x, setX] = useState(String(vehicleOrigin?.x ?? ""));
  const [y, setY] = useState(String(vehicleOrigin?.y ?? ""));
  const [synchronizedVehicleFormSource, setSynchronizedVehicleFormSource] =
    useState(vehicleFormSource);
  const [validationError, setValidationError] = useState<string | null>(null);
  if (synchronizedVehicleFormSource !== vehicleFormSource) {
    setSynchronizedVehicleFormSource(vehicleFormSource);
    setControlMode(participant?.vehicleControlMode ?? "attached");
    setX(String(vehicleOrigin?.x ?? ""));
    setY(String(vehicleOrigin?.y ?? ""));
  }
  const canUseRemoteControl =
    profile?.kind === "vehicle" && hasRemoteControlVehicleFeature(profile);
  const vehicleIsCoLocated =
    participant?.vehiclePosition !== undefined &&
    participant.position?.x === participant.vehiclePosition.x &&
    participant.position?.y === participant.vehiclePosition.y;
  const canAttach =
    participant?.vehicleControlMode !== "remote" ||
    controlMode !== "attached" ||
    vehicleIsCoLocated;

  const selectedMovement = modes.find((candidate) => candidate.mode === mode);
  const selectedDistance = selectedMovement
    ? getCanonicalVehicleMovementDistanceFeet(selectedMovement.rank)
    : null;
  const selectedManeuver =
    maneuverId === "normal"
      ? undefined
      : getVehicleManeuverDefinition(maneuverId);
  const canResolveManeuver =
    (participant?.vehicleOperator?.skill.value ?? 0) > 0;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!resolvedParticipantId || !selectedMovement) {
      setValidationError(
        "Selecione um participante com veículo e modo disponíveis.",
      );
      return;
    }
    if (controlMode === "remote" && !canUseRemoteControl) {
      setValidationError("O veículo não possui a feature Remote Control.");
      return;
    }
    if (!canAttach) {
      setValidationError(
        "Retorne o veículo à posição do personagem antes de anexá-lo.",
      );
      return;
    }
    const parsedX = parseCoordinate(x);
    const parsedY = parseCoordinate(y);
    if (parsedX === null || parsedY === null) {
      setValidationError(
        "Informe coordenadas inteiras e seguras para o destino.",
      );
      return;
    }
    setValidationError(null);
    void onApplyEvent(
      maneuverId === "normal"
        ? {
            type: "move-vehicle",
            participantId: resolvedParticipantId,
            mode,
            controlMode,
            position: { x: parsedX, y: parsedY },
          }
        : {
            type: "vehicle-maneuver",
            participantId: resolvedParticipantId,
            mode,
            maneuverId,
            controlMode,
            position: { x: parsedX, y: parsedY },
          },
    );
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
          {participant.vehicleLabel ?? participant.label} ·{" "}
          {participant.vehicleControlMode === "remote"
            ? "veículo remoto"
            : "veículo anexado ao personagem"}
          {vehicleOrigin
            ? ` · posição atual ${vehicleOrigin.x}, ${vehicleOrigin.y}`
            : ""}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="vehicle-control-mode">Controle do veículo</Label>
        <NativeSelect
          id="vehicle-control-mode"
          value={controlMode}
          onChange={(event) =>
            setControlMode(event.target.value as EncounterVehicleControlMode)
          }
          disabled={isExecuting}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          {!participant.remoteCampaignVehicle && (
            <option value="attached">Anexado ao personagem</option>
          )}
          {canUseRemoteControl && (
            <option value="remote">Remoto · Remote Control</option>
          )}
        </NativeSelect>
        {canUseRemoteControl && (
          <p className="text-xs text-muted-foreground">
            A regra usa transmissor e dispositivo de controle, consome a mesma
            ação de movimento e não define alcance numérico.
          </p>
        )}
        {!canAttach && (
          <p role="status" className="text-xs text-amber-300">
            O veículo está separado; mova-o até a posição do personagem antes de
            anexá-lo.
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="vehicle-move-mode">Modo de movimento</Label>
        <NativeSelect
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
        </NativeSelect>
        <p className="text-xs text-muted-foreground">
          Velocidade disponível: {selectedDistance ?? "—"} pés por ação de
          movimento.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="vehicle-maneuver-id">Operação</Label>
        <NativeSelect
          id="vehicle-maneuver-id"
          value={maneuverId}
          onChange={(event) =>
            setManeuverId(event.target.value as VehicleManeuverId | "normal")
          }
          disabled={isExecuting || modes.length === 0}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="normal">Movimento normal · sem teste</option>
          {VEHICLE_MANEUVER_DEFINITIONS.map((definition) => (
            <option
              key={definition.id}
              value={definition.id}
              disabled={!canResolveManeuver}
            >
              {definition.label} · CD {definition.difficultyClass}
            </option>
          ))}
        </NativeSelect>
        {selectedManeuver && (
          <p className="text-xs text-muted-foreground">
            Teste canônico de Veículos contra CD{" "}
            {selectedManeuver.difficultyClass}. Uma falha consome a ação e
            mantém a posição.
          </p>
        )}
        {!canResolveManeuver && (
          <p className="text-xs text-amber-300">
            Esta ficha não possui graduação treinada em Veículos; movimento
            normal continua disponível.
          </p>
        )}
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

      {encounter.state.lastVehicleManeuver?.participantId ===
        resolvedParticipantId && (
        <p
          role="status"
          className="rounded-md border border-slate-700 bg-slate-900/70 px-3 py-2 text-xs text-slate-200"
        >
          Última manobra:{" "}
          {encounter.state.lastVehicleManeuver.outcome === "success"
            ? "sucesso"
            : "falha"}{" "}
          {encounter.state.lastVehicleManeuver.check ? (
            <>
              · d20 {encounter.state.lastVehicleManeuver.check.request.d20} +{" "}
              {encounter.state.lastVehicleManeuver.check.modifierTotal} ={" "}
              {encounter.state.lastVehicleManeuver.check.total}
            </>
          ) : (
            <>
              · Falha automática: habilidade{" "}
              {
                encounter.state.lastVehicleManeuver.automaticFailure
                  .requiredAbilityId
              }{" "}
              ausente
            </>
          )}
          {encounter.state.lastVehicleManeuver.moved
            ? " · posição atualizada"
            : " · posição mantida"}
        </p>
      )}

      <Button
        type="submit"
        disabled={isExecuting || modes.length === 0 || !canAttach}
      >
        {isExecuting
          ? maneuverId === "normal"
            ? "Movendo…"
            : "Resolvendo manobra…"
          : maneuverId === "normal"
            ? "Mover veículo"
            : "Executar manobra"}
      </Button>
    </form>
  );
}
