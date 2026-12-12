"use client";

import { Button } from "@/components/ui/button";
import { hasSuppressedProtection } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { canPlayEncounterParticipant } from "./encounter-ui";
import {
  protectionCanTakeFreeAction,
  type ManageProtectionCommand,
  type ProtectionOperation,
} from "@/modules/power-uses/domain/maintained-protection";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const STATUS_LABELS = {
  inactive: "Inativa",
  active: "Ativa",
  ended: "Encerrada",
  interrupted: "Interrompida",
  lapsed: "Sem manutenção",
} as const;

export function EncounterProtectionControls({
  encounter,
  userId,
  isAdmin,
  isApplying,
  scopedParticipantId,
  onApply,
}: {
  encounter: EncounterDocument;
  userId: string;
  isAdmin: boolean;
  isApplying: boolean;
  scopedParticipantId?: string;
  onApply: (command: ManageProtectionCommand) => Promise<unknown>;
}) {
  const { state, session } = encounter;
  const actorId = state.activeParticipantId;
  if (!actorId || !state.started || encounter.status !== "active") return null;
  const participant = state.participants[actorId];
  const actor = session?.participants[actorId];
  if (
    !participant ||
    !actor?.protectionEffects?.length ||
    (scopedParticipantId !== actorId && !canPlayEncounterParticipant(participant, userId, isAdmin && encounter.adminId === userId))
  )
    return null;
  const disabled =
    isApplying || !session || !protectionCanTakeFreeAction(session, actorId);
  const submit = (operation: ProtectionOperation, powerId: string) => {
    void onApply({
      type: "manage-protection",
      participantId: actorId,
      powerId,
      operation,
      round: state.round,
      requestId: crypto.randomUUID(),
      ...(scopedParticipantId ? { expectedVersion: encounter.version } : {}),
    }).catch(() => {
      // The encounter page renders the server's error.
    });
  };
  return (
    <section
      aria-label="Duração de Proteção"
      className="space-y-2 rounded-md border p-4"
    >
      <h2 className="font-medium">Proteção de {participant.label}</h2>
      <p className="text-sm text-muted-foreground">
        A Proteção sustentada exige uma ação livre a cada rodada. A contínua
        permanece ativa sem manutenção.
      </p>
      {actor.protectionEffects.map((effect) => {
        if (
          hasSuppressedProtection(
            state.nullifySuppressions,
            actorId,
            effect.powerId,
          )
        ) {
          return (
            <p key={effect.powerId} className="text-sm">
              {effect.label} · Suprimida por Nulificar
            </p>
          );
        }
        return (
          <div
            key={effect.powerId}
            className="flex flex-wrap items-center gap-2"
          >
            <span>
              {effect.label} · {STATUS_LABELS[effect.status]}
            </span>
            {effect.status === "active" ? (
              <>
                {effect.duration === "sustentado" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={
                      disabled || effect.maintainedRound === state.round
                    }
                    onClick={() => submit("maintain", effect.powerId)}
                  >
                    {effect.maintainedRound === state.round
                      ? "Mantida nesta rodada"
                      : "Manter"}
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={disabled}
                  onClick={() => submit("end", effect.powerId)}
                >
                  Encerrar
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled}
                onClick={() => submit("activate", effect.powerId)}
              >
                Ativar
              </Button>
            )}
          </div>
        );
      })}
    </section>
  );
}
