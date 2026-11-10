"use client";

import type { EncounterEventCommand } from "@/modules/encounter-state";
import {
  getInanimateObjectDamageStatus,
  type InanimateObjectMaterial,
} from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { Button } from "@/components/ui/button";

export interface EncounterInanimateObjectLifecycleProps {
  encounter: EncounterDocument;
  isApplying?: boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
}

interface InanimateObjectLifecycleRow {
  participantId: string;
  participantLabel: string;
  material: InanimateObjectMaterial | "perfil ausente";
  baseToughness: number | null;
  thicknessRankAdjustment: number | null;
  structuralState: ReturnType<typeof getInanimateObjectDamageStatus>;
  conditions: readonly string[];
  temporaryModifiers: number;
}

function getObjectRows(
  encounter: EncounterDocument,
): InanimateObjectLifecycleRow[] {
  return Object.entries(encounter.session?.participants ?? {}).flatMap(
    ([participantId, participant]) => {
      if (participant.kind !== "object") return [];
      const profile = participant.objectProfile;
      return [
        {
          participantId,
          participantLabel:
            encounter.state.participants[participantId]?.label ?? participantId,
          material: profile?.material ?? "perfil ausente",
          baseToughness: profile?.baseToughness ?? null,
          thicknessRankAdjustment: profile?.thicknessRankAdjustment ?? null,
          structuralState: getInanimateObjectDamageStatus(participant),
          conditions: participant.conditions.map(
            (condition) => condition.label,
          ),
          temporaryModifiers: participant.temporaryModifiers.length,
        },
      ];
    },
  );
}

const TECHNOLOGY_SUCCESS = {
  skillId: "TECNOLOGIA",
  outcome: "success",
} as const;

const NORMAL_DAMAGE_DEGREES = [1, 2, 3, 4] as const;

export function EncounterInanimateObjectLifecycle({
  encounter,
  isApplying = false,
  onApplyEvent,
}: EncounterInanimateObjectLifecycleProps) {
  const rows = getObjectRows(encounter);
  if (rows.length === 0) return null;

  return (
    <section
      aria-label="Ciclo de vida de objeto inanimado"
      className="mt-4 border-t border-slate-800 pt-4"
    >
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-200">
        Ciclo de vida de objeto inanimado
      </p>
      <p className="mt-1 text-xs text-slate-300/80">
        O administrador registra o resultado já adjudicado do teste de
        Toughness. A console não rola ataques, calcula graus ou define DCs.
      </p>
      <div className="mt-3 space-y-3">
        {rows.map((row) => (
          <article
            key={row.participantId}
            className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-100">
                  {row.participantLabel}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Material: {row.material} · Toughness-base:{" "}
                  {row.baseToughness ?? "—"} · ajuste de espessura:{" "}
                  {row.thicknessRankAdjustment ?? "—"}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Estado: {row.structuralState} · condições:{" "}
                  {row.conditions.length} · modificadores:{" "}
                  {row.temporaryModifiers}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {row.conditions.join(", ") || "Nenhuma condição persistida"}
                </p>
              </div>
              <span className="shrink-0 font-mono text-[10px] text-slate-500">
                {row.participantId}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {NORMAL_DAMAGE_DEGREES.map((failureDegrees) => (
                <Button
                  key={`damage-${failureDegrees}`}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isApplying}
                  onClick={() =>
                    void onApplyEvent({
                      type: "adjudicate-object-damage",
                      participantId: row.participantId,
                      intent: "damage",
                      failureDegrees,
                      source: "toughness-check",
                    })
                  }
                >
                  Dano grau {failureDegrees}
                </Button>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isApplying}
                onClick={() =>
                  void onApplyEvent({
                    type: "adjudicate-object-damage",
                    participantId: row.participantId,
                    intent: "bend-break-destroy",
                    failureDegrees: 2,
                    source: "toughness-check",
                  })
                }
              >
                Registrar quebra (2 graus)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isApplying}
                onClick={() =>
                  void onApplyEvent({
                    type: "adjudicate-object-damage",
                    participantId: row.participantId,
                    intent: "bend-break-destroy",
                    failureDegrees: 3,
                    source: "toughness-check",
                  })
                }
              >
                Registrar destruição (3+ graus)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isApplying}
                onClick={() =>
                  void onApplyEvent({
                    type: "repair-object",
                    participantId: row.participantId,
                    check: TECHNOLOGY_SUCCESS,
                    source: "technology-check",
                  })
                }
              >
                Reparar objeto (Technology)
              </Button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
