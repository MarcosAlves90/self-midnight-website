"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { FC } from "react";
import { CHARACTER_DEFENSE_IDS } from "@/modules/character-defense";
import { EffectOptions } from "../types";

interface EnfraquecerOptionsProps {
  options: EffectOptions;
  rank: number;
  onChange: (opts: EffectOptions) => void;
}

const RESISTANCES = [
  { id: "fortitude", label: "Fortitude" },
  { id: "vontade", label: "Vontade" },
] as const;

export const EnfraquecerOptions: FC<EnfraquecerOptionsProps> = ({
  options,
  rank,
  onChange,
}) => {
  const resistance =
    typeof options.enfraquecerResistencia === "string"
      ? options.enfraquecerResistencia
      : "fortitude";
  const trait =
    typeof options.enfraquecerAlvo === "string" ? options.enfraquecerAlvo : "";

  return (
    <div className="space-y-2.5">
      <div className="p-2 border border-amber-500/20 bg-amber-500/5">
        <p className="text-[9px] font-black uppercase tracking-[0.12em] text-amber-300 mb-1.5">
          Teste de Salvamento
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="text-[9px] text-muted-foreground font-bold uppercase tracking-[0.1em]">
              Resistência
            </span>
            <NativeSelect
              value={resistance}
              onChange={(event) =>
                onChange({
                  ...options,
                  enfraquecerResistencia: event.target.value,
                })
              }
              className="w-full h-8 px-2 bg-background/50 border border-white/10 text-[11px] text-foreground outline-none focus:border-amber-500/40"
            >
              {RESISTANCES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </NativeSelect>
          </label>

          <label className="space-y-1">
            <span className="text-[9px] text-muted-foreground font-bold uppercase tracking-[0.1em]">
              ID da característica afetada
            </span>
            <Input
              value={trait}
              list="enfraquecer-target-options"
              onChange={(event) =>
                onChange({ ...options, enfraquecerAlvo: event.target.value })
              }
              placeholder="ex.: FOR"
              className="w-full h-8 px-2 bg-background/50 border border-white/10 text-[11px] text-foreground outline-none focus:border-amber-500/40"
            />
            <datalist id="enfraquecer-target-options">
              {CHARACTER_DEFENSE_IDS.map((defenseId) => (
                <option key={defenseId} value={defenseId} />
              ))}
            </datalist>
          </label>
        </div>
        <p className="text-[10px] text-muted-foreground mt-2">
          CD {rank + 10}. A falha perde pontos iguais à margem, até o máximo de{" "}
          {rank} pontos; 1 ponto retorna no fim de cada turno do alvo.
        </p>
      </div>
    </div>
  );
};
