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
      className="min-w-0 space-y-3 rounded-xl border bg-card p-4 text-card-foreground"
    >
      <div className="space-y-1">
        <h2 className="text-base font-semibold">Preparação da iniciativa</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          Confira a ordem e quem pode gastar um Ponto Heroico para agir
          primeiro.
        </p>
      </div>

      <ul className="max-h-56 space-y-2 overflow-y-auto">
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
              className="flex flex-col gap-2 rounded-lg border px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="break-words text-sm font-medium">
                  {participant.label}
                  {participant.npcCampaignId && (
                    <span className="ml-2 text-xs text-muted-foreground">
                      Personagem do mestre
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {participant.kind === "object" || participant.npcCampaignId
                    ? "Sem Pontos Heroicos"
                    : `Pontos Heroicos disponíveis: ${heroPoints}`}
                </p>
                {participant.seizeInitiativeUsed === true && (
                  <p className="mt-1 text-xs text-foreground">
                    Usou Tomar a Iniciativa
                  </p>
                )}
                {isEligible && participant.seizeInitiativeUsed !== true && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {isOwner
                      ? heroPoints > 0
                        ? "Você pode escolher antes do início."
                        : "Sem Pontos Heroicos para esta escolha."
                      : "Aguardando a escolha do titular da ficha."}
                  </p>
                )}
              </div>
              {canUse && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 whitespace-normal"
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
        <div className="mt-3 flex justify-end border-t border-border pt-3">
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
