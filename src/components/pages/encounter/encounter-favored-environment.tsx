"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FavoredEnvironmentField } from "@/components/shared/favored-environment-field";
import type { FavoredEnvironmentFocus } from "@/modules/advantages/domain/favored-environment";
import type { FavoredEnvironmentCommand } from "@/modules/encounter-session-state/application/execute-favored-environment";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterFavoredEnvironment({ encounter, onApply, isApplying }: {
  encounter: EncounterDocument;
  onApply: (event: FavoredEnvironmentCommand) => Promise<void>;
  isApplying?: boolean;
}) {
  const [focus, setFocus] = useState<FavoredEnvironmentFocus>();
  const { state, session } = encounter;
  const id = state.activeParticipantId;
  if (encounter.status !== "active" || !state.started || !session || !id) return null;
  const current = state.participants[id];
  if (!current?.characterId || current.kind === "object") return null;
  const stance = session.participants[id]?.favoredEnvironmentStance;
  const budget = state.actionsByParticipant[id];
  const disabled = isApplying || !!state.interposeWindow;
  const canChoose = !disabled && stance?.round !== state.round && budget?.standard === 1 && budget.move === 1 && budget.free === 1;
  const others = Object.values(state.participants).filter((participant) =>
    participant.id !== id && session.participants[participant.id]?.favoredEnvironmentStance?.present === true);
  const base = { type: "favored-environment", expectedVersion: encounter.version } as const;
  return (
    <details className="min-w-0 rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-medium">Ambiente Favorito</summary>
      <div className="mt-3 grid min-w-0 gap-3">
        <p className="text-xs text-muted-foreground">
          Confirme o ambiente da ficha antes de o personagem agir. O bônus dura até o próximo turno dele ou até sair desse ambiente.
        </p>
        {stance?.present ? (
          <p className="flex flex-wrap items-center justify-between gap-2 text-xs" role="status">
            {current.label}: +2 em {stance.mode === "attack" ? "ataques" : "Aparar e Esquiva"}.
            <Button type="button" variant="ghost" className="min-h-11" disabled={disabled}
              onClick={() => void onApply({ ...base, participantId: id, operation: "leave" })}>Saiu do ambiente</Button>
          </p>
        ) : canChoose ? (
          <>
            <FavoredEnvironmentField value={focus} onChange={setFocus} label="Ambiente confirmado pelo mestre" />
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="min-h-11" disabled={!focus || disabled}
                onClick={() => focus && void onApply({ ...base, participantId: id, operation: "choose", mode: "attack", confirmedEnvironment: focus })}>+2 nos ataques</Button>
              <Button type="button" variant="outline" className="min-h-11" disabled={!focus || disabled}
                onClick={() => focus && void onApply({ ...base, participantId: id, operation: "choose", mode: "active-defense", confirmedEnvironment: focus })}>+2 nas defesas ativas</Button>
            </div>
          </>
        ) : <p className="text-xs text-muted-foreground">Não há bônus ativo para este personagem neste turno.</p>}
        {others.length > 0 && <ul className="grid gap-1 text-xs">
          {others.map((participant) => (
            <li key={participant.id} className="flex flex-wrap items-center justify-between gap-2">
              {participant.label} tem bônus ativo.
              <Button type="button" variant="ghost" className="min-h-11" disabled={disabled}
                onClick={() => void onApply({ ...base, participantId: participant.id, operation: "leave" })}>
                Confirmar saída
              </Button>
            </li>
          ))}
        </ul>}
      </div>
    </details>
  );
}
