"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { getEncounterParticipantUserId, type EncounterEventCommand } from "@/modules/encounter-state";
import { listRedirectTargetIds } from "@/modules/encounter-session-state/application/execute-redirect-attack";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterRedirectAction({ encounter, currentUserId, isAdministrator, isApplying, onApply, scopedParticipantId }: {
  encounter: EncounterDocument; currentUserId: string; isAdministrator: boolean; isApplying: boolean;
  onApply: (event: EncounterEventCommand) => Promise<void>;
  scopedParticipantId?: string;
}) {
  const [selection, setSelection] = useState("");
  const { state, session, version, adminId, participantUserIds } = encounter;
  const id = state.redirectAttackWindow?.tricksterId ?? state.lastRedirect?.tricksterId;
  const trickster = id ? state.participants[id] : undefined;
  if (!id || !trickster || !session || encounter.status !== "active" ||
    (scopedParticipantId !== id && !(isAdministrator && adminId === currentUserId) &&
      (!participantUserIds.includes(currentUserId) || getEncounterParticipantUserId(trickster) !== currentUserId)))
    return null;
  const targets = listRedirectTargetIds(state, session, id, version);
  const result = state.lastRedirect?.tricksterId === id && state.lastRedirect.round === state.round
    ? state.lastRedirect : undefined;
  if (!targets.length && !result) return null;
  const allowed = targets.includes(selection);
  return (
    <section aria-label="Reação Redirecionar" className="grid min-w-0 gap-2 rounded-lg border p-3">
      <p className="text-sm font-medium">Redirecionar</p>
      {result && <p role="status" className="break-words text-sm">
        Ataque redirecionado: {result.outcome === "hit" ? "acerto" : "erro"} contra {state.participants[result.targetId]?.label ?? "novo alvo"}.
      </p>}
      {targets.length > 0 && <form className="grid min-w-0 gap-2" onSubmit={(event) => {
        event.preventDefault();
        if (!isApplying && allowed) void onApply({ type: "redirect-attack", tricksterId: id,
          targetId: selection, expectedVersion: version });
      }}>
        <p className="text-xs text-muted-foreground">O ataque errou. Escolha um alvo adjacente que esteja no alcance do ataque original.</p>
        <label className="grid min-w-0 gap-1 text-sm">
          Novo alvo
          <NativeSelect value={allowed ? selection : ""} disabled={isApplying} onChange={(event) => setSelection(event.target.value)}
            className="min-h-10 w-full min-w-0 rounded-md border bg-background px-2">
            <option value="">Selecione</option>
            {targets.map((targetId) => <option key={targetId} value={targetId}>{state.participants[targetId].label}</option>)}
          </NativeSelect>
        </label>
        <Button type="submit" variant="outline" size="sm" disabled={isApplying || !allowed}>Usar reação</Button>
      </form>}
    </section>
  );
}
