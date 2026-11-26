"use client";

import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { Button } from "@/components/ui/button";

export interface EncounterInitiativeSetupProps {
  encounter: EncounterDocument;
  currentUserId: string;
  isAdministrator: boolean;
  isApplying: boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
}

export function EncounterInitiativeSetup({
  encounter,
  currentUserId,
  isAdministrator,
  isApplying,
  onApplyEvent,
}: EncounterInitiativeSetupProps) {
  if (encounter.state.started) return null;

  const participants = encounter.state.initiativeOrder.flatMap(
    (participantId) => {
      const participant = encounter.state.participants[participantId];
      return participant === undefined ? [] : [{ participantId, participant }];
    },
  );

  return (
    <section
      aria-label="Preparação da iniciativa"
      className="pointer-events-auto absolute left-1/2 top-14 z-40 max-h-[min(60vh,34rem)] w-[min(32rem,calc(100vw-1.5rem))] -translate-x-1/2 overflow-y-auto rounded-xl border border-slate-700 bg-slate-950/95 p-3 text-slate-100 shadow-2xl backdrop-blur sm:top-16 sm:p-4"
    >
      <div className="border-b border-slate-800 pb-3">
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-primary">
          Preparação da iniciativa
        </h2>
        <p className="mt-1 text-xs leading-5 text-slate-300/80">
          Cada titular pode gastar um Hero Point da própria ficha antes do
          combate. Com um uso, o personagem age primeiro sem rolar; com vários,
          os usuários rolam e agem antes dos demais.
        </p>
      </div>

      <ul className="mt-3 space-y-2">
        {participants.map(({ participantId, participant }) => {
          const sessionParticipant =
            encounter.session?.participants[participantId];
          const heroPoints = sessionParticipant?.heroPoints ?? 0;
          const isEligible = participant.canSeizeInitiative === true;
          const isOwner = participant.userId === currentUserId;
          const canUse =
            isEligible &&
            isOwner &&
            participant.seizeInitiativeUsed !== true &&
            heroPoints > 0;

          return (
            <li
              key={participantId}
              className="flex flex-col gap-2 rounded-lg border border-slate-800 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {participant.label}
                  {participant.npcCampaignId && (
                    <span className="ml-2 text-xs text-slate-400">
                      NPC (GM)
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-400">
                  {participant.kind === "object" || participant.npcCampaignId
                    ? "Sem Hero Points"
                    : `Hero Points disponíveis: ${heroPoints}`}
                </p>
                {participant.seizeInitiativeUsed === true && (
                  <p className="mt-1 text-xs text-emerald-300">
                    Usou Tomar a Iniciativa
                  </p>
                )}
                {isEligible && participant.seizeInitiativeUsed !== true && (
                  <p className="mt-1 text-xs text-amber-200/90">
                    {isOwner
                      ? heroPoints > 0
                        ? "Você pode escolher antes do início."
                        : "Sem Hero Points para esta escolha."
                      : "Aguardando a escolha do titular da ficha."}
                  </p>
                )}
              </div>
              {canUse && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isApplying}
                  onClick={() =>
                    void onApplyEvent({
                      type: "seize-initiative",
                      participantId,
                    })
                  }
                >
                  Gastar ponto e agir primeiro
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      {isAdministrator && (
        <div className="mt-3 flex justify-end border-t border-slate-800 pt-3">
          <Button
            type="button"
            disabled={isApplying || participants.length === 0}
            onClick={() => void onApplyEvent({ type: "start-encounter" })}
          >
            {isApplying ? "Iniciando…" : "Iniciar combate"}
          </Button>
        </div>
      )}
    </section>
  );
}
