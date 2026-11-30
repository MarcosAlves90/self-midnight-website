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

  return (
    <div className="grid gap-4">
    <EffectOptionsTemplate
      options={options}
      rank={rank}
      onChange={onChange}
      subOptions={AMBIENTE_SUBS}
      config={config}
    />
    <EnvironmentScopeOptions options={options} rank={rank} onChange={onChange} />
    </div>
  );
};
