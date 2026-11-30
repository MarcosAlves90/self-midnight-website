"use client";

import { FC, useMemo } from "react";
import { EffectOptions } from "../types";
import { SENTIDOS_SUBS } from "@/lib/powers/effect-constants";
import { SensoryScopeOptions } from "./sensory-scope-options";
import { EffectOptionsTemplate } from "./effect-options-template";

interface SentidosOptionsProps {
  options: EffectOptions;
  rank: number;
  onChange: (opts: EffectOptions) => void;
}

export const SentidosOptions: FC<SentidosOptionsProps> = ({
  options,
  rank,
  onChange,
}) => {
  const config = useMemo(
    () => ({
      title: "Distribuição Sensorial",
      unitLabels: {
        singular: "Ponto",
        plural: "Pontos",
      },
      color: "indigo",
      completeLabel: "Calibrado",
    }),
    [],
  );

  return (
    <div className="grid gap-4">
    <EffectOptionsTemplate
      options={options}
      rank={rank}
      onChange={onChange}
      subOptions={SENTIDOS_SUBS}
      config={config}
    />
    <SensoryScopeOptions kind="sentidos" options={options} rank={rank} onChange={onChange} />
    </div>
  );
};
