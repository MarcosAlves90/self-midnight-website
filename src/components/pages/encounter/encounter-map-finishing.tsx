"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { getActiveDefenseCondition } from "@/modules/character-defense/domain/project-character-defenses";
import { getEncounterGrabDefense } from "@/modules/encounter-state/domain/grab-maneuver";
import { assessDirectSpatialTarget } from "@/modules/encounter-session-state/application/spatial-target-eligibility";
import type { FinishingAttackMode, FinishingAttackReceipt } from "@/modules/encounter-session-state/application/execute-finishing-attack";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function canOpenMapFinishing(encounter: EncounterDocument, actorId: string, targetId: string) {
  const { state, session } = encounter;
  const actor = state.participants[actorId], target = state.participants[targetId];
  const targetState = session?.participants[targetId];
  return Boolean(session && state.started && actorId === state.activeParticipantId &&
    state.actionsByParticipant[actorId]?.standard && actorId !== targetId && !!actor?.characterId &&
    !!target?.characterId && targetState?.kind === "character" &&
    !targetState.conditions.some(({ conditionId }) => conditionId === "morto" || conditionId === "dead") &&
    (getActiveDefenseCondition(session, targetId) === "indefeso" || getEncounterGrabDefense(state, targetId) === "defenseless") &&
    assessDirectSpatialTarget(state, actorId, targetId, { range: "close", rank: 1 }, undefined).status === "verified");
}

export function EncounterMapFinishing({
  encounter, actorId, targetId, isReferee, disabled, apply,
}: {
  encounter: EncounterDocument;
  actorId: string;
  targetId: string;
  isReferee: boolean;
  disabled: boolean;
  apply: (event: EncounterEventCommand) => Promise<EncounterDocument | undefined>;
}) {
  const [resolution, setResolution] = useState<FinishingAttackMode>("routine");
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const sending = useRef(false);
  const [result, setResult] = useState<FinishingAttackReceipt>();
  const target = encounter.state.participants[targetId];
  const actor = encounter.state.participants[actorId];
  const eligible = canOpenMapFinishing(encounter, actorId, targetId);
  const canSend = eligible && !disabled && !pending && !result && (resolution !== "lethal" || (isReferee && confirmed));

  const submit = async () => {
    if (sending.current || !canSend) return;
    sending.current = true;
    setPending(true);
    setError("");
    try {
      const updated = await apply({ type: "finishing-attack", participantId: actorId, targetId,
        expectedVersion: encounter.version, resolution });
      const receipt = updated?.state.lastFinishingAttack;
      if (!receipt || receipt.attackerId !== actorId || receipt.targetId !== targetId || receipt.round !== encounter.state.round)
        throw new Error("A mesa não confirmou a manobra. Confira o turno e tente novamente.");
      setResult(receipt);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível resolver a manobra.");
    } finally {
      setPending(false);
      sending.current = false;
    }
  };

  return <section className="grid gap-3 text-sm">
    <p><strong>{actor?.label ?? "Ficha ativa"}</strong> tenta finalizar <strong>{target?.label ?? "o alvo removido"}</strong>.</p>
    {result ? <p role="status">{result.outcome === "miss" ? "Errou." :
      result.defeated ? "Desfecho letal confirmado." : result.critical ? "Acerto crítico." : "Acertou."}</p> : <>
      {!eligible && <p role="status">A finalização não está mais disponível para essa ficha e esse alvo.</p>}
      <label className="grid gap-1">Modo da finalização
        <NativeSelect value={resolution} disabled={!eligible || pending} onChange={(event) => {
          const choice = event.currentTarget.value;
          if (choice === "routine" || choice === "rolled" || (choice === "lethal" && isReferee)) setResolution(choice);
          setConfirmed(false);
        }}>
          <option value="routine">Ataque de rotina</option>
          <option value="rolled">Ataque rolado</option>
          {isReferee && <option value="lethal">Ataque rolado com intenção letal</option>}
        </NativeSelect>
      </label>
      {isReferee && resolution === "lethal" && <label className="flex items-start gap-2">
        <Checkbox checked={confirmed} disabled={pending} onCheckedChange={(checked) => setConfirmed(checked === true)} />
        Confirmo o desfecho letal se a resistência falhar por três graus.
      </label>}
      <Button type="button" className="min-h-11" disabled={!canSend} onClick={() => void submit()}>
        {pending ? "Resolvendo…" : "Executar finalização"}
      </Button>
    </>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
  </section>;
}
