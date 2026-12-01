"use client";

import { NativeSelect } from "@/components/ui/native-select";
import React, { useId } from "react";
import type { EffectOptions } from "../types";

const TYPES = [
  ["visual", "Visual"], ["auditory", "Auditivo"], ["olfactory", "Olfativo"],
  ["tactile", "Tátil"], ["radio", "Rádio"], ["mental", "Mental"], ["special", "Especial"],
] as const;

interface Props {
  options: EffectOptions;
  rank: number;
  onChange: (options: EffectOptions) => void;
}
type PowerKind = "sentidos" | "camuflagem" | "sentido-remoto" | "comunicacao" | "ilusao" | "compreender";

function autoEntries(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function SensoryScopeOptions({ options, rank, onChange, kind }: Props & { kind: PowerKind }) {
  const id = useId();
  const allocation = options.selections;
  const languages = allocation && typeof allocation === "object" && Object.hasOwn(allocation, "idiomas")
    ? (allocation as Record<string, unknown>).idiomas : undefined;
  const selectedAllocation = autoEntries(allocation);
  const items: ReadonlyArray<readonly [string, string]> = kind === "sentidos"
    ? [
        ...(selectedAllocation.acurado === 2 ? [["normal-hearing", "Audição comum precisa"] as const] : []),
        ...(selectedAllocation["contra-ataca-ilusao"] === 2 ? [["counter-illusion-visual", "Visão que detecta ilusões"] as const] : []),
      ]
    : kind === "compreender"
    ? [
        ...(languages === 1 ? [
          ["speak-language", "Falar idiomas"] as const,
          ["understand-language", "Compreender idiomas"] as const,
        ] : []),
        ...(languages === 2 ? [["speak-and-understand-languages", "Falar e compreender idiomas"] as const] : []),
        ...(languages === 3 ? [["universal-language-speech", "Ser compreendido em qualquer idioma"] as const] : []),
        ...(languages === 2 || languages === 3 || languages === 4 ? [
          ["read-comprehended-language", "Ler idiomas compreendidos"] as const,
        ] : []),
      ]
    : kind === "camuflagem"
      ? [
          ...(rank === 1 ? [["normal-hearing", "Audição comum"] as const] : []),
          ...(rank === 2 ? [["normal-sight", "Visão comum"] as const,
            ...TYPES.filter(([value]) => value !== "visual" && value !== "tactile")] : []),
          ...(rank === 4 ? [["visual", "Todos os sentidos visuais"] as const] : []),
        ]
      : TYPES;
  const variablePrice = kind === "ilusao" || kind === "sentido-remoto";
  const expectedPrice = typeof options.ppCost === "number" ? options.ppCost : 1;
  const saved = typeof options.encounterSensoryScope === "string" ? options.encounterSensoryScope : "";
  const fitsRankAndPrice = (value: string) => !variablePrice || (value === "visual" ? 2 : 1) === expectedPrice;
  const selectable = items.some(([value]) => value === saved && fitsRankAndPrice(value));
  const label = kind === "compreender" ? "Uso dos idiomas no encontro" : "Sentido usado no encontro";

  return <div className="grid gap-2">
    <label htmlFor={id} className="text-sm font-medium text-zinc-100">{label}</label>
    <NativeSelect id={id} aria-describedby={id + "-help"}
      className="min-h-10 w-full min-w-0 rounded-md border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100"
      value={selectable ? saved : ""}
      onChange={({ target }) => {
        const next = { ...options };
        if (target.value && items.some(([value]) => value === target.value && fitsRankAndPrice(value))) {
          next.encounterSensoryScope = target.value;
        } else delete next.encounterSensoryScope;
        onChange(next);
      }}>
      <option value="">Deixar para o mestre</option>
      {items.map(([value, label]) => <option key={value} value={value} disabled={!fitsRankAndPrice(value)}>
        {label}{variablePrice ? (value === "visual" ? " (2 PP/graduação)" : " (1 PP/graduação)") : ""}
      </option>)}
    </NativeSelect>
    <p id={id + "-help"} className="text-xs leading-relaxed text-zinc-400">
      {kind === "compreender"
        ? "A opção precisa corresponder aos pontos distribuídos em Idiomas."
        : kind === "sentidos" ? "Vincule a melhoria comprada ao sentido usado. Rádio já funciona sem configuração adicional."
        : kind === "camuflagem"
          ? "Só aparecem sentidos compatíveis com a graduação atual."
          : variablePrice ? "Escolha um único tipo de sentido com o custo já definido na ficha."
            : "O destinatário precisa receber o meio escolhido e compreender a mensagem."}
    </p>
  </div>;
}

export const CamuflagemScopeOptions = (props: Props) => <SensoryScopeOptions {...props} kind="camuflagem" />;
export const RemoteScopeOptions = (props: Props) => <SensoryScopeOptions {...props} kind="sentido-remoto" />;
export const CommunicationScopeOptions = (props: Props) => <SensoryScopeOptions {...props} kind="comunicacao" />;
export const IllusionScopeOptions = (props: Props) => <SensoryScopeOptions {...props} kind="ilusao" />;
