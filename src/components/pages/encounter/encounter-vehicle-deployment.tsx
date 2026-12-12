"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { isLocalMode } from "@/lib/runtime-mode";
import { resolveTabletopGmAlternateVehicleSheet } from "@/lib/tabletop-account-client";
import {
  getAlternateVehicleGroup,
  getCharacterAssetOperationalProfileViolations,
  type CharacterAsset,
} from "@/modules/character-assets";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { Button } from "@/components/ui/button";
import { canPlayEncounterParticipant } from "./encounter-ui";

export interface EncounterAlternateVehicleDeploymentCandidate {
  participantId: string;
  participantLabel: string;
  currentVehicleAssetId?: string;
  currentVehicleLabel?: string;
  heroPoints: number;
  onHandAssetIds: readonly string[];
  vehicles: readonly CharacterAsset[];
}

export function getEncounterAlternateVehicleDeploymentCandidates(
  encounter: EncounterDocument,
  currentUserId: string,
  isAdministrator: boolean,
  scopedParticipantId?: string,
): EncounterAlternateVehicleDeploymentCandidate[] {
  return Object.values(encounter.state.participants).flatMap((participant) => {
    if (
      participant.characterId === undefined ||
      (scopedParticipantId !== undefined
        ? participant.id !== scopedParticipantId
        : !canPlayEncounterParticipant(participant, currentUserId, isAdministrator && (encounter.tabletop === true || encounter.adminId === currentUserId)))
    ) {
      return [];
    }

    const sessionParticipant = encounter.session?.participants[participant.id];
    if (!sessionParticipant || sessionParticipant.kind === "object") return [];

    const assets = sessionParticipant.equipmentAssets ?? [];
    const vehiclesById = new Map<string, CharacterAsset>();
    for (const asset of assets) {
      const group = getAlternateVehicleGroup(assets, asset.id);
      if (!group) continue;
      if (
        group.vehicles.some((vehicle) =>
          getCharacterAssetOperationalProfileViolations(vehicle, "asset").some(
            (violation) => violation.severity === "error",
          ),
        )
      ) {
        continue;
      }
      for (const vehicle of group.vehicles)
        vehiclesById.set(vehicle.id, vehicle);
    }

    const vehicles = [...vehiclesById.values()];
    if (
      vehicles.every((vehicle) => vehicle.id === participant.vehicleAssetId)
    ) {
      return [];
    }

    return [
      {
        participantId: participant.id,
        participantLabel: participant.label,
        ...(participant.vehicleAssetId === undefined
          ? {}
          : { currentVehicleAssetId: participant.vehicleAssetId }),
        ...(participant.vehicleLabel === undefined
          ? {}
          : { currentVehicleLabel: participant.vehicleLabel }),
        heroPoints: sessionParticipant.heroPoints,
        onHandAssetIds: sessionParticipant.onHandAssetIds ?? [],
        vehicles,
      },
    ];
  });
}

export interface EncounterVehicleDeploymentProps {
  encounter: EncounterDocument;
  currentUserId: string;
  isAdministrator: boolean;
  preferredParticipantId?: string | null;
  scopedParticipantId?: string;
  isExecuting?: boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
}

export function EncounterVehicleDeployment({
  encounter,
  currentUserId,
  isAdministrator,
  preferredParticipantId,
  scopedParticipantId,
  isExecuting = false,
  onApplyEvent,
}: EncounterVehicleDeploymentProps) {
  const scope = !isLocalMode && encounter.tabletop && encounter.state.started &&
    isAdministrator && scopedParticipantId ? JSON.stringify([encounter.id, encounter.version, currentUserId, scopedParticipantId]) : null;
  const [approved, setApproved] = useState<string>();
  useEffect(() => {
    if (!scope || !scopedParticipantId) return;
    const controller = new AbortController();
    void resolveTabletopGmAlternateVehicleSheet(encounter.id, scopedParticipantId, encounter.version, controller.signal).then(
      (id) => { if (!controller.signal.aborted) setApproved(id === scopedParticipantId ? scope : undefined); },
      () => { if (!controller.signal.aborted) setApproved(undefined); },
    );
    return () => controller.abort();
  }, [scope, scopedParticipantId, encounter.id, encounter.version]);
  const candidates = useMemo(
    () =>
      scopedParticipantId !== undefined && (!scope || approved !== scope) ? [] :
        getEncounterAlternateVehicleDeploymentCandidates(encounter, currentUserId, isAdministrator, scopedParticipantId),
    [encounter, currentUserId, isAdministrator, scopedParticipantId, approved, scope],
  );
  const [participantId, setParticipantId] = useState<string | null>(null);
  const [vehicleAssetId, setVehicleAssetId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const candidate =
    candidates.find((entry) => entry.participantId === participantId) ??
    candidates.find(
      (entry) => entry.participantId === preferredParticipantId,
    ) ??
    candidates[0];
  const choices = candidate
    ? candidate.vehicles.filter(
        (vehicle) => vehicle.id !== candidate.currentVehicleAssetId,
      )
    : [];
  const selectedVehicle =
    choices.find((vehicle) => vehicle.id === vehicleAssetId) ?? choices[0];
  const isOnHand = selectedVehicle
    ? candidate?.onHandAssetIds.includes(selectedVehicle.id) === true
    : false;
  const canDeploy =
    candidate !== undefined &&
    selectedVehicle !== undefined &&
    (isOnHand || candidate.heroPoints > 0);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!candidate || !selectedVehicle || !canDeploy || isExecuting) return;
    setError(null);
    void onApplyEvent({
      type: "deploy-alternate-vehicle",
      participantId: candidate.participantId,
      assetId: selectedVehicle.id,
      ...(scopedParticipantId ? { expectedVersion: encounter.version } : {}),
    }).catch((cause: unknown) => {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível chamar o veículo.",
      );
    });
  };

  if (candidates.length === 0 || !candidate || !selectedVehicle) return null;

  return (
    <form
      className="space-y-4 rounded-lg border border-slate-700 bg-slate-900/50 p-3"
      onSubmit={submit}
    >
      <div>
        <h3 className="font-medium">Chamar veículo alternativo</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          O veículo fica pronto para esta cena. A chamada não consome uma ação.
        </p>
      </div>

      {candidates.length > 1 && (
        <label className="block space-y-2 text-sm">
          <span>Personagem</span>
          <NativeSelect
            aria-label="Personagem do veículo"
            value={candidate.participantId}
            onChange={(event) => {
              setParticipantId(event.target.value);
              setVehicleAssetId(null);
              setError(null);
            }}
            disabled={isExecuting}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            {candidates.map((entry) => (
              <option key={entry.participantId} value={entry.participantId}>
                {entry.participantLabel}
              </option>
            ))}
          </NativeSelect>
        </label>
      )}

      <label className="block space-y-2 text-sm">
        <span>Veículo</span>
        <NativeSelect
          aria-label="Veículo alternativo"
          value={selectedVehicle.id}
          onChange={(event) => {
            setVehicleAssetId(event.target.value);
            setError(null);
          }}
          disabled={isExecuting}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          {choices.map((vehicle) => (
            <option key={vehicle.id} value={vehicle.id}>
              {vehicle.name}
            </option>
          ))}
        </NativeSelect>
      </label>

      <p className="text-xs text-slate-300">
        {candidate.currentVehicleLabel
          ? `Em uso: ${candidate.currentVehicleLabel}. `
          : "Nenhum veículo anexado. "}
        {isOnHand
          ? "Este veículo já está à mão nesta cena; a troca é gratuita."
          : `A chamada custa 1 ponto de Heroísmo. Disponíveis: ${candidate.heroPoints}.`}
      </p>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" disabled={isExecuting || !canDeploy}>
        {isExecuting
          ? "Chamando…"
          : isOnHand
            ? "Trocar para este veículo"
            : "Gastar 1 Hero Point e chamar"}
      </Button>
    </form>
  );
}
