"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import React, { useId } from "react";
import type { EffectOptions } from "../types";

type Props = { options: EffectOptions; rank: number; onChange: (next: EffectOptions) => void };
const field = "min-h-10 w-full min-w-0 rounded-md border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100";
const modes = [
  ["heat", "Calor"], ["cold", "Frio"], ["light", "Luz"],
  ["impeded-movement", "Movimento impedido"], ["visibility", "Visibilidade reduzida"],
] as const;

export function EnvironmentScopeOptions({ options, onChange }: Props) {
  const id = useId();
  return <div className="grid gap-2">
    <label htmlFor={id} className="text-sm font-medium text-zinc-100">Efeito aplicado no encontro</label>
    <NativeSelect id={id} className={field} value={typeof options.sceneEnvironmentMode === "string" ? options.sceneEnvironmentMode : ""}
      onChange={({ target }) => {
        const next = { ...options };
        if (modes.some(([key]) => key === target.value)) {
          next.sceneEnvironmentMode = target.value;
          if (next.ppCost !== 1 && next.ppCost !== 2) next.ppCost = 1;
        } else delete next.sceneEnvironmentMode;
        onChange(next);
      }}>
      <option value="">Deixar para o mestre</option>
      {modes.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </NativeSelect>
    {typeof options.sceneEnvironmentMode === "string" && <label className="grid gap-1 text-sm font-medium">
      Intensidade
      <NativeSelect className={field} value={options.ppCost === 2 ? "2" : "1"}
        onChange={({ target }) => onChange({ ...options, ppCost: target.value === "2" ? 2 : 1 })}>
        <option value="1">Básica · 1 PP por graduação</option>
        <option value="2">Maior · 2 PP por graduação</option>
      </NativeSelect>
    </label>}
    <p className="text-xs leading-relaxed text-zinc-400">Um efeito por perfil básico. A graduação define o raio a partir do titular.</p>
  </div>;
}

export function SummonScopeOptions({ options, onChange }: Props) {
  return <label className="grid gap-2 text-sm font-medium text-zinc-100">ID da ficha do capanga
    <Input className={field} value={typeof options.summonTemplateId === "string" ? options.summonTemplateId : ""}
      maxLength={320} spellCheck={false} onChange={({ target }) => {
        const next = { ...options };
        if (target.value.trim()) next.summonTemplateId = target.value.trim();
        else delete next.summonTemplateId;
        onChange(next);
      }} />
    <span className="text-xs font-normal text-zinc-400">Use a ficha que o mestre salvou como modelo de capanga na preparação da campanha.</span>
  </label>;
}

export function VariableScopeOptions({ options, onChange }: Props) {
  return <label className="grid gap-2 text-sm font-medium text-zinc-100">Escopo da adaptação
    <NativeSelect className={field} value={typeof options.variableScope === "string" ? options.variableScope : ""}
      onChange={({ target }) => {
        const next = { ...options };
        if (target.value) next.variableScope = target.value;
        else delete next.variableScope;
        onChange(next);
      }}>
      <option value="">Deixar para o mestre</option>
      <option value="adaptação-motora">Motora: Força, Agilidade ou Destreza</option>
      <option value="adaptação-vital">Vital: Vigor</option>
      <option value="adaptação-mental">Mental: Intelecto, Prontidão ou Presença</option>
    </NativeSelect>
    <span className="text-xs font-normal text-zinc-400">O mestre aprova a configuração no encontro. Cada graduação fornece 5 PP ao repertório.</span>
  </label>;
}
