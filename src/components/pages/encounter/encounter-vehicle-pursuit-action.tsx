"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  getActiveEncounterParticipantIdForUser,
  type EncounterEventCommand,
  type EncounterParticipant,
} from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export interface EncounterVehiclePursuitActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
  isAdministrator: boolean;
  isExecuting?: boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
}

function hasTrainedVehicleOperator(
  participant: EncounterParticipant | undefined,
): participant is EncounterParticipant & {
  vehicleOperator: NonNullable<EncounterParticipant["vehicleOperator"]>;
} {
  return (
    participant !== undefined &&
    participant.kind !== "object" &&
    participant.characterId !== undefined &&
    participant.vehicleAssetId !== undefined &&
    participant.vehicleProfile?.kind === "vehicle" &&
    participant.vehicleOperator?.skill.id === "VEICULOS" &&
    participant.vehicleOperator.skill.attribute === "DES" &&
    participant.vehicleOperator.attribute.id === "DES" &&
    participant.vehicleOperator.skill.onlyTrained === true &&
    typeof participant.vehicleOperator.skill.value === "number" &&
    participant.vehicleOperator.skill.value > 0
  );
}

function formatCheck(
  check: NonNullable<
    EncounterDocument["state"]["lastVehiclePursuit"]
  >["pursuer"],
): string {
  if (check.kind === "automatic-failure") {
    return `${check.participantLabel} · ${check.vehicleLabel}: falha automática (${check.requiredAbilityId} ausente)`;
  }
  if (check.kind === "not-rolled") {
    return `${check.participantLabel} · ${check.vehicleLabel}: sem rolagem`;
  }
  return `${check.participantLabel} · ${check.vehicleLabel}: d20 ${check.d20} + ${check.modifierTotal} = ${check.total}`;
}

export function EncounterVehiclePursuitAction({
  encounter,
  currentUserId,
  isAdministrator,
  isExecuting = false,
  onApplyEvent,
}: EncounterVehiclePursuitActionProps) {
  const { state } = encounter;
  const activeId = isAdministrator
    ? state.activeParticipantId
    : getActiveEncounterParticipantIdForUser(state, currentUserId);
  const pursuer = activeId ? state.participants[activeId] : undefined;
  const canPursue = hasTrainedVehicleOperator(pursuer);
  const targets = canPursue
    ? Object.values(state.participants).filter(
        (participant) =>
          participant.id !== pursuer.id &&
          participant.vehicleAssetId !== pursuer.vehicleAssetId &&
          hasTrainedVehicleOperator(participant),
      )
    : [];
  const [pursuedId, setPursuedId] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const moveActions = activeId
    ? (state.actionsByParticipant[activeId]?.move ?? 0)
    : 0;
  const canResolve =
    encounter.status === "active" &&
    state.started &&
    canPursue &&
    targets.some((target) => target.id === pursuedId) &&
    moveActions > 0;
  const lastPursuit = state.lastVehiclePursuit;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeId || !targets.some((target) => target.id === pursuedId)) {
      setValidationError("Selecione um motorista com veículo para perseguir.");
      return;
    }
    if (moveActions === 0) {
      setValidationError("A ação de movimento do perseguidor já foi usada.");
      return;
    }
    setValidationError(null);
    void onApplyEvent({
      type: "resolve-vehicle-pursuit",
      pursuerParticipantId: activeId,
      pursuedParticipantId: pursuedId,
    });
  };

  return (
    <section className="space-y-3 rounded-md border border-slate-700 bg-slate-900/60 p-4">
      <div>
        <h3 className="font-medium">Perseguição de veículo</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Resolva a disputa como Vehicles vs. Vehicles. No Midnight, a tentativa
          usa a ação de movimento do motorista ativo.
        </p>
      </div>

      {canPursue ? (
        <form className="space-y-3" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="vehicle-pursuit-target">Motorista em fuga</Label>
            <NativeSelect
              id="vehicle-pursuit-target"
              value={pursuedId}
              onChange={(event) => setPursuedId(event.target.value)}
              disabled={isExecuting || targets.length === 0}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">Selecione um motorista</option>
              {targets.map((target) => (
                <option key={target.id} value={target.id}>
                  {target.label} · {target.vehicleLabel ?? target.label}
                </option>
              ))}
            </NativeSelect>
          </div>

          {targets.length === 0 && (
            <p className="text-xs text-amber-300">
              Não há outro motorista treinado em Veículos com veículo anexado.
            </p>
          )}
          {moveActions === 0 && (
            <p className="text-xs text-amber-300">
              A ação de movimento do motorista ativo já foi usada.
            </p>
          )}
          {validationError && (
            <p role="alert" className="text-sm text-destructive">
              {validationError}
            </p>
          )}

          <Button type="submit" disabled={isExecuting || !canResolve}>
            {isExecuting ? "Resolvendo perseguição…" : "Iniciar perseguição"}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-amber-300">
          O motorista ativo precisa de um veículo anexado e graduação treinada
          em Veículos para iniciar uma perseguição.
        </p>
      )}

      {lastPursuit && (
        <div
          role="status"
          aria-live="polite"
          className="space-y-1 rounded-md border border-slate-700 bg-slate-950/70 px-3 py-2 text-xs text-slate-200"
        >
          <p className="font-medium">
            {lastPursuit.outcome === "unresolved"
              ? "Perseguição não resolvida: ambos os motoristas falharam automaticamente."
              : lastPursuit.outcome === "caught"
                ? `${lastPursuit.pursued.vehicleLabel} foi alcançado.`
                : `${lastPursuit.pursued.vehicleLabel} escapou.`}
          </p>
          <p>{formatCheck(lastPursuit.pursuer)}</p>
          <p>{formatCheck(lastPursuit.pursued)}</p>
          {lastPursuit.tieBreak && (
            <p>
              Desempate canônico: d20 {lastPursuit.tieBreak.d20}; vence o lado
              {lastPursuit.tieBreak.winner === "pursuer"
                ? " perseguidor."
                : " em fuga."}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
