"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { getActiveElongation } from "@/modules/encounter-session-state/application/active-elongation";
import type { AidBenefit } from "@/modules/combat-actions/domain/execute-aid";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import { canReachForAid } from "@/modules/encounter-state/domain/aid-eligibility";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterAidAction({ encounter, isApplying, onApply }: {
  encounter: EncounterDocument;
  isApplying: boolean;
  onApply: (event: EncounterEventCommand) => Promise<void>;
}) {
  const [targetId, setTargetId] = useState("");
  const [allyId, setAllyId] = useState("");
  const [benefit, setBenefit] = useState<AidBenefit>("attack");
  const { state, session } = encounter;
  const actorId = state.activeParticipantId;
  if (!state.started || encounter.status !== "active" || !actorId || !session) return null;
  const participants = Object.values(state.participants)
    .filter(({ id }) => session.participants[id]?.kind === "character");
  const alliesFor = (opponentId: string) => participants.filter(({ id }) => id !== actorId &&
    canReachForAid(state, id, opponentId, Math.max(5, getActiveElongation(state, session, id)?.reachFeet ?? 0)));
  const opponents = participants.filter(({ id }) => canReachForAid(state, actorId, id) && alliesFor(id).length);
  const opponent = opponents.find(({ id }) => id === targetId);
  const allies = opponent ? alliesFor(opponent.id) : [];
  const ally = allies.find(({ id }) => id === allyId);
  const last = state.lastAid?.round === state.round ? state.lastAid : undefined;
  if (!last && !opponents.length) return null;
  const canApply = !isApplying && Boolean(opponent && ally) && (state.actionsByParticipant[actorId]?.standard ?? 0) > 0;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canApply || !opponent || !ally) return;
    void onApply({ type: "aid-maneuver", participantId: actorId, targetId: opponent.id,
      allyId: ally.id, benefit, expectedVersion: encounter.version });
  };

  return (
    <details className="min-w-0 rounded-md border p-2">
      <summary className="cursor-pointer text-sm font-medium">Auxílio</summary>
      <EncounterAidReceipt encounter={encounter} />
      {opponents.length > 0 && (
        <form className="mt-2 grid gap-2" onSubmit={submit}>
          <p className="text-xs text-muted-foreground">Ação padrão. O aliado deve estar ao alcance corpo a corpo. O encontro usa o melhor ataque disponível que alcance o oponente.</p>
          <label className="grid gap-1 text-sm">
            Oponente
            <NativeSelect value={targetId} onChange={(event) => { setTargetId(event.target.value); setAllyId(""); }}>
              <option value="">Selecione</option>
              {opponents.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>
          <label className="grid gap-1 text-sm">
            Aliado
            <NativeSelect value={allyId} onChange={(event) => setAllyId(event.target.value)} disabled={!opponent}>
              <option value="">Selecione</option>
              {allies.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>
          <label className="grid gap-1 text-sm">
            Bônus
            <NativeSelect value={benefit} onChange={(event) => setBenefit(event.target.value === "defense" ? "defense" : "attack")}>
              <option value="attack">Próximo ataque contra o oponente</option>
              <option value="defense">Defesa contra o oponente</option>
            </NativeSelect>
          </label>
          <Button type="submit" size="sm" disabled={!canApply}>Rolar Auxílio</Button>
        </form>
      )}
    </details>
  );
}


export function EncounterAidReceipt({ encounter }: { encounter: EncounterDocument }) {
  const { state } = encounter;
  const last = state.lastAid;
  if (!last || last.round !== state.round) return null;
  const label = (id: string) => state.participants[id]?.label ?? id;
  const text = last.bonus === 0
    ? label(last.actorId) + " não conseguiu ajudar (resultado " + last.checkTotal + ", CD 10)."
    : label(last.allyId) + " recebeu +" + last.bonus + " em " + (last.benefit === "attack" ? "um ataque" : "Defesa") +
      " contra " + label(last.targetId) + " até o fim do próximo turno do aliado.";
  return <p role="status" className="mt-2 break-words text-sm">{text}</p>;
}
