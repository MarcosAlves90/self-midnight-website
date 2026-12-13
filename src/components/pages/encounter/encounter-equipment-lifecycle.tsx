"use client";

import type { EncounterEventCommand } from "@/modules/encounter-state";
import { getReadySessionRepairTool, getSessionEquipmentCapability, isActiveSessionEquipmentOption, isOperationalGearIntact } from "@/modules/character-assets/domain/session-equipment";
import type { CharacterAsset } from "@/modules/character-assets";
import type { EquipmentLifecycleEntry } from "@/modules/equipment-lifecycle";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterVehicleCollision } from "./encounter-vehicle-collision";
import { Button } from "@/components/ui/button";

export interface EncounterEquipmentLifecycleProps {
  encounter: EncounterDocument;
  isApplying?: boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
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
}: EncounterEquipmentLifecycleProps) {
  const rows = getEquipmentRows(encounter);
  if (rows.length === 0 && !encounter.vehicleCollisionLedger) return null;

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
        Adjudicação administrativa persistida. O reparo exige registrar aqui o
        resultado bem-sucedido de Technology; a console não rola nem calcula o
        dano.
      </p>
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
          const slotReady = weapon
            ? !explicitlyStowed &&
              (gear?.readyWeaponIds?.includes(row.asset.id) ||
                wearer?.onHandAssetIds?.includes(row.asset.id))
            : (shield ? gear?.equippedShieldId : tool ? gear?.readyRepairToolId : gear?.equippedArmorId) === row.asset.id;
          const ready = !!slotReady && isActiveSessionEquipmentOption(gear, row.asset);
          const depleted =
            weapon && gear?.depletedWeaponIds?.includes(row.asset.id);
          const usable =
            encounter.session &&
            isOperationalGearIntact(
              encounter.session,
              row.participantId,
              row.asset.id,
            );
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
                  Reparar (Technology)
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
