"use client";

import { useRef, useState } from "react";
import type { EquipmentRepairAttemptSummary } from "@/modules/equipment-repair/application/attempt-equipment-repair";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import { getReadySessionRepairTool, getSessionEquipmentCapability, getSessionEquipmentAvailability } from "@/modules/character-assets/domain/session-equipment";
import type { CharacterAsset } from "@/modules/character-assets";
import type { EquipmentLifecycleEntry } from "@/modules/equipment-lifecycle";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterEquipmentRepair } from "./encounter-equipment-repair";
import { EncounterVehicleCollision } from "./encounter-vehicle-collision";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export interface EncounterEquipmentLifecycleProps {
  encounter: EncounterDocument;
  isApplying?: boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
  onRepairAttempt?: (event: EncounterEventCommand) => Promise<EncounterDocument | undefined>;
}

interface EquipmentLifecycleRow {
  participantId: string;
  participantLabel: string;
  asset: CharacterAsset;
  entry?: EquipmentLifecycleEntry;
}

function getEquipmentRows(
  encounter: EncounterDocument,
): EquipmentLifecycleRow[] {
  return Object.entries(encounter.session?.participants ?? {}).flatMap(
    ([participantId, participant]) => {
      const lifecycleEntries =
        encounter.session?.equipmentLifecycle?.[participantId]?.entries ?? [];
      const entriesByAssetId = new Map(
        lifecycleEntries.map((entry) => [entry.assetId, entry]),
      );
      return (participant.equipmentAssets ?? [])
        .filter((asset) => asset.kind === "equipment")
        .map((asset) => ({
          participantId,
          participantLabel:
            encounter.state.participants[participantId]?.label ?? participantId,
          asset,
          entry: entriesByAssetId.get(asset.id),
        }));
    },
  );
}

const TECHNOLOGY_SUCCESS = {
  skillId: "TECNOLOGIA",
  outcome: "success",
} as const;

export function EncounterEquipmentLifecycle({
  encounter,
  isApplying = false,
  onApplyEvent,
  onRepairAttempt,
}: EncounterEquipmentLifecycleProps) {
  const repairFeedback = useRef<HTMLParagraphElement>(null);
  const [repairResult, setRepairResult] = useState<{ encounterId: string; label: string; summary: EquipmentRepairAttemptSummary }>();
  const rows = getEquipmentRows(encounter);
  const hasTemporaryEquipment = !!encounter.session?.deviceProtectionLoans?.length || Object.values(encounter.session?.participants ?? {})
    .some((row) => !!row.onHandAssetIds?.length) || rows.some((row) => row.entry?.juryRigged?.status === "active");
  if (rows.length === 0 && !encounter.vehicleCollisionLedger && !hasTemporaryEquipment) return null;

  const apply = (event: EncounterEventCommand) => {
    if (isApplying) return;
    void onApplyEvent(event);
  };

  return (
    <section
      aria-label="Ciclo de vida de Equipment"
      className="mt-4 border-t border-slate-800 pt-4"
    >
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-200">
        Ciclo de vida de Equipment
      </p>
      <p className="mt-1 text-xs text-slate-300/80">
        Disponibilidade e dano dos itens nesta mesa. Role Tecnologia para testar um reparo ou registre um resultado já adjudicado pelo mestre.
      </p>
      <p ref={repairFeedback} role="status" tabIndex={-1} className="mt-2 text-xs text-amber-100">
        {repairResult?.encounterId === encounter.id && `${repairResult.label}: ${repairResult.summary.outcome === "success"
          ? "reparo bem-sucedido" : repairResult.summary.outcome === "automatic-failure"
            ? "falha automática" : "falha, dano mantido"} (CD ${repairResult.summary.difficulty}).`}
      </p>
      {hasTemporaryEquipment && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button type="button" size="sm" variant="outline" disabled={isApplying} className="mt-2">
              Encerrar disponibilidade da cena
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Encerrar os efeitos temporários dos equipamentos?</AlertDialogTitle>
              <AlertDialogDescription>
                Empréstimos, itens em mãos nesta cena e reparos improvisados são encerrados. O inventário e a iniciativa não mudam.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => apply({ type: "expire-scene-equipment", expectedVersion: encounter.version })}>
                Encerrar efeitos dos equipamentos
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      <EncounterVehicleCollision
        encounter={encounter}
        isApplying={isApplying}
        onApplyEvent={onApplyEvent}
      />
      <div className="mt-3 space-y-3">
        {rows.map((row) => {
          const entry = row.entry;
          const condition = entry?.condition ?? "intact";
          const damage = entry?.damage;
          const capability = getSessionEquipmentCapability(encounter.session, row.participantId, row.asset);
          const wearer = encounter.session?.participants[row.participantId];
          const gear = wearer?.sessionEquipment;
          const weapon = capability.status === "certified" && capability.kind === "damage";
          const shield = capability.status === "certified" && capability.kind === "active-defense";
          const tool = capability.status === "certified" && capability.kind === "repair-assistance";
          const readyRepairTool = getReadySessionRepairTool(encounter.session, row.participantId);
          const canAdjudicateDepletion = weapon && capability.tracksNarrativeDepletion;
          const explicitlyStowed = weapon && gear?.stowedWeaponIds?.includes(row.asset.id);
          const availability = encounter.session
            ? getSessionEquipmentAvailability(encounter.session, row.participantId, row.asset.id) : undefined;
          const ready = availability?.status === "ready" || (weapon && availability?.status === "on-hand");
          const depleted = weapon && gear?.depletedWeaponIds?.includes(row.asset.id);
          const usable = availability?.status !== "unavailable";
          const onHand = wearer?.onHandAssetIds?.includes(row.asset.id) === true;
          const canGrant = !onHand && !ready && !explicitlyStowed && usable && !depleted;
          return (
            <article
              key={`${row.participantId}:${row.asset.id}`}
              className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-100">
                    {row.asset.name}
                  </p>
                  <p className="truncate text-[11px] text-slate-400">
                    {row.participantLabel} · {condition}
                    {row.asset.alternateEquipment ? ` · ${row.asset.alternateEquipment.label}` : ""}
                    {entry?.juryRigged?.status === "active"
                      ? " · jury-rig ativo"
                      : entry?.juryRigged?.status === "expired"
                        ? " · jury-rig expirado"
                        : ""}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Feature perdida: {damage?.lostFeatureCount ?? 0} ·
                    penalidade circunstancial:{" "}
                    {damage?.circumstancePenalty ?? 0}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-slate-500">
                  {row.asset.id}
                </span>
              </div>
              {capability.status === "certified" ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <p className="text-xs">
                    {ready ? (weapon || shield || tool ? "Em uso" : "Vestida") : weapon && !explicitlyStowed ? "Não preparado" : "Guardado"}
                    {depleted ? " · sem munição" : ""}
                    {!usable ? " · indisponível" : ""}
                    {availability?.attackPenalty ? ` · ${availability.attackPenalty} no ataque` : ""}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isApplying || (!ready && !usable)}
                    onClick={() =>
                      apply({
                        type: "adjudicate-session-equipment",
                        expectedVersion: encounter.version,
                        participantId: row.participantId,
                        assetId: row.asset.id,
                        mode: ready ? "put-away" : "ready",
                      })
                    }
                  >
                    {ready
                      ? weapon
                        ? "Guardar arma"
                        : shield ? "Guardar escudo" : tool ? "Guardar ferramenta" : "Retirar armadura"
                      : weapon
                        ? "Preparar arma"
                        : shield ? "Preparar escudo" : tool ? "Preparar ferramenta" : "Vestir armadura"}
                  </Button>
                  {weapon && !row.asset.alternateEquipment && !ready && !explicitlyStowed && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isApplying}
                      onClick={() =>
                        apply({
                          type: "adjudicate-session-equipment",
                          expectedVersion: encounter.version,
                          participantId: row.participantId,
                          assetId: row.asset.id,
                          mode: "put-away",
                        })
                      }
                    >
                      Marcar como guardada
                    </Button>
                  )}
                  {canAdjudicateDepletion && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isApplying}
                      onClick={() =>
                        apply({
                          type: "adjudicate-session-equipment",
                          expectedVersion: encounter.version,
                          participantId: row.participantId,
                          assetId: row.asset.id,
                          mode: depleted ? "resupply" : "out-of-ammo",
                        })
                      }
                    >
                      {depleted
                        ? "Repor munição"
                        : "Adjudicar falta de munição"}
                    </Button>
                  )}
                </div>
              ) : !row.asset.profile ||
                row.asset.profile.kind === "weapon" ||
                row.asset.profile.kind === "armor" || row.asset.profile.kind === "tool" ? (
                <p className="mt-1 text-xs text-slate-400">
                  {capability.reason === "unverified-budget"
                    ? "Uso assistido pelo mestre: a Mesa não confirmou o orçamento de PE desta ficha."
                    : "Uso assistido pelo mestre: este perfil não concede efeito automático."}
                </p>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span>{onHand ? "Em mãos nesta cena" : "Adquirido na ficha"}</span>
                {canGrant && (
                  <Button type="button" size="sm" variant="outline"
                    disabled={isApplying || (wearer?.heroPoints ?? 0) < 1}
                    onClick={() => apply({
                      type: "adjudicate-equipment-on-hand", participantId: row.participantId,
                      assetId: row.asset.id, decision: "approved", expectedVersion: encounter.version,
                    })}>
                    Colocar em mãos (1 PH)
                  </Button>
                )}
              </div>
              {readyRepairTool && readyRepairTool.asset.id !== row.asset.id && !usable && (
                <p className="mt-2 text-xs text-slate-300">
                  Sem ferramentas apropriadas: {readyRepairTool.asset.name} pode reduzir a penalidade para {readyRepairTool.missingToolsPenalty},
                  se o mestre considerar que serve para este reparo.
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isApplying}
                  onClick={() =>
                    apply({
                      type: "damage-equipment",
                      participantId: row.participantId,
                      assetId: row.asset.id,
                      mode: "feature-loss",
                      source: "gm-adjudication",
                    })
                  }
                >
                  − Feature
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isApplying}
                  onClick={() =>
                    apply({
                      type: "damage-equipment",
                      participantId: row.participantId,
                      assetId: row.asset.id,
                      mode: "circumstance-penalty",
                      source: "gm-adjudication",
                    })
                  }
                >
                  − Circunstância
                </Button>
                {onRepairAttempt && row.entry?.condition === "damaged" && (
                  <EncounterEquipmentRepair entry={row.entry} label={row.asset.name} version={encounter.version}
                    inCombat={encounter.state.started} activeParticipantId={encounter.state.activeParticipantId ?? null}
                    hasTool={readyRepairTool !== undefined} disabled={isApplying} apply={onRepairAttempt}
                    focusFallback={() => repairFeedback.current?.focus({ preventScroll: true })}
                    onResult={(summary) => setRepairResult({ encounterId: encounter.id, label: row.asset.name, summary })} />
                )}
                {row.entry?.condition === "damaged" && (
                  <details className="basis-full text-xs">
                    <summary className="cursor-pointer">Registrar sucesso já adjudicado</summary>
                    <div className="mt-1 flex flex-wrap gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isApplying}
                  onClick={() =>
                    apply({
                      type: "repair-equipment",
                      participantId: row.participantId,
                      assetId: row.asset.id,
                      check: TECHNOLOGY_SUCCESS,
                      source: "technology-check",
                    })
                  }
                >
                  Confirmar reparo permanente
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isApplying}
                  onClick={() =>
                    apply({
                      type: "jury-rig-equipment",
                      participantId: row.participantId,
                      assetId: row.asset.id,
                      mode: "feature-loss",
                      check: TECHNOLOGY_SUCCESS,
                      source: "technology-check",
                    })
                  }
                >
                  Improvisar Feature
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isApplying}
                  onClick={() =>
                    apply({
                      type: "jury-rig-equipment",
                      participantId: row.participantId,
                      assetId: row.asset.id,
                      mode: "circumstance-penalty",
                      check: TECHNOLOGY_SUCCESS,
                      source: "technology-check",
                    })
                  }
                >
                  Improvisar Circunstância
                </Button>
                    </div>
                  </details>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isApplying}
                  onClick={() =>
                    apply({
                      type: "expire-jury-rigged-equipment",
                      participantId: row.participantId,
                      assetId: row.asset.id,
                      source: "scene-end",
                    })
                  }
                >
                  Expirar improviso
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isApplying}
                  onClick={() =>
                    apply({
                      type: "set-equipment-condition",
                      participantId: row.participantId,
                      assetId: row.asset.id,
                      condition: "lost",
                      source: "gm-adjudication",
                    })
                  }
                >
                  Perdido
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isApplying}
                  onClick={() =>
                    apply({
                      type: "set-equipment-condition",
                      participantId: row.participantId,
                      assetId: row.asset.id,
                      condition: "destroyed",
                      source: "gm-adjudication",
                    })
                  }
                >
                  Destruído
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isApplying}
                  onClick={() =>
                    apply({
                      type: "restore-equipment",
                      participantId: row.participantId,
                      assetId: row.asset.id,
                      source: "time-and-resources",
                    })
                  }
                >
                  Restaurar
                </Button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
