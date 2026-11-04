"use client";

import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { Button } from "@/components/ui/button";

export interface EncounterConstructLifecycleProps {
  encounter: EncounterDocument;
  isApplying?: boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
}

interface ConstructLifecycleRow {
  participantId: string;
  participantLabel: string;
  damage: number;
  conditions: readonly string[];
  temporaryModifiers: number;
}

function getConstructRows(
  encounter: EncounterDocument,
): ConstructLifecycleRow[] {
  return Object.entries(encounter.session?.participants ?? {}).flatMap(
    ([participantId, participant]) => {
      if (participant.kind !== "character" || participant.noStamina !== true) {
        return [];
      }
      return [
        {
          participantId,
          participantLabel:
            encounter.state.participants[participantId]?.label ?? participantId,
          damage: participant.damage,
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

export function EncounterConstructLifecycle({
  encounter,
  isApplying = false,
  onApplyEvent,
}: EncounterConstructLifecycleProps) {
  const rows = getConstructRows(encounter);
  if (rows.length === 0) return null;

  return (
    <section
      aria-label="Ciclo de vida de Construct"
      className="mt-4 border-t border-slate-800 pt-4"
    >
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-200">
        Ciclo de vida de Construct
      </p>
      <p className="mt-1 text-xs text-slate-300/80">
        Constructs não recuperam Dano naturalmente. O administrador registra o
        resultado bem-sucedido de Technology; a console não rola nem calcula o
        reparo.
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
                  Dano histórico: {row.damage} · condições persistidas:{" "}
                  {row.conditions.length} · modificadores temporários:{" "}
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
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2"
              disabled={isApplying}
              onClick={() =>
                void onApplyEvent({
                  type: "repair-construct",
                  participantId: row.participantId,
                  check: TECHNOLOGY_SUCCESS,
                  source: "technology-check",
                })
              }
            >
              Reparar Construct (Technology)
            </Button>
          </article>
        ))}
      </div>
    </section>
  );
}
