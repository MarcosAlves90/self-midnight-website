"use client";

import { FC, useMemo } from "react";
import { EffectOptions } from "../types";
import { AMBIENTE_SUBS } from "@/lib/powers/effect-constants";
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
    <EffectOptionsTemplate
      options={options}
      rank={rank}
      onChange={onChange}
      subOptions={AMBIENTE_SUBS}
      config={config}
    />
  );
};

