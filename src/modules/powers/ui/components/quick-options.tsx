"use client";

import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { memo, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  ActionType,
  DurationType,
  Effect,
  EffectOptions,
  RangeType,
} from "../types";
import { FormInput } from "@/components/ui/form-input";
import { ACTION_LABELS, DURATION_LABELS, RANGE_LABELS } from "@/lib/powers";
import EffectSpecificOptions from "../effect-specific-options";
import { Zap, ArrowRight, Settings2, SlidersHorizontal, X } from "lucide-react";
import { EFFECT_OPTIONS_REGISTRY } from "../effect-options/registry";
import {
  encounterReactionTriggerCatalog,
  REACTION_TRIGGER_KINDS,
} from "@/modules/encounter-state";
import type { ReactionTriggerDefinition } from "../../domain/types";

interface QuickEffectOptionsProps {
  effect: Effect;
  options: EffectOptions;
  effectiveAction?: ActionType;
  rank: number;
  onUpdate: (opts: EffectOptions) => void;
  extraConditionCount?: number;
  maxAfflictionDegree?: number;
}

export const QuickEffectOptions = memo(
  ({
    effect,
    options,
    effectiveAction: providedEffectiveAction,
    rank,
    onUpdate,
    extraConditionCount = 0,
    maxAfflictionDegree = 3,
  }: QuickEffectOptionsProps) => {
    const [isBaseOpen, setIsBaseOpen] = useState(false);
    const [isSpecificModalOpen, setIsSpecificModalOpen] = useState(false);
    const isClient = typeof window !== "undefined";
    const hasSpecificOptions = !!EFFECT_OPTIONS_REGISTRY[effect.id]?.component;
    const effectiveAction =
      providedEffectiveAction ?? options.action ?? effect.action;

    useEffect(() => {
      if (!isSpecificModalOpen && !isBaseOpen) return;

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          setIsSpecificModalOpen(false);
          setIsBaseOpen(false);
        }
      };

      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }, [isSpecificModalOpen, isBaseOpen]);

    useEffect(() => {
      if (!isBaseOpen && !isSpecificModalOpen) return;

      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";

      return () => {
        document.body.style.overflow = previousOverflow;
      };
    }, [isBaseOpen, isSpecificModalOpen]);

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setIsBaseOpen(true)}
          className="w-full h-10 px-3 border border-indigo-500/30 bg-indigo-950/30 hover:bg-indigo-900/40 hover:border-indigo-500/50 text-indigo-200 transition-all flex items-center justify-between group relative overflow-hidden"
        >
          <div className="absolute inset-0 bg-linear-to-r from-indigo-500/0 via-indigo-500/10 to-indigo-500/0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
          <span className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2 relative z-10">
            <Settings2 className="h-4 w-4 text-indigo-400 group-hover:text-indigo-300 transition-colors" />
            Configuração do Efeito
          </span>
          <span className="text-[9px] text-indigo-400/70 group-hover:text-indigo-300 uppercase tracking-widest flex items-center gap-1 relative z-10 transition-colors">
            Abrir
            <ArrowRight className="h-3 w-3 opacity-0 -ml-2 group-hover:opacity-100 group-hover:ml-0 transition-all" />
          </span>
        </button>

        {isClient &&
          isBaseOpen &&
          createPortal(
            <div
              className="fixed inset-0 z-120 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
              onClick={(e) => {
                if (e.target === e.currentTarget) setIsBaseOpen(false);
              }}
            >
              <div className="w-full max-w-2xl max-h-[90dvh] overflow-hidden border border-indigo-500/30 bg-zinc-950 shadow-2xl flex flex-col animate-in zoom-in-95 duration-200">
                <div className="h-12 px-4 border-b border-indigo-500/20 bg-indigo-950/20 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2.5">
                    <div className="h-6 w-6 rounded-none bg-indigo-950/50 flex items-center justify-center border border-indigo-500/30">
                      <Settings2 className="h-3.5 w-3.5 text-indigo-400" />
                    </div>
                    <div>
                      <h4 className="text-[11px] font-black uppercase tracking-[0.12em] text-indigo-100 leading-none">
                        Configuração do Efeito
                      </h4>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsBaseOpen(false)}
                    className="h-7 w-7 border border-indigo-500/30 bg-indigo-950/30 text-indigo-400 hover:text-indigo-100 hover:bg-indigo-900/50 hover:border-indigo-500/50 transition-all flex items-center justify-center"
                    aria-label="Fechar"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar bg-linear-to-b from-zinc-950 to-indigo-950/10">
                  <div className="space-y-6">
                    <div className="space-y-1.5 border-b border-indigo-500/20 pb-4">
                      <h5 className="text-[11px] font-black uppercase tracking-[0.15em] text-indigo-100 flex items-center gap-2">
                        <span className="w-1 h-3 bg-indigo-500 inline-block"></span>
                        Configurações Básicas
                      </h5>
                      <p className="text-[10px] text-indigo-200/60 leading-relaxed max-w-2xl pl-3 border-l border-indigo-500/20">
                        Defina o nome, graduação, ação, alcance e duração padrão
                        deste efeito.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 pl-1">
                      {/* Nome e Graduação na mesma linha */}
                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_90px] gap-4">
                        <div className="space-y-1.5">
                          <label className="text-[9px] font-black text-indigo-200/70 uppercase tracking-widest">
                            Nome do Efeito Individual
                          </label>
                          <FormInput
                            placeholder={`Ex: Rajada de Gelo (Padrão: ${effect.name})`}
                            value={options.customName || ""}
                            onChange={(e) =>
                              onUpdate({
                                ...options,
                                customName: e.target.value,
                              })
                            }
                            className="h-9 bg-background/50 border-indigo-500/20 text-xs focus:ring-1 focus:ring-indigo-500/40 transition-all placeholder:text-white/10 rounded-none"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-[9px] font-black text-indigo-200/70 uppercase tracking-widest">
                            Ranks
                          </label>
                          <FormInput
                            type="number"
                            min={0}
                            value={
                              options.rank === 0 ? "" : (options.rank ?? rank)
                            }
                            onChange={(e) => {
                              const val =
                                e.target.value === ""
                                  ? 0
                                  : parseInt(e.target.value);
                              onUpdate({ ...options, rank: val });
                            }}
                            className="h-9 bg-background/50 border-indigo-500/20 text-xs text-center focus:border-indigo-500/50 rounded-none"
                          />
                        </div>
                      </div>

                      {/* Novos Selects de Ação, Alcance e Duração por Efeito */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 py-4 border-y border-indigo-500/10">
                        <div className="space-y-1.5">
                          <label className="text-[9px] font-black text-indigo-200/70 uppercase tracking-widest flex items-center gap-1.5">
                            <Zap className="h-3 w-3" /> Ação
                          </label>
                          <NativeSelect
                            value={options.action || effect.action}
                            onChange={(e) =>
                              onUpdate({
                                ...options,
                                action: e.target.value as ActionType,
                              })
                            }
                            className="w-full bg-background/50 border border-indigo-500/20 px-2 h-9 text-[11px] outline-none focus:border-indigo-500/50 transition-colors"
                          >
                            {Object.entries(ACTION_LABELS).map(
                              ([val, label]) => (
                                <option key={val} value={val}>
                                  {label}
                                </option>
                              ),
                            )}
                          </NativeSelect>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[9px] font-black text-indigo-200/70 uppercase tracking-widest flex items-center gap-1.5">
                            <ArrowRight className="h-3 w-3" /> Alcance
                          </label>
                          <NativeSelect
                            value={options.range || effect.range}
                            onChange={(e) =>
                              onUpdate({
                                ...options,
                                range: e.target.value as RangeType,
                              })
                            }
                            className="w-full bg-background/50 border border-indigo-500/20 px-2 h-9 text-[11px] outline-none focus:border-indigo-500/50 transition-colors"
                          >
                            {Object.entries(RANGE_LABELS).map(
                              ([val, label]) => (
                                <option key={val} value={val}>
                                  {label}
                                </option>
                              ),
                            )}
                          </NativeSelect>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[9px] font-black text-indigo-200/70 uppercase tracking-widest flex items-center gap-1.5">
                            <Settings2 className="h-3 w-3" /> Duração
                          </label>
                          <NativeSelect
                            value={options.duration || effect.duration}
                            onChange={(e) =>
                              onUpdate({
                                ...options,
                                duration: e.target.value as DurationType,
                              })
                            }
                            className="w-full bg-background/50 border border-indigo-500/20 px-2 h-9 text-[11px] outline-none focus:border-indigo-500/50 transition-colors"
                          >
                            {Object.entries(DURATION_LABELS).map(
                              ([val, label]) => (
                                <option key={val} value={val}>
                                  {label}
                                </option>
                              ),
                            )}
                          </NativeSelect>
                        </div>
                      </div>

                      {effectiveAction === "reacao" && (
                        <ReactionTriggerFields
                          trigger={options.reactionTrigger}
                          onChange={(reactionTrigger) =>
                            onUpdate({ ...options, reactionTrigger })
                          }
                        />
                      )}

                      {/* Descrição Narrativa abaixo */}
                      <div className="space-y-1.5">
                        <label className="text-[9px] font-black text-indigo-200/70 uppercase tracking-widest">
                          Descrição Narrativa
                        </label>
                        <Textarea
                          placeholder="Descreva como o efeito se manifesta visualmente..."
                          value={(options.description as string) || ""}
                          onChange={(e) =>
                            onUpdate({
                              ...options,
                              description: e.target.value,
                            })
                          }
                          className="w-full bg-background/50 border border-indigo-500/20 p-3 text-[11px] focus:ring-1 focus:ring-indigo-500/40 min-h-20 resize-none transition-all placeholder:text-white/10"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-4 border-t border-indigo-500/20 bg-indigo-950/20 flex justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsBaseOpen(false)}
                    className="h-9 px-6 bg-indigo-500 hover:bg-indigo-400 text-white text-[10px] font-black uppercase tracking-widest transition-colors flex items-center gap-2"
                  >
                    Concluir
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )}

        {hasSpecificOptions && (
          <button
            type="button"
            onClick={() => setIsSpecificModalOpen(true)}
            className="w-full h-10 px-3 border border-zinc-700/50 bg-zinc-900/50 hover:bg-zinc-800 hover:border-zinc-600 text-zinc-200 transition-all flex items-center justify-between group relative overflow-hidden"
          >
            <div className="absolute inset-0 bg-linear-to-r from-zinc-800/0 via-zinc-700/10 to-zinc-800/0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
            <span className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2 relative z-10">
              <SlidersHorizontal className="h-4 w-4 text-zinc-400 group-hover:text-zinc-200 transition-colors" />
              Configurações Específicas
            </span>
            <span className="text-[9px] text-zinc-500 group-hover:text-zinc-400 uppercase tracking-widest flex items-center gap-1 relative z-10 transition-colors">
              Abrir
              <ArrowRight className="h-3 w-3 opacity-0 -ml-2 group-hover:opacity-100 group-hover:ml-0 transition-all" />
            </span>
          </button>
        )}

        {isClient &&
          isSpecificModalOpen &&
          hasSpecificOptions &&
          createPortal(
            <div
              className="fixed inset-0 z-120 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
              onClick={(e) => {
                if (e.target === e.currentTarget) setIsSpecificModalOpen(false);
              }}
            >
              <div className="w-full max-w-2xl max-h-[90dvh] overflow-hidden border border-zinc-800 bg-zinc-950 shadow-2xl flex flex-col animate-in zoom-in-95 duration-200">
                <div className="h-12 px-4 border-b border-zinc-800/50 bg-zinc-900/20 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2.5">
                    <div className="h-6 w-6 rounded-none bg-zinc-800 flex items-center justify-center border border-zinc-700">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-300" />
                    </div>
                    <div>
                      <h4 className="text-[11px] font-black uppercase tracking-[0.12em] text-zinc-100 leading-none">
                        Configurações Específicas
                      </h4>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsSpecificModalOpen(false)}
                    className="h-7 w-7 border border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 hover:border-zinc-700 transition-all flex items-center justify-center"
                    aria-label="Fechar"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar bg-linear-to-b from-zinc-950 to-zinc-900/20">
                  <EffectSpecificOptions
                    effectId={effect.id}
                    options={options}
                    rank={options.rank ?? rank}
                    onChange={onUpdate}
                    extraConditionCount={extraConditionCount}
                    maxAfflictionDegree={maxAfflictionDegree}
                  />
                </div>

                <div className="p-4 border-t border-zinc-800/50 bg-zinc-900/20 flex justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsSpecificModalOpen(false)}
                    className="h-9 px-6 bg-zinc-100 hover:bg-white text-zinc-950 text-[10px] font-black uppercase tracking-widest transition-colors flex items-center gap-2"
                  >
                    Concluir
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )}
      </div>
    );
  },
);

QuickEffectOptions.displayName = "QuickEffectOptions";

interface ReactionTriggerFieldsProps {
  trigger?: ReactionTriggerDefinition;
  onChange: (trigger: ReactionTriggerDefinition) => void;
}

const getTriggerSelectValue = (
  trigger: ReactionTriggerDefinition | undefined,
): string => {
  if (!trigger) return "";
  return Object.prototype.hasOwnProperty.call(
    encounterReactionTriggerCatalog,
    trigger.kind,
  )
    ? trigger.kind
    : "custom";
};

export const ReactionTriggerFields = memo(
  ({ trigger, onChange }: ReactionTriggerFieldsProps) => {
    const selectValue = getTriggerSelectValue(trigger);
    const isCustom = selectValue === "custom";

    return (
      <div className="space-y-4 border border-amber-500/20 bg-amber-950/10 p-4">
        <div className="space-y-1.5">
          <h5 className="text-[11px] font-black uppercase tracking-[0.15em] text-amber-100">
            Gatilho da Reação
          </h5>
          <p className="text-[10px] text-amber-200/60 leading-relaxed">
            A reação acontece automaticamente quando esta circunstância ocorre,
            mesmo fora do turno do personagem.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-[9px] font-black uppercase tracking-widest text-amber-200/70">
              Tipo de ocorrência
            </label>
            <NativeSelect
              value={selectValue}
              onChange={(event) => {
                if (event.target.value === "custom") {
                  onChange({
                    kind: isCustom ? (trigger?.kind ?? "") : "",
                    description: trigger?.description ?? "",
                  });
                  return;
                }

                const definition =
                  encounterReactionTriggerCatalog[event.target.value];
                if (!definition) return;
                onChange({
                  kind: definition.kind,
                  description: trigger?.description || definition.description,
                });
              }}
              className="w-full bg-background/50 border border-amber-500/20 px-2 h-9 text-[11px] outline-none focus:border-amber-500/50 transition-colors"
            >
              <option value="">Selecione um gatilho</option>
              {REACTION_TRIGGER_KINDS.map((kind) => {
                const definition = encounterReactionTriggerCatalog[kind];
                return definition ? (
                  <option key={kind} value={kind}>
                    {definition.label}
                  </option>
                ) : null;
              })}
              <option value="custom">Outro evento...</option>
            </NativeSelect>
          </div>

          {isCustom && (
            <div className="space-y-1.5">
              <label className="text-[9px] font-black uppercase tracking-widest text-amber-200/70">
                Identificador do evento
              </label>
              <FormInput
                value={trigger?.kind ?? ""}
                placeholder="Ex: alguém pronuncia o nome"
                onChange={(event) =>
                  onChange({
                    kind: event.target.value,
                    description: trigger?.description ?? "",
                  })
                }
                className="h-9 bg-background/50 border-amber-500/20 text-xs focus:ring-1 focus:ring-amber-500/40 transition-all placeholder:text-white/10 rounded-none"
              />
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="text-[9px] font-black uppercase tracking-widest text-amber-200/70">
            Circunstância específica
          </label>
          <Textarea
            value={trigger?.description ?? ""}
            onChange={(event) =>
              onChange({
                kind: trigger?.kind ?? "",
                description: event.target.value,
              })
            }
            placeholder="Descreva exatamente o evento que ativa a reação..."
            className="w-full bg-background/50 border border-amber-500/20 p-3 text-[11px] focus:ring-1 focus:ring-amber-500/40 min-h-20 resize-none transition-all placeholder:text-white/10"
          />
        </div>
      </div>
    );
  },
);

ReactionTriggerFields.displayName = "ReactionTriggerFields";
