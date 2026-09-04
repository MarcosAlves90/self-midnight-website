"use client";

import { FC } from "react";
import { EffectOptions } from "./types";
import { EFFECT_OPTIONS_REGISTRY } from "./effect-options/registry";

interface EffectSpecificOptionsProps {
  effectId: string;
  options?: EffectOptions;
  rank?: number;
  onChange: (opts: EffectOptions) => void;
  extraConditionCount?: number;
  maxAfflictionDegree?: number;
}

const EffectSpecificOptions: FC<EffectSpecificOptionsProps> = ({
  effectId,
  options = {},
  rank = 1,
  onChange,
  extraConditionCount = 0,
  maxAfflictionDegree = 3,
}) => {
  const config = EFFECT_OPTIONS_REGISTRY[effectId];

  if (!config || !config.component) {
    return null;
  }

  const { component: OptionsComponent, title, infoTip } = config;

  return (
    <div className="space-y-6">
      <div className="space-y-1.5 border-b border-zinc-800/50 pb-4">
        <h5 className="text-[11px] font-black uppercase tracking-[0.15em] text-zinc-100 flex items-center gap-2">
          <span className="w-1 h-3 bg-zinc-500 inline-block"></span>
          {title}
        </h5>
        <p className="text-[10px] text-zinc-400 leading-relaxed max-w-2xl pl-3 border-l border-zinc-800/50">
          {infoTip}
        </p>
      </div>
      <div className="pl-1">
        <OptionsComponent
          options={options}
          rank={rank}
          onChange={onChange}
          extraConditionCount={extraConditionCount}
          maxAfflictionDegree={maxAfflictionDegree}
        />
      </div>
    </div>
  );
};

export default EffectSpecificOptions;
