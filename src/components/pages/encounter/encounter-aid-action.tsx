"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { getActiveElongation } from "@/modules/encounter-session-state/application/active-elongation";
import type { AidBenefit } from "@/modules/combat-actions/domain/execute-aid";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import { canReachForAid } from "@/modules/encounter-state/domain/aid-eligibility";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

function aidAllies(encounter: EncounterDocument, actorId: string, opponentId: string) {
  const { state, session } = encounter;
  if (!session || session.participants[actorId]?.kind !== "character" ||
      session.participants[opponentId]?.kind !== "character" ||
      !canReachForAid(state, actorId, opponentId)) return [];
  return Object.values(state.participants).filter(({ id }) =>
    id !== actorId && session.participants[id]?.kind === "character" &&
    canReachForAid(state, id, opponentId, Math.max(5, getActiveElongation(state, session, id)?.reachFeet ?? 0)));
}

export function canOpenMapAid(encounter: EncounterDocument, actorId: string, opponentId: string) {
  const { state, session } = encounter;
  if (!session || encounter.status !== "active" || !state.started || state.activeParticipantId !== actorId ||
      state.interposeWindow || (state.actionsByParticipant[actorId]?.standard ?? 0) <= 0) return false;
  try {
    assertSessionActionAllowed(session, actorId, "standard", "physical");
    return aidAllies(encounter, actorId, opponentId).length > 0;
  } catch { return false; }
}

export function EncounterAidAction({ encounter, isApplying, onApply, locked }: {
  encounter: EncounterDocument;
  isApplying: boolean;
  onApply: (event: EncounterEventCommand) => Promise<void>;
  locked?: { actorId: string; targetId: string };
}) {
  const [targetId, setTargetId] = useState("");
  const [allyId, setAllyId] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const pending = useRef(false);
  const [benefit, setBenefit] = useState<AidBenefit>("attack");
  const { state, session } = encounter;
  const actorId = state.activeParticipantId;
  if (!state.started || encounter.status !== "active" || !actorId || !session ||
    (locked && locked.actorId !== actorId)) return null;
  const opponents = locked ? [] : Object.values(state.participants).filter(({ id }) =>
    aidAllies(encounter, actorId, id).length > 0);
  const opponent = locked ? state.participants[locked.targetId] : opponents.find(({ id }) => id === targetId);
  const allies = opponent ? aidAllies(encounter, actorId, opponent.id) : [];
  const ally = allies.find(({ id }) => id === allyId);
  const last = state.lastAid?.round === state.round ? state.lastAid : undefined;
  if (!locked && !last && !opponents.length) return null;
  const canApply = !isApplying && !sending && Boolean(opponent && ally) &&
    opponent !== undefined && canOpenMapAid(encounter, actorId, opponent.id);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending.current || !canApply || !opponent || !ally) return;
    pending.current = true;
    setSending(true);
    setError(undefined);
    try {
      await onApply({ type: "aid-maneuver", participantId: actorId, targetId: opponent.id,
        allyId: ally.id, benefit, expectedVersion: encounter.version });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível auxiliar.");
    } finally {
      pending.current = false;
      setSending(false);
    }
  };

  return (
    <details className="min-w-0 rounded-md border p-2" open={locked ? true : undefined}>
      <summary className="cursor-pointer text-sm font-medium">Auxílio</summary>
      {(!locked || (last?.actorId === actorId && last.targetId === locked.targetId)) &&
        <EncounterAidReceipt encounter={encounter} />}
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      {locked && <p className="mt-2 text-sm">
        {opponent && allies.length > 0 ?
          <><strong>{state.participants[actorId].label}</strong> pode auxiliar contra <strong>{opponent.label}</strong>.</> :
          "Não há um aliado ao alcance desse alvo."}
      </p>}
      {(locked ? opponent && allies.length > 0 : opponents.length > 0) && (
        <form className="mt-2 grid gap-2" onSubmit={submit}>
          <p className="text-xs text-muted-foreground">Ação padrão. O aliado deve estar ao alcance corpo a corpo. O encontro usa o melhor ataque disponível que alcance o oponente.</p>
          {!locked && <label className="grid gap-1 text-sm">
            Oponente
            <NativeSelect value={targetId} onChange={(event) => { setTargetId(event.target.value); setAllyId(""); }}>
              <option value="">Selecione</option>
              {opponents.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>}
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
