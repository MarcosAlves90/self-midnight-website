"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { isAfflictionContextualNature } from "@/modules/advantages/domain/affliction-advantage-context";
import { FC, useEffect, useMemo } from "react";
import { EffectOptions } from "../types";
import {
  normalizeAfflictionExtraConditions,
  updateAfflictionExtraCondition,
} from "./aflicao-option-values";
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
  extraConditionCount?: number;
  maxAfflictionDegree?: number;
}

const TESTE_LABEL_BY_ID = Object.fromEntries(
  AFLICAO_TESTES_RESISTENCIA.map((item) => [item.id, item.label]),
) as Record<string, string>;

const DEGREE_CONFIG = [
  {
    key: "aflicaoGrau1",
    extraKey: "aflicaoGrau1Extras",
    title: "Falha (1 grau)",
    options: AFLICAO_GRAU_1_CONDICOES,
  },
  {
    key: "aflicaoGrau2",
    extraKey: "aflicaoGrau2Extras",
    title: "Falha (2 graus)",
    options: AFLICAO_GRAU_2_CONDICOES,
  },
  {
    key: "aflicaoGrau3",
    extraKey: "aflicaoGrau3Extras",
    title: "Falha (3 graus)",
    options: AFLICAO_GRAU_3_CONDICOES,
  },
] as const;

export const AflicaoOptions: FC<AflicaoOptionsProps> = ({
  options,
  rank,
  onChange,
  extraConditionCount = 0,
  maxAfflictionDegree = 3,
}) => {
  const resistenciaId =
    (options.aflicaoResistencia as string | undefined) || "fortitude";

  const cd = useMemo(() => (rank || 1) + 10, [rank]);

  const setField = (field: string, value: string) => {
    onChange({ ...options, [field]: value });
  };

  useEffect(() => {
    const nextOptions = { ...options };
    let changed = false;

    for (const degree of DEGREE_CONFIG) {
      if (extraConditionCount === 0) {
        if (
          Object.prototype.hasOwnProperty.call(nextOptions, degree.extraKey)
        ) {
          delete nextOptions[degree.extraKey];
          changed = true;
        }
        continue;
      }

      const normalized = normalizeAfflictionExtraConditions(
        options,
        degree,
        extraConditionCount,
      );
      const current = options[degree.extraKey];
      const isCurrent =
        Array.isArray(current) &&
        current.length === normalized.length &&
        current.every((value, index) => value === normalized[index]);

      if (!isCurrent) {
        nextOptions[degree.extraKey] = normalized;
        changed = true;
      }
    }

    if (changed) onChange(nextOptions);
  }, [extraConditionCount, onChange, options]);

  return (
    <div className="space-y-2.5">
      <label className="grid gap-1 text-xs">
        Natureza específica da Aflição
        <NativeSelect className="border-input bg-background min-h-11 min-w-0 rounded-md border px-2 text-sm"
          value={isAfflictionContextualNature(options.aflicaoContextualNature) ? options.aflicaoContextualNature : ""}
          onChange={(event) => {
            const value = event.target.value;
            if (isAfflictionContextualNature(value)) onChange({ ...options, aflicaoContextualNature: value });
            else {
              const next = { ...options };
              delete next.aflicaoContextualNature;
              onChange(next);
            }
          }}>
          <option value="">Não se aplica</option>
          <option value="fear">Medo</option>
          <option value="memory-alteration">Alterar ou apagar memória</option>
        </NativeSelect>
        <span className="text-muted-foreground">Confirme com o mestre. Ataques diretos e áreas perceptivas usam esta classificação para Impassível e Memória Eidética.</span>
      </label>
      <div className="p-2 border border-rose-500/20 bg-rose-500/5">
        <p className="text-[9px] font-black uppercase tracking-[0.12em] text-rose-300 mb-1.5">
          Teste de Salvamento
        </p>

        <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
          <div className="space-y-1">
            <label className="text-[9px] text-muted-foreground font-bold uppercase tracking-[0.1em]">
              Resistência
            </label>
            <NativeSelect
              value={resistenciaId}
              onChange={(e) => setField("aflicaoResistencia", e.target.value)}
              className="w-full h-8 px-2 bg-background/50 border border-white/10 text-[11px] text-foreground outline-none focus:border-rose-500/40"
            >
              {AFLICAO_TESTES_RESISTENCIA.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="px-2.5 py-1 border border-rose-500/20 bg-rose-500/10 text-right">
            <p className="text-[8px] uppercase tracking-[0.12em] text-rose-300/80 font-bold">
              CD
            </p>
            <p className="text-sm leading-none font-black text-rose-300">
              {cd}
            </p>
          </div>
        </div>

        <p className="text-[10px] text-rose-100/80 mt-1.5 leading-tight">
          {TESTE_LABEL_BY_ID[resistenciaId]} contra CD {cd} (Graduação + 10).
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2">
        {DEGREE_CONFIG.slice(0, maxAfflictionDegree).map((degree) => {
          const selectedValue =
            (options[degree.key] as string | undefined) || degree.options[0].id;

          return (
            <div
              key={degree.key}
              className="p-2 border border-white/10 bg-background/30 space-y-1.5"
            >
              <p className="text-[9px] font-black uppercase tracking-[0.1em] text-zinc-300">
                {degree.title}
              </p>

              <NativeSelect
                value={selectedValue}
                onChange={(e) => setField(degree.key, e.target.value)}
                className="w-full h-7 px-2 bg-background/50 border border-white/10 text-[11px] text-foreground outline-none focus:border-rose-500/40"
              >
                {degree.options.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </NativeSelect>

              {extraConditionCount > 0 && (
                <div className="space-y-1.5 border-t border-white/5 pt-2">
                  <p className="text-[9px] font-bold uppercase tracking-[0.08em] text-amber-200/80">
                    Condições extras por aplicação
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {Array.from({ length: extraConditionCount }, (_, index) => {
                      const values = normalizeAfflictionExtraConditions(
                        options,
                        degree,
                        extraConditionCount,
                      );
                      const selectedValue =
                        values[index] ?? degree.options[0].id;

                      return (
                        <label
                          key={`${degree.extraKey}-${index}`}
                          className="space-y-1"
                        >
                          <span className="text-[8px] font-bold uppercase tracking-[0.08em] text-zinc-500">
                            Extra {index + 1}
                          </span>
                          <NativeSelect
                            value={selectedValue}
                            onChange={(e) =>
                              onChange(
                                updateAfflictionExtraCondition(
                                  options,
                                  degree.extraKey,
                                  index,
                                  e.target.value,
                                ),
                              )
                            }
                            className="w-full h-7 px-2 bg-background/50 border border-amber-500/20 text-[11px] text-foreground outline-none focus:border-amber-500/40"
                          >
                            {degree.options.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.label}
                              </option>
                            ))}
                          </NativeSelect>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
