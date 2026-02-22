"use client";

import { FC, useMemo } from "react";
import { EffectOptions } from "../types";
import {
  AFLICAO_GRAU_1_CONDICOES,
  AFLICAO_GRAU_2_CONDICOES,
  AFLICAO_GRAU_3_CONDICOES,
  AFLICAO_TESTES_RESISTENCIA,
} from "@/lib/powers/effect-constants";

interface AflicaoOptionsProps {
  options: EffectOptions;
  rank: number;
  onChange: (opts: EffectOptions) => void;
}

const TESTE_LABEL_BY_ID = Object.fromEntries(
  AFLICAO_TESTES_RESISTENCIA.map((item) => [item.id, item.label]),
) as Record<string, string>;

const DEGREE_CONFIG = [
  {
    key: "aflicaoGrau1",
    title: "Falha (1 grau)",
    options: AFLICAO_GRAU_1_CONDICOES,
  },
  {
    key: "aflicaoGrau2",
    title: "Falha (2 graus)",
    options: AFLICAO_GRAU_2_CONDICOES,
  },
  {
    key: "aflicaoGrau3",
    title: "Falha (3 graus)",
    options: AFLICAO_GRAU_3_CONDICOES,
  },
] as const;

export const AflicaoOptions: FC<AflicaoOptionsProps> = ({
  options,
  rank,
  onChange,
}) => {
  const resistenciaId =
    (options.aflicaoResistencia as string | undefined) || "fortitude";

  const cd = useMemo(() => (rank || 1) + 10, [rank]);

  const setField = (field: string, value: string) => {
    onChange({ ...options, [field]: value });
  };

  return (
    <div className="space-y-2.5">
      <div className="p-2 rounded-md border border-blue-500/20 bg-blue-500/5">
        <p className="text-[9px] font-black uppercase tracking-[0.12em] text-blue-300 mb-1.5">
          Teste de Salvamento
        </p>

        <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
          <div className="space-y-1">
            <label className="text-[9px] text-muted-foreground font-bold uppercase tracking-[0.1em]">
              Resistência
            </label>
            <select
              value={resistenciaId}
              onChange={(e) => setField("aflicaoResistencia", e.target.value)}
              className="w-full h-8 px-2 bg-background/50 border border-white/10 text-[11px] text-foreground outline-none focus:border-blue-500/40"
            >
              {AFLICAO_TESTES_RESISTENCIA.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="px-2.5 py-1 border border-blue-500/20 bg-blue-500/10 text-right">
            <p className="text-[8px] uppercase tracking-[0.12em] text-blue-300/80 font-bold">
              CD
            </p>
            <p className="text-sm leading-none font-black text-blue-300">
              {cd}
            </p>
          </div>
        </div>

        <p className="text-[10px] text-blue-100/80 mt-1.5 leading-tight">
          {TESTE_LABEL_BY_ID[resistenciaId]} contra CD {cd} (Graduação + 10).
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2">
        {DEGREE_CONFIG.map((degree) => {
          const selectedValue =
            (options[degree.key] as string | undefined) || degree.options[0].id;

          return (
            <div
              key={degree.key}
              className="p-2 rounded border border-white/10 bg-background/30 space-y-1.5"
            >
              <p className="text-[9px] font-black uppercase tracking-[0.1em] text-zinc-300">
                {degree.title}
              </p>

              <select
                value={selectedValue}
                onChange={(e) => setField(degree.key, e.target.value)}
                className="w-full h-7 px-2 bg-background/50 border border-white/10 text-[11px] text-foreground outline-none focus:border-blue-500/40"
              >
                {degree.options.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>
    </div>
  );
};
