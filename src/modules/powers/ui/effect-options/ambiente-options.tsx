"use client";

import { FC, useMemo } from "react";
import { EffectOptions } from "../types";
import { AMBIENTE_SUBS } from "@/lib/powers/effect-constants";
import { EnvironmentScopeOptions } from "./scene-control-scope-options";
import { EffectOptionsTemplate } from "./effect-options-template";

interface AmbienteOptionsProps {
  options: EffectOptions;
  rank: number;
  onChange: (opts: EffectOptions) => void;
}

export const AmbienteOptions: FC<AmbienteOptionsProps> = ({
  options,
  rank,
  onChange,
}) => {
  const config = useMemo(
    () => ({
      title: "Distribuição Ambiental",
      unitLabels: {
        singular: "Graduação",
        plural: "Graduações",
      },
      color: "emerald",
      completeLabel: "Estabilizado",
    }),
    [],
  );

  const legacy = !!options.selections && Object.keys(options.selections).length > 0;
  return (
    <div className="grid gap-4">
      <EnvironmentScopeOptions options={options} rank={rank} onChange={onChange} />
      {legacy && (
        <details className="rounded-md border border-zinc-700 p-3">
          <summary className="cursor-pointer text-sm">Distribuição anterior da ficha</summary>
          <p className="my-2 text-xs text-zinc-400">Estes dados anteriores não ativam um efeito no encontro.</p>
          <EffectOptionsTemplate options={options} rank={rank} onChange={onChange} subOptions={AMBIENTE_SUBS} config={config} />
        </details>
      )}
    </div>
  );
};
