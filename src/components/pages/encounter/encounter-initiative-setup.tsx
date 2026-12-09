"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import type { Dispatch, SetStateAction } from "react";
import type { EncounterAwarenessChoice } from "@/modules/encounter-state/domain/types";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { Button } from "@/components/ui/button";

export interface EncounterInitiativeDraft {
  useSurprise: boolean;
  selections: Record<string, EncounterAwarenessChoice>;
  excludedIds?: readonly string[];
}

export const EMPTY_INITIATIVE_DRAFT: EncounterInitiativeDraft = {
  useSurprise: false,
  selections: {},
};

export interface EncounterInitiativeSetupProps {
  draft: EncounterInitiativeDraft;
  setDraft: Dispatch<SetStateAction<EncounterInitiativeDraft>>;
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
  draft: { useSurprise, selections, excludedIds },
  setDraft,
}: EncounterInitiativeSetupProps) {
  const updateAwareness = (choice: EncounterAwarenessChoice) =>
    setDraft((current) => ({
      ...current,
      selections: { ...current.selections, [choice.participantId]: choice },
    }));
  if (encounter.state.started) return null;

  const participants = encounter.state.initiativeOrder.flatMap(
    (participantId) => {
      const participant = encounter.state.participants[participantId];
      return participant === undefined ? [] : [{ participantId, participant }];
    },
  );

  const combatants = participants.filter(
    ({ participant }) => participant.kind !== "object",
  );
  const mayChoose = isAdministrator && encounter.tabletop && currentUserId === encounter.adminId;
  const enrolled = mayChoose ? combatants.filter(({ participantId }) => !excludedIds?.includes(participantId)) : combatants;
  const awareness = enrolled.map(
    ({ participantId }): EncounterAwarenessChoice =>
      selections[participantId] ?? { participantId, status: "ready" },
  );
  const missingSense =
    useSurprise &&
    awareness.some((entry) => entry.status === "warned" && !entry.sense);
  const hasSurpriseTurn =
    awareness.some((entry) => entry.status === "surprised") &&
    awareness.some((entry) => entry.status === "ready");

  return (
    <section
      aria-label="Preparação da iniciativa"
      className="min-w-0 space-y-3 rounded-xl border bg-card p-4 text-card-foreground"
    >
      <div className="space-y-1">
        <h2 className="text-base font-semibold">Preparação da iniciativa</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          A mesa rola a iniciativa ao iniciar o combate. Quem tem Tomar a
          Iniciativa pode gastar um Ponto Heroico para agir primeiro.
        </p>
      </div>

      {mayChoose && (
        <fieldset className="space-y-1 rounded-lg border px-3 pb-2">
          <legend className="px-1 text-sm font-medium">Quem entra no combate?</legend>
          <p className="text-sm text-muted-foreground">Quem ficar de fora continua no mapa, sem turno.</p>
          {combatants.map(({ participantId, participant }) => (
            <label key={participantId} className="flex min-h-11 items-center gap-2 text-sm">
              <Checkbox checked={!excludedIds?.includes(participantId)} disabled={isApplying}
                onCheckedChange={(checked) => setDraft((current) => ({
                  ...current,
                  excludedIds: checked === true
                    ? (current.excludedIds ?? []).filter((id) => id !== participantId)
                    : [...new Set([...(current.excludedIds ?? []), participantId])],
                }))} />
              {participant.label}
            </label>
          ))}
        </fieldset>
      )}

      <ol aria-label="Ordem de iniciativa" className="max-h-56 space-y-2 overflow-y-auto">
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
                <p className="text-xs text-muted-foreground">Iniciativa {participant.initiative}</p>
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
      </ol>

      {isAdministrator && (
        <div className="space-y-3 border-t border-border pt-3">
          {encounter.adminId === currentUserId && enrolled.length > 1 && (
            <fieldset className="space-y-3">
              <legend className="sr-only">Surpresa</legend>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium">
                <Checkbox
                  checked={useSurprise}
                  onCheckedChange={(state) => setDraft((current) => ({ ...current, useSurprise: state === true }))}
                  disabled={isApplying}
                  className="size-4 shrink-0"
                />
                Verificar surpresa antes de começar
              </label>
              {useSurprise && (
                <>
                  <p className="text-sm text-muted-foreground">
                    Confirme quem percebeu a ameaça. Com um grau de sucesso em
                    Sentido de Perigo, escolha “Alertado, sem ação”.
                  </p>
                  <ul className="grid gap-2">
                    {enrolled.map(({ participantId, participant }, index) => {
                      const choice = awareness[index];
                      return (
                        <li
                          key={participantId}
                          className="min-w-0 space-y-2 rounded-lg border p-3"
                        >
                          <label className="block break-words text-sm font-medium">
                            {participant.label}
                            <NativeSelect
                              className="mt-2 min-h-11 w-full min-w-0 rounded-md border bg-background px-2 text-sm"
                              value={choice.status}
                              disabled={isApplying}
                              onChange={(event) => {
                                const status = event.target
                                  .value as EncounterAwarenessChoice["status"];
                                updateAwareness({ participantId, status });
                              }}
                            >
                              <option value="ready">
                                Percebeu e pode agir
                              </option>
                              <option value="warned">Alertado, sem ação</option>
                              <option value="surprised">Surpreendido</option>
                            </NativeSelect>
                          </label>
                          {choice.status !== "surprised" && (
                            <label className="block text-xs text-muted-foreground">
                              Sentido{" "}
                              {choice.status === "warned"
                                ? "(obrigatório)"
                                : "(opcional)"}
                              <NativeSelect
                                aria-label={`Sentido: ${participant.label}`}
                                className="mt-1 min-h-11 w-full min-w-0 rounded-md border bg-background px-2 text-sm text-foreground"
                                value={choice.sense ?? ""}
                                disabled={isApplying}
                                onChange={(event) => {
                                  const sense = (event.target.value ||
                                    undefined) as EncounterAwarenessChoice["sense"];
                                  updateAwareness({ ...choice, sense });
                                }}
                              >
                                <option value="">Selecionar sentido</option>
                                <option value="vision">Visão</option>
                                <option value="hearing">Audição</option>
                                <option value="smell">Olfato</option>
                                <option value="touch">Tato</option>
                                <option value="radio">Rádio</option>
                                <option value="mental">Mental</option>
                                <option value="other">Outro</option>
                              </NativeSelect>
                            </label>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  <p role="status" className="text-sm text-muted-foreground">
                    {missingSense
                      ? "Indique o sentido de quem foi alertado, mas não age."
                      : hasSurpriseTurn
                        ? "Haverá uma rodada de surpresa antes dos turnos normais."
                        : "O combate começará sem uma rodada de surpresa."}
                  </p>
                </>
              )}
            </fieldset>
          )}
          <div className="flex justify-end">
            <Button
              type="button"
              disabled={isApplying || enrolled.length === 0 || missingSense}
              onClick={() =>
                void onApplyEvent({
                  type: "start-encounter",
                  ...(mayChoose ? { combatantIds: enrolled.map(({ participantId }) => participantId) } : {}),
                  ...(useSurprise && enrolled.length > 1
                    ? { awareness }
                    : {}),
                })
              }
            >
              {isApplying ? "Iniciando…" : "Iniciar combate"}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
