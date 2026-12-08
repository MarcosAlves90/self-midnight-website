"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { SheetQuicknessOption } from "@/modules/power-uses/domain/quickness-sheet-profile";
import { normalizeQuicknessTaskId } from "@/modules/power-uses/domain/quickness-sheet-profile";
import { getHandbookCalendarDuration, getHandbookTimeRankSeconds, MAX_PUBLISHED_TIME_RANK, MIN_PUBLISHED_TIME_RANK, resolveQuicknessTaskDuration } from "@/modules/power-uses/domain/quickness-task-duration";

const ranks = Array.from(
  { length: MAX_PUBLISHED_TIME_RANK - MIN_PUBLISHED_TIME_RANK + 1 },
  (_, index) => index + MIN_PUBLISHED_TIME_RANK,
);
const duration = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
function labelForRank(rank: number): string {
  const calendar = getHandbookCalendarDuration(rank);
  if (calendar) {
    const [amount, unit] = calendar;
    const word = unit === "month" ? (amount === 1 ? "mês" : "meses") : (amount === 1 ? "ano" : "anos");
    return `${duration.format(amount)} ${word}`;
  }
  const seconds = getHandbookTimeRankSeconds(rank);
  if (seconds === undefined) return rank < -5 ? "menos de 0,125 s" : `graduação ${rank}`;
  if (seconds < 60) return `${duration.format(seconds)} s`;
  if (seconds < 3600) return `${duration.format(seconds / 60)} min`;
  if (seconds < 86400) return `${duration.format(seconds / 3600)} h`;
  if (seconds < 604800) return `${duration.format(seconds / 86400)} dia(s)`;
  return `${duration.format(seconds / 604800)} sem.`;
}

export function QuicknessTaskFields({ options, routineEligible, movement }: {
  options: readonly SheetQuicknessOption[];
  routineEligible: boolean;
  movement: boolean;
}) {
  const [powerId, setPowerId] = useState("");
  const [rank, setRank] = useState("");
  const [taskType, setTaskType] = useState<"physical" | "mental" | "">("");
  const [taskName, setTaskName] = useState("");
  const [routineConfirmed, setRoutineConfirmed] = useState(false);
  if (!options.length) return null;
  const selected = options.find((power) => power.powerId === powerId);
  const taskIsNamed = selected?.scope?.kind === "task";
  const result = selected?.scope && rank && (movement || taskType)
    ? resolveQuicknessTaskDuration({
        normalTimeRank: Number(rank),
        routineEligible: routineEligible && routineConfirmed,
        task: { type: movement ? "movement" : taskType || "physical", id: normalizeQuicknessTaskId(taskName) },
        quickness: { effectiveRank: selected.effectiveRank, scope: selected.scope },
      })
    : undefined;
  return <details className="rounded-md border border-border p-3">
    <summary className="cursor-pointer text-sm font-medium">Estimar duração com Rapidez</summary>
    <div className="mt-3 grid gap-3">
      <p className="text-xs text-muted-foreground">
        Escolha um poder disponível e a duração normal definida pelo mestre. Isso não faz o teste nem gasta ações.
      </p>
      <label className="grid gap-1 text-sm">
        Poder usado
        <NativeSelect value={powerId} onChange={({ target }) => { setPowerId(target.value); setRoutineConfirmed(false); }}>
          <option value="">Selecionar poder</option>
          {options.map((option) => <option key={option.powerId} value={option.powerId}>
            {option.label} · graduação {option.effectiveRank}
          </option>)}
        </NativeSelect>
      </label>
      {selected && !selected.scope && <p role="status" className="text-sm">
        O escopo desta Rapidez precisa ser definido na ficha antes do cálculo.
      </p>}
      {selected?.scope && movement && <p role="status" className="text-sm">Rapidez não acelera deslocamento.</p>}
      {selected?.scope && !movement && <>
        <label className="grid gap-1 text-sm">
          Tipo de tarefa
          <NativeSelect value={taskType} onChange={({ target }) => {
            setTaskType(target.value === "mental" ? "mental" : target.value === "physical" ? "physical" : "");
            setRoutineConfirmed(false);
          }}>
            <option value="">Selecionar tipo</option>
            <option value="physical">Física</option>
            <option value="mental">Mental</option>
          </NativeSelect>
        </label>
        {taskIsNamed && <label className="grid gap-1 text-sm">Nome da tarefa
          <Input value={taskName} maxLength={120} onChange={({ target }) => { setTaskName(target.value); setRoutineConfirmed(false); }} />
        </label>}
        <label className="grid gap-1 text-sm">
          Duração normal
          <NativeSelect value={rank} onChange={({ target }) => setRank(target.value)}>
            <option value="">Não definida</option>
            {ranks.map((value) => <option key={value} value={String(value)}>{labelForRank(value)} · graduação {value}</option>)}
          </NativeSelect>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={routineConfirmed && routineEligible} disabled={!routineEligible}
            onCheckedChange={(checked) => setRoutineConfirmed(checked === true)} />
          O mestre confirmou que esta tarefa pode ser rotineira
        </label>
        {result?.kind === "accelerated" && <p role="status" className="text-sm">
          Duração estimada: <strong>{labelForRank(result.timeRank)}</strong> (graduação {result.timeRank}).
          {result.freeActionNeedsApproval && <> O mestre pode tratar como ação livre.</>}
        </p>}
        {result?.kind === "unchanged" && <p role="status" className="text-sm">
          {result.reason === "not-routine" ? (routineEligible ? "Confirme que a tarefa pode ser rotineira." : "Este teste não pode ser rotineiro.") : "A tarefa não está no escopo desta Rapidez."} A duração não muda.
        </p>}
      </>}
    </div>
  </details>;
}
