"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { EffectOptions } from "../types";

export function QuicknessOptions({ options, onChange }: {
  options: EffectOptions;
  onChange: (options: EffectOptions) => void;
}) {
  const mode = typeof options.quicknessScope === "string" ? options.quicknessScope : "";
  return <div className="grid gap-3">
    <label className="grid gap-1 text-sm">
      Tarefas cobertas pela Rapidez
      <NativeSelect value={mode} onChange={({ target }) => {
        const next = { ...options };
        if (target.value) next.quicknessScope = target.value;
        else delete next.quicknessScope;
        if (target.value !== "task") delete next.quicknessTask;
        onChange(next);
      }}>
        <option value="">Sem restrição registrada</option>
        <option value="physical">Apenas físicas</option>
        <option value="mental">Apenas mentais</option>
        <option value="task">Uma tarefa específica</option>
      </NativeSelect>
    </label>
    {mode === "task" && <label className="grid gap-1 text-sm">
      Nome da tarefa
      <Input value={typeof options.quicknessTask === "string" ? options.quicknessTask : ""}
        maxLength={120} onChange={({ target }) => onChange({ ...options, quicknessTask: target.value })} />
    </label>}
    <p className="text-xs text-muted-foreground">
      Registre aqui o escopo aprovado pelo mestre. Este campo não altera o custo do poder.
    </p>
  </div>;
}
