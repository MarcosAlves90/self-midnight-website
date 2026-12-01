"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FASCINATE_SKILLS, isFascinateSkill, type FascinateSkill } from "@/modules/advantages/domain/fascinate-focus";
import { getActiveFascinateTargets, type FascinateCommand } from "@/modules/encounter-session-state/application/execute-fascinate";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterFascinate({ encounter, onApply, isApplying }: {
  encounter: EncounterDocument; onApply: (event: FascinateCommand) => Promise<void>; isApplying?: boolean;
}) {
  const [skill, setSkill] = useState<FascinateSkill | "expertise" | "">("");
  const [specialization, setSpecialization] = useState("");
  const [targets, setTargets] = useState<string[]>([]);
  const [safe, setSafe] = useState(false);
  const { state, session } = encounter;
  const actorId = state.activeParticipantId;
  if (encounter.status !== "active" || !state.started || !session || !actorId) return null;
  const actor = state.participants[actorId];
  const last = state.lastFascinate;
  const activeTargets = getActiveFascinateTargets(state, session, actorId);
  const active = activeTargets.length > 0;
  const performing = Object.values(state.participants).filter((entry) => entry.id !== actorId &&
    getActiveFascinateTargets(state, session, entry.id).length > 0);
  const candidates = Object.values(state.participants).filter((entry) => entry.id !== actorId &&
    entry.kind !== "object" && entry.characterId);
  if (!actor?.characterId || (!candidates.length && performing.length === 0)) return null;
  const chosen = targets.filter((target) => candidates.some((candidate) => candidate.id === target));
  const disabled = !!isApplying || !!state.interposeWindow;
  const busy = disabled || (state.actionsByParticipant[actorId]?.standard ?? 0) < 1;
  const canMaintain = active && state.fascinationByActor?.[actorId]?.lastMaintainedRound === state.round - 1;
  const base = { type: "fascinate", expectedVersion: encounter.version, participantId: actorId } as const;
  const control = "border-input bg-background min-h-11 min-w-0 w-full rounded-md border px-2 text-sm";

  return (
    <details className="min-w-0 rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-medium">Fascinar</summary>
      <div className="mt-3 grid min-w-0 gap-3">
        <p className="text-xs text-muted-foreground">
          Ação padrão para começar ou manter. Todos os alvos devem perceber e entender a mesma apresentação. Se houver perigo imediato, encerre-a.
        </p>
        {!active && <>
          <label className="grid gap-1 text-xs">Perícia escolhida na ficha
            <NativeSelect className={control} value={skill} disabled={busy} onChange={(event) => {
              const value = event.target.value;
              setSkill(value === "expertise" || isFascinateSkill(value) ? value : "");
            }}>
              <option value="">Selecione</option>
              {Object.entries(FASCINATE_SKILLS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
              <option value="expertise">Especialidade aprovada</option>
            </NativeSelect>
          </label>
          {skill === "expertise" && <label className="grid gap-1 text-xs">Nome da especialização
            <Input className={control} value={specialization} maxLength={100} disabled={busy}
              onChange={(event) => setSpecialization(event.target.value)} />
          </label>}
          <fieldset className="flex flex-wrap gap-x-3 gap-y-1 text-xs" disabled={busy}>
            <legend className="font-medium">Alvos da mesma apresentação</legend>
            {candidates.map((entry) => {
              const checked = chosen.includes(entry.id);
              return <label className="flex min-h-9 max-w-full items-center gap-2 break-words" key={entry.id}>
                <Checkbox checked={checked} disabled={!checked && chosen.length >= 12}
                  onCheckedChange={(state) => setTargets((state === true) ? [...chosen, entry.id] : chosen.filter((id) => id !== entry.id))} />
                {entry.label}
              </label>;
            })}
          </fieldset>
        </>}
        {(!active || canMaintain) && <label className="flex items-start gap-2 text-xs">
          <Checkbox className="mt-0.5" checked={safe} disabled={busy}
            onCheckedChange={(state) => setSafe((state === true))} />
          Confirmo que todos percebem a apresentação e não há perigo imediato.
        </label>}
        <div className="flex flex-wrap gap-2">
          {!active ? <Button type="button" variant="outline" className="min-h-11"
            disabled={busy || !safe || !chosen.length || !skill || (skill === "expertise" && !specialization.trim())}
            onClick={() => {
              if (!safe || !skill) return;
              setSafe(false);
              void onApply({ ...base, operation: "start", noImmediateDanger: true, targetIds: chosen,
                skill: skill === "expertise" ? { expertise: specialization.trim() } : { skillId: skill } });
            }}>Começar apresentação</Button> : <>
              <Button type="button" variant="outline" className="min-h-11" disabled={busy || !canMaintain || !safe}
                onClick={() => { setSafe(false); void onApply({ ...base, operation: "maintain", noImmediateDanger: true }); }}>
                Manter neste turno
              </Button>
              <Button type="button" variant="ghost" className="min-h-11" disabled={disabled}
                onClick={() => void onApply({ ...base, operation: "stop" })}>Encerrar</Button>
            </>}
        </div>
        {performing.length > 0 && <ul className="grid gap-1 text-xs">
          {performing.map((entry) => <li key={entry.id} className="flex flex-wrap items-center gap-2">
            {entry.label} mantém uma apresentação.
            <Button type="button" variant="ghost" className="min-h-11" disabled={disabled}
              onClick={() => void onApply({ ...base, participantId: entry.id, operation: "stop" })}>Encerrar apresentação</Button>
          </li>)}
        </ul>}
        {last && <p role="status" className="break-words rounded-md bg-muted/40 p-2 text-xs">
          {last.outcome === "stopped" ? "Apresentação encerrada." : last.targets.map((item) =>
            `${state.participants[item.participantId]?.label ?? "Alvo"}: ${item.outcome === "entranced" ? "fascinado" : "resistiu"}`).join("; ")}
        </p>}
      </div>
    </details>
  );
}
