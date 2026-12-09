"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import React, { useState } from "react";
import { getActiveDefenseCondition } from "@/modules/character-defense/domain/project-character-defenses";
import { getEncounterGrabDefense } from "@/modules/encounter-state/domain/grab-maneuver";
import type { FinishingAttackMode } from "@/modules/encounter-session-state/application/execute-finishing-attack";
import { Button } from "@/components/ui/button";
import { getEncounterParticipantUserId, type EncounterEventCommand } from "@/modules/encounter-state";
import { listEncounterRecoverChoices, listRecoverAfflictions } from "@/modules/encounter-session-state/application/execute-encounter-recover";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const field = "min-h-9 min-w-0 rounded-md border bg-background px-2 text-sm";
type Props = {
  encounter: EncounterDocument;
  userId: string;
  isAdministrator: boolean;
  disabled: boolean;
  apply: (event: EncounterEventCommand) => Promise<void>;
};

export function EncounterConflictManeuvers({ encounter, userId, isAdministrator, disabled, apply }: Props) {
  const [target, setTarget] = useState("");
  const [x, setX] = useState("");
  const [y, setY] = useState("");
  const [mode, setMode] = useState<"ground" | "flight">("ground");
  const [seriesCap, setSeriesCap] = useState("");
  const [affliction, setAffliction] = useState("");
  const [finishTarget, setFinishTarget] = useState("");
  const [finishMode, setFinishMode] = useState<FinishingAttackMode>("routine");
  const [confirmLethal, setConfirmLethal] = useState(false);
  const { state, session } = encounter;
  const participantId = state.activeParticipantId;
  const actor = participantId ? state.participants[participantId] : undefined;
  const isGM = isAdministrator && (encounter.tabletop === true || userId === encounter.adminId);
  if (!state.started || !session || !participantId || !actor?.characterId || actor.kind === "object" ||
      (!isGM && getEncounterParticipantUserId(actor) !== userId)) return null;
  const targets = Object.values(state.participants).filter((row) =>
    row.id !== participantId && row.kind !== "object" && !!row.characterId && !!row.position);
  const base = { participantId, expectedVersion: encounter.version };
  const recovery = state.recoverUsedByParticipant?.[participantId];
  const choices = listEncounterRecoverChoices(state, session, participantId);
  const effects = choices.includes("resistance") ? listRecoverAfflictions(state, session, participantId) : [];
  const selected = effects.find(({ schedule }) => schedule.id === affliction) ??
    (effects.length === 1 ? effects[0] : undefined);
  const last = state.lastSlam?.actorId === participantId ? state.lastSlam : undefined;
  const pos = { x: Number(x), y: Number(y) };
  const boundedPosition = x !== "" && y !== "" && Number.isSafeInteger(pos.x) && Number.isSafeInteger(pos.y);
  const cap = seriesCap === "" ? undefined : Number(seriesCap);
  const validCap = cap === undefined || (Number.isSafeInteger(cap) && cap >= 0 && cap <= 100);
  const finishOptions = targets.filter(({ id }) => getActiveDefenseCondition(session, id) === "indefeso" ||
    getEncounterGrabDefense(state, id) === "defenseless");
  const finishing = state.lastFinishingAttack?.attackerId === participantId ? state.lastFinishingAttack : undefined;
  const canFinish = finishOptions.some(({ id }) => id === finishTarget) && !!state.actionsByParticipant[participantId]?.standard &&
    (finishMode !== "lethal" || (isGM && confirmLethal));
  const ready = !!actor.position && targets.some(({ id }) => id === target) && boundedPosition &&
    validCap && !!state.actionsByParticipant[participantId]?.standard;

  return <div className="grid min-w-0 gap-2">
    {(choices.length > 0 || !!recovery) && <details className="min-w-0 rounded-md border px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">Recuperar</summary>
      <div className="mt-2 grid gap-2 text-sm">
        {recovery ? <p role="status" className="text-muted-foreground">Já usado neste conflito.
          {recovery.resistance ? recovery.resistance === "ended" ? " A Aflição terminou." : " A Aflição continua." : ""}
          {session.participants[participantId]?.recoverDefenseGuard ? " Esquiva e Aparar +2 até o início do próximo turno." : ""}</p> : <>
          <p className="text-muted-foreground">Use o turno inteiro uma vez por conflito. Até seu próximo turno, Esquiva e Aparar ganham +2.</p>
          <div className="flex flex-wrap gap-2">
            {choices.includes("damage") && <Button type="button" size="sm" disabled={disabled} onClick={() =>
              void apply({ ...base, type: "recover-in-conflict", choice: "damage" })}>Remover o pior nível de Dano</Button>}
            {choices.includes("fatigue") && <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() =>
              void apply({ ...base, type: "recover-in-conflict", choice: "fatigue" })}>Reduzir fadiga</Button>}
          </div>
          {!!effects.length && <>
            <label className="grid min-w-0 gap-1">Aflição vigente
              <NativeSelect className={field} value={selected?.schedule.id ?? ""} onChange={({ target }) => setAffliction(target.value)}>
                <option value="">Selecione uma Aflição</option>
                {effects.map(({ schedule, label }) => <option key={schedule.id} value={schedule.id}>{label}</option>)}
              </NativeSelect>
            </label>
            <Button type="button" size="sm" variant="outline" className="justify-self-start" disabled={disabled || !selected}
              onClick={() => { if (selected) void apply({ ...base, type: "recover-in-conflict", choice: "resistance", scheduleId: selected.schedule.id }); }}>
                Fazer resistência adicional
            </Button>
          </>}
        </>}
      </div>
    </details>}
    {(!!finishing || (!!actor.position && finishOptions.length > 0)) && <details className="min-w-0 rounded-md border px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">Finalização desarmada</summary>
      <div className="mt-2 grid min-w-0 gap-2 text-sm">
        <p className="text-muted-foreground">Escolha um alvo indefeso ao alcance. A rotina evita a rolagem; um acerto rolado é crítico quando a regra permite.</p>
        {finishing && <p role="status">{finishing.outcome === "miss" ? "Errou." : finishing.defeated
          ? "Desfecho letal confirmado." : finishing.critical ? "Acerto crítico." : "Acertou."}</p>}
        <label className="grid gap-1">Alvo indefeso
          <NativeSelect className={field} value={finishTarget} onChange={({ target }) => { setFinishTarget(target.value); setConfirmLethal(false); }}>
            <option value="">Selecione um alvo</option>
            {finishOptions.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </NativeSelect>
        </label>
        <label className="grid gap-1">Modo da finalização
          <NativeSelect className={field} value={finishMode} onChange={({ target }) => {
            const choice = target.value;
            if (choice === "routine" || choice === "rolled" || (isGM && choice === "lethal")) setFinishMode(choice);
            setConfirmLethal(false);
          }}>
            <option value="routine">Ataque de rotina</option><option value="rolled">Ataque rolado</option>
            {isGM && <option value="lethal">Ataque rolado com intenção letal</option>}
          </NativeSelect>
        </label>
        {isGM && finishMode === "lethal" && <label className="flex items-start gap-2">
          <Checkbox checked={confirmLethal} onCheckedChange={(state) => setConfirmLethal((state === true))} />
          Confirmo o desfecho letal se a resistência falhar por três graus.
        </label>}
        <Button type="button" size="sm" className="justify-self-start" disabled={!canFinish || disabled}
          onClick={() => void apply({ ...base, type: "finishing-attack", targetId: finishTarget, resolution: finishMode })}>Executar finalização</Button>
      </div>
    </details>}
    {(!!last || (!!actor.position && targets.length > 0)) && <details className="min-w-0 rounded-md border px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">Investida de colisão</summary>
      <div className="mt-2 grid min-w-0 gap-2 text-sm">
        <p className="text-muted-foreground">Avance em linha reta até perto do alvo. Um acerto também pode causar impacto em quem investe.</p>
        {last && <p role="status" className="break-words rounded-md border px-2 py-1.5">
          {last.outcome === "hit" ? "Acertou" : "Errou"} · Dano {last.rank}.
          {last.recoil?.outcome === "immune" ? " Imune ao próprio impacto." :
            last.recoil ? ` Impacto próprio: ${last.recoil.outcome === "resisted" ? "resistiu" : "falhou"} na CD ${last.recoil.difficulty}.` : ""}
        </p>}
        <label className="grid gap-1">Alvo
          <NativeSelect className={field} value={target} onChange={({ target: element }) => setTarget(element.value)}>
            <option value="">Selecione o alvo</option>
            {targets.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </NativeSelect>
        </label>
        <div className="grid min-w-0 grid-cols-2 gap-2">
          <label className="grid min-w-0 gap-1">Destino X<Input className={field} type="number" value={x} onChange={({ target }) => setX(target.value)} /></label>
          <label className="grid min-w-0 gap-1">Destino Y<Input className={field} type="number" value={y} onChange={({ target }) => setY(target.value)} /></label>
        </div>
        <label className="grid gap-1">Deslocamento
          <NativeSelect className={field} value={mode} onChange={({ target }) => setMode(target.value === "flight" ? "flight" : "ground")}>
            <option value="ground">Terrestre</option><option value="flight">Voo ativo</option>
          </NativeSelect>
        </label>
        {isGM && <label className="grid gap-1">Limite de Dano da série (opcional)
          <Input className={field} type="number" min={0} max={100} value={seriesCap} onChange={({ target }) => setSeriesCap(target.value)} />
        </label>}
        <Button type="button" size="sm" className="justify-self-start" disabled={!ready || disabled} onClick={() => void apply({
          ...base, type: "slam-attack", targetId: target, destination: pos, movementMode: mode,
          ...(isGM && cap !== undefined ? { seriesCap: cap } : {}),
        })}>Executar colisão</Button>
      </div>
    </details>}
  </div>;
}
