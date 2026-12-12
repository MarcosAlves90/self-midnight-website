"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getEncounterParticipantUserId, type EncounterEventCommand } from "@/modules/encounter-state";
import { getTakedownWindow } from "@/modules/encounter-state/domain/takedown";
import { listTakedownTargetIds } from "@/modules/encounter-session-state/application/execute-takedown";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const position = (value: string) => /^-?\d+$/.test(value.trim()) && Number.isSafeInteger(Number(value));

export function EncounterTakedownAction({ encounter, currentUserId, isAdministrator, isApplying, onApply, scopedParticipantId }: {
  encounter: EncounterDocument; currentUserId: string; isAdministrator: boolean; isApplying: boolean;
  onApply: (event: EncounterEventCommand) => Promise<void>;
  scopedParticipantId?: string;
}) {
  const [targetId, setTarget] = useState("");
  const [moves, setMoves] = useState(false);
  const [destinationX, setX] = useState("");
  const [destinationY, setY] = useState("");
  const { state, session, version, adminId, participantUserIds } = encounter;
  const actorId = state.activeParticipantId;
  const actor = actorId ? state.participants[actorId] : undefined;
  if (!actorId || !actor || !session || encounter.status !== "active" ||
    (scopedParticipantId !== actorId && !(isAdministrator && adminId === currentUserId) &&
      (!participantUserIds.includes(currentUserId) || getEncounterParticipantUserId(actor) !== currentUserId)))
    return null;
  const window = getTakedownWindow(state, actorId, version);
  const targets = listTakedownTargetIds(state, session, actorId, version);
  const last = state.lastTakedown?.round === state.round && state.lastTakedown.actorId === actorId ? state.lastTakedown : undefined;
  if (!last && targets.length === 0) return null;
  const allowed = targets.includes(targetId) && !isApplying &&
    (!moves || (window?.ranks === 2 && position(destinationX) && position(destinationY)));
  return (
    <section aria-label="Vantagem Derrubada" className="grid min-w-0 gap-2 rounded-lg border p-3">
      <p className="text-sm font-medium">Derrubada</p>
      {last && <p role="status" className="break-words text-sm">
        {last.waitingForInterpose ? "O ataque acertou. Aguardando Interposição." :
          last.outcome === "miss" ? "Errou. A sequência terminou." :
          last.nonMinionTarget ? "A sequência terminou porque o alvo atingido não era um capanga." :
          last.incapacitated ? "O capanga ficou Incapacitado." : "O capanga não ficou Incapacitado. A sequência terminou."}
      </p>}
      {window && targets.length > 0 && (
        <form className="grid min-w-0 gap-2" onSubmit={(event) => {
          event.preventDefault();
          if (allowed) void onApply({ type: "takedown-attack", actorId, targetId, expectedVersion: version,
            ...(moves ? { destination: { x: Number(destinationX), y: Number(destinationY) } } : {}),
          });
        }}>
          <p className="text-xs text-muted-foreground">
            O mesmo ataque pode continuar contra outro capanga {window.ranks === 1 ? "adjacente ao anterior e no alcance." : "no alcance. Se necessário, mova-se dentro da velocidade da rodada."}
          </p>
          <label className="grid min-w-0 gap-1 text-sm">
            Próximo capanga
            <NativeSelect className="min-h-10 w-full min-w-0 rounded-md border bg-background px-2" value={targets.includes(targetId) ? targetId : ""}
              onChange={(event) => { setTarget(event.target.value); setMoves(false); }}>
              <option value="">Selecione</option>
              {targets.map((id) => <option key={id} value={id}>{state.participants[id].label}</option>)}
            </NativeSelect>
          </label>
          {window.ranks === 2 && targetId && (
            <label className="flex items-start gap-2 text-sm">
              <Checkbox className="mt-1" checked={moves} onCheckedChange={(state) => setMoves((state === true))} />
              Mover para alcançar este capanga
            </label>
          )}
          {moves && window.ranks === 2 && (
            <div className="grid min-w-0 grid-cols-2 gap-2">
              <label className="grid min-w-0 gap-1 text-xs">Destino X
                <Input type="number" step="1" value={destinationX} className="min-w-0" onChange={(event) => setX(event.target.value)} />
              </label>
              <label className="grid min-w-0 gap-1 text-xs">Destino Y
                <Input type="number" step="1" value={destinationY} className="min-w-0" onChange={(event) => setY(event.target.value)} />
              </label>
            </div>
          )}
          <Button type="submit" size="sm" variant="outline" disabled={!allowed}>Continuar ataque</Button>
        </form>
      )}
    </section>
  );
}

export function EncounterMinionClassification({ encounter, disabled, onApply }: {
  encounter: EncounterDocument; disabled: boolean; onApply: (event: EncounterEventCommand) => Promise<void>;
}) {
  const [targetId, setTarget] = useState("");
  const characters = Object.values(encounter.state.participants).filter((row) => row.kind !== "object" && !!row.characterId);
  const current = characters.find(({ id }) => id === targetId);
  const isMinion = !!current && (encounter.state.minionParticipantIds?.includes(current.id) ?? false);
  if (characters.length === 0) return null;
  return (
    <details className="min-w-0 rounded-md border p-2">
      <summary className="cursor-pointer text-sm font-medium">Capangas do encontro</summary>
      <div className="mt-2 grid min-w-0 gap-2">
        <p className="text-xs text-muted-foreground">O mestre define quais personagens são capangas. Isso altera o efeito do Dano e a elegibilidade para Derrubada.</p>
        <label className="grid min-w-0 gap-1 text-sm">Personagem
          <NativeSelect className="min-h-10 w-full min-w-0 rounded-md border bg-background px-2"
            value={current?.id ?? ""} onChange={(event) => setTarget(event.target.value)}>
            <option value="">Selecione</option>
            {characters.map(({ id, label }) => <option key={id} value={id}>
              {label}{encounter.state.minionParticipantIds?.includes(id) ? " · Capanga" : ""}
            </option>)}
          </NativeSelect>
        </label>
        <Button size="sm" variant="outline" type="button" disabled={!current || disabled} onClick={() => {
          if (current && !disabled) void onApply({ type: "set-minion-category", participantId: current.id,
            minion: !isMinion, expectedVersion: encounter.version });
        }}>{isMinion ? "Retirar classificação" : "Marcar como capanga"}</Button>
      </div>
    </details>
  );
}
