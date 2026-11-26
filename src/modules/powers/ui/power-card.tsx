"use client";

import { useState, useMemo } from "react";
import Image from "next/image";
import { ActionType, DurationType, Power, RangeType } from "./types";
import { calculatePowerTotalCost } from "@/modules/powers";
import { Tip } from "@/components/ui/tip";
import { ViewMode } from "./index";
import {
  ChevronDown,
  Trash2,
  Sparkles,
  Edit3,
  ChevronRight,
} from "lucide-react";
import { ParameterGrid } from "./components/parameter-grid";
import { cn } from "@/lib/utils";
import { StaticArrayReadiness } from "./static-array-readiness";
import { getEffectivePowerEffectAction } from "../domain/power-effect-profile";

interface PowerCardProps {
  power: Power;
  onDelete?: (id: string) => void;
  onEdit?: (power: Power) => void;
  isEditMode: boolean;
  viewMode?: ViewMode;
}

export function PowerCard({
  power,
  onDelete,
  onEdit,
  isEditMode,
  viewMode = "estendido",
}: PowerCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [expandedArrangements, setExpandedArrangements] = useState<string[]>([
    "primary",
  ]);
  const [expandedEffects, setExpandedEffects] = useState<string[]>([]);

  const toggleArrangement = (id: string) => {
    setExpandedArrangements((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleEffect = (id: string) => {
    setExpandedEffects((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const arrangements = useMemo(() => {
    const primaryName =
      power.primaryArrangementName || power.name || "Arranjo Principal";
    const primary = {
      id: "primary",
      label: "main",
      name: primaryName,
      labelClassName: "text-indigo-400",
      nameClassName: "text-zinc-500",
      effectNameClassName: "text-blue-400/80",
      rankBadgeClassName: "bg-blue-500/10 text-blue-300 border-blue-500/20",
      effects: power.effects,
      modifiers: power.modifiers,
      effectOptions: power.effectOptions || {},
      rank: power.rank,
    };

    const alternatives = (power.alternatives || []).map((alt) => ({
      id: alt.id,
      label: "alt",
      name: alt.name || "Arranjo Alternativo",
      labelClassName: "text-emerald-400",
      nameClassName: "text-emerald-400/80",
      effectNameClassName: "text-emerald-400/80",
      rankBadgeClassName:
        "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
      effects: alt.effects || [],
      modifiers: alt.modifiers || [],
      effectOptions: alt.effectOptions || {},
      rank: alt.rank || power.rank,
    }));

    return [primary, ...alternatives];
  }, [power]);

  const cost = useMemo(() => calculatePowerTotalCost(power), [power]);

  return (
    <div
      className={cn(
        "mobile-deferred-card group/card relative bg-zinc-900/40 border overflow-hidden transition-all duration-300",
        viewMode === "lista" ? "border-white/5" : "border-white/5",
        isExpanded ? "ring-1 ring-blue-500/30" : "hover:border-blue-500/20",
      )}
    >
      {/* Accent Line */}
      <div
        className={cn(
          "absolute bg-blue-500/40",
          viewMode === "lista"
            ? "left-0 top-0 bottom-0 w-0.5"
            : "left-0 top-0 bottom-0 w-1",
        )}
      />

      {/* Imagem de Capa (ou Fallback para blocos) */}
      {(viewMode === "blocos" || (viewMode !== "lista" && power.image)) && (
        <div
          className={cn(
            "relative overflow-hidden border-b border-white/5 bg-zinc-950/50",
            viewMode === "blocos" ? "h-32 sm:h-40" : "h-20 sm:h-24",
          )}
        >
          {power.image ? (
            <Image
              src={power.image.url}
              alt={power.name}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
              quality={70}
              className={cn(
                "w-full h-full object-cover transition-transform duration-700 group-hover/card:scale-105 opacity-60",
                power.image.position === "top" && "object-top",
                power.image.position === "bottom" && "object-bottom",
                power.image.position === "left" && "object-left",
                power.image.position === "right" && "object-right",
                (!power.image.position || power.image.position === "center") &&
                  "object-center",
              )}
            />
          ) : (
            viewMode === "blocos" && (
              <div className="absolute inset-0 flex items-center justify-center opacity-10">
                <Sparkles className="h-10 w-10 text-white" />
              </div>
            )
          )}

          <div className="absolute inset-0 bg-linear-to-t from-zinc-950 via-zinc-950/20 to-transparent" />

          {/* Edit/Delete Overlay no modo Blocos */}
          {viewMode === "blocos" && isEditMode && (
            <div className="absolute top-2 right-2 flex gap-1 z-10">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit?.(power);
                }}
                className="p-1.5 bg-black/60 hover:bg-black/80 backdrop-blur text-zinc-300 hover:text-white rounded border border-white/10 transition-all"
                title="Editar Poder"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete?.(power.id);
                }}
                className="p-1.5 bg-black/60 hover:bg-rose-950/80 backdrop-blur text-zinc-300 hover:text-rose-400 rounded border border-white/10 transition-all"
                title="Excluir Poder"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* PP Cost Overlay no modo Blocos */}
          {viewMode === "blocos" && (
            <div className="absolute bottom-2 left-2 flex gap-1 z-10 items-center justify-end bg-black/60 backdrop-blur px-2 py-1 rounded border border-white/10">
              <div className="flex items-baseline gap-1">
                <span className="text-sm font-black text-blue-400 tabular-nums">
                  {cost}
                </span>
                <span className="text-[8px] text-blue-500/40 font-black uppercase tracking-widest">
                  PP
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Header */}
      <div
        className={cn(
          "flex items-center justify-between hover:bg-white/2 transition-colors",
          viewMode !== "blocos" && "cursor-pointer",
          viewMode === "lista" ? "p-1.5 pl-3" : "p-2.5",
          viewMode === "blocos" && "flex-col items-start gap-2",
        )}
        onClick={() => {
          if (viewMode !== "blocos") setIsExpanded(!isExpanded);
        }}
      >
        <div className="flex items-center gap-3 w-full">
          {viewMode === "estendido" && (
            <Sparkles className="h-3.5 w-3.5 text-blue-500/50 shrink-0" />
          )}

          <div className="space-y-0.5 flex-1 w-full min-w-0">
            <h4
              className={cn(
                "font-black tracking-tight text-white uppercase group-hover/card:text-blue-400 transition-colors flex items-center gap-2",
                viewMode === "lista" ? "text-[10px]" : "text-xs",
              )}
            >
              {viewMode === "lista" && (
                <Sparkles className="h-3 w-3 text-blue-500/50 shrink-0 mr-1" />
              )}
              <span className="truncate" title={power.name}>
                {power.name}
              </span>
              {viewMode !== "blocos" && (
                <span
                  className={cn(
                    "text-blue-500/50 font-mono font-medium lowercase shrink-0",
                    viewMode === "lista" ? "text-[8px]" : "text-[9px]",
                  )}
                >
                  R{power.rank}
                </span>
              )}
            </h4>
          </div>
        </div>

        {viewMode !== "blocos" && (
          <div className="flex items-center gap-3">
            <div className="flex items-baseline gap-1">
              <span
                className={cn(
                  "font-black text-blue-400 tabular-nums",
                  viewMode === "lista" ? "text-xs" : "text-sm",
                )}
              >
                {cost}
              </span>
              <span className="text-[8px] text-blue-500/40 font-black uppercase tracking-widest">
                PP
              </span>
            </div>
            {isEditMode && viewMode === "lista" && (
              <div className="flex items-center gap-1 border-l border-white/10 pl-2">
                <button
                  disabled={!isEditMode}
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit?.(power);
                  }}
                  className="p-1 text-zinc-500 hover:text-zinc-300"
                >
                  <Edit3 className="h-3 w-3" />
                </button>
                <button
                  disabled={!isEditMode}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete?.(power.id);
                  }}
                  className="p-1 text-rose-500/50 hover:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            )}
            <div
              className={cn(
                "p-0.5 transition-transform duration-300",
                isExpanded ? "text-blue-400 rotate-180" : "text-zinc-700",
              )}
            >
              <ChevronDown
                className={cn("h-4 w-4", viewMode === "lista" && "h-3 w-3")}
              />
            </div>
          </div>
        )}
      </div>

      {/* Expanded Content */}
      {isExpanded && viewMode !== "blocos" && (
        <div className="px-3 pb-3 space-y-3 animate-in fade-in slide-in-from-top-1 duration-200">
          <div className="h-px bg-white/5" />

          <StaticArrayReadiness power={power} />

          {/* Arranjos + Efeitos */}
          <div className="space-y-4">
            {arrangements.map((arrangement) => (
              <div key={arrangement.id} className="space-y-2">
                <button
                  onClick={() => toggleArrangement(arrangement.id)}
                  className="w-full flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2">
                    <ChevronRight
                      className={cn(
                        "h-3 w-3 transition-transform",
                        expandedArrangements.includes(arrangement.id)
                          ? "rotate-90"
                          : "rotate-0",
                        arrangement.labelClassName,
                      )}
                    />
                    <span
                      className={cn(
                        "text-[8px] font-black uppercase tracking-[0.2em]",
                        arrangement.labelClassName,
                      )}
                    >
                      {arrangement.label}
                    </span>
                  </div>
                  <span
                    className={cn(
                      "text-[9px] font-bold uppercase tracking-widest",
                      arrangement.nameClassName,
                    )}
                  >
                    {arrangement.name}
                  </span>
                </button>

                {!expandedArrangements.includes(
                  arrangement.id,
                ) ? null : arrangement.effects.length === 0 ? (
                  <div className="px-2 py-3 text-[9px] text-zinc-600 border border-dashed border-white/5 uppercase tracking-widest">
                    Sem efeitos
                  </div>
                ) : (
                  <div className="space-y-2">
                    {arrangement.effects.map((effect) => {
                      const opts = arrangement.effectOptions?.[effect.id];
                      const effectKey = `${arrangement.id}-${effect.id}`;

                      const effectModifiers = arrangement.modifiers.filter(
                        (m) => m.appliesTo && m.appliesTo.includes(effect.id),
                      );

                      const eAction = getEffectivePowerEffectAction(
                        effect.id,
                        opts?.action ?? effect.action,
                        arrangement.modifiers,
                      );
                      const eRange = opts?.range || effect.range;
                      const eDuration = opts?.duration || effect.duration;

                      return (
                        <div
                          key={effect.id}
                          className="p-2 bg-white/1 border border-white/5 rounded-sm space-y-2"
                        >
                          <button
                            onClick={() => toggleEffect(effectKey)}
                            className="w-full flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2">
                              <ChevronRight
                                className={cn(
                                  "h-3 w-3 transition-transform",
                                  expandedEffects.includes(effectKey)
                                    ? "rotate-90"
                                    : "rotate-0",
                                  arrangement.effectNameClassName,
                                )}
                              />
                              <Tip
                                content={
                                  opts?.description || effect.description
                                }
                                className="max-w-55 whitespace-normal text-xs leading-snug"
                              >
                                <h5
                                  className={cn(
                                    "text-[10px] font-black uppercase tracking-widest shrink-0 underline decoration-dotted underline-offset-2",
                                    arrangement.effectNameClassName,
                                  )}
                                >
                                  {opts?.customName || effect.name}
                                </h5>
                              </Tip>
                            </div>
                            <span
                              className={cn(
                                "px-1.5 py-0.5 font-black text-[8px] border uppercase tracking-tighter shrink-0",
                                arrangement.rankBadgeClassName,
                              )}
                            >
                              GR {opts?.rank ?? arrangement.rank}
                            </span>
                          </button>

                          {!expandedEffects.includes(effectKey) ? null : (
                            <div className="flex flex-col gap-2 pt-1">
                              <ParameterGrid
                                action={eAction as ActionType}
                                range={eRange as RangeType}
                                duration={eDuration as DurationType}
                                className="grid grid-cols-1 gap-1"
                              />
                            </div>
                          )}

                          {expandedEffects.includes(effectKey) &&
                            effectModifiers.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {effectModifiers.map((m) => (
                                  <Tip
                                    key={m.id}
                                    content={
                                      m.customDescription ||
                                      m.modifier.description
                                    }
                                  >
                                    <span
                                      className={cn(
                                        "px-1 py-0.5 text-[8px] font-black border uppercase tracking-tighter",
                                        m.modifier.type === "extra"
                                          ? "bg-emerald-500/5 text-emerald-500/60 border-emerald-500/10"
                                          : "bg-rose-500/5 text-rose-500/60 border-rose-500/10",
                                      )}
                                    >
                                      {m.modifier.name}
                                    </span>
                                  </Tip>
                                ))}
                              </div>
                            )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Notes */}
          {power.notes && (
            <p className="text-[9px] text-zinc-600 italic border-l border-blue-500/20 pl-2 line-clamp-2">
              {power.notes}
            </p>
          )}

          {viewMode !== "lista" && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                disabled={!isEditMode}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isEditMode) return;
                  onEdit?.(power);
                }}
                className={cn(
                  "py-1.5 flex items-center justify-center gap-2 text-[9px] font-black uppercase tracking-widest transition-all",
                  isEditMode
                    ? "bg-zinc-800 hover:bg-zinc-700 text-zinc-400"
                    : "bg-zinc-800/40 text-zinc-600 cursor-not-allowed opacity-60",
                )}
              >
                <Edit3 className="h-3 w-3" />
                Edit
              </button>
              <button
                disabled={!isEditMode}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isEditMode) return;
                  onDelete?.(power.id);
                }}
                className={cn(
                  "py-1.5 flex items-center justify-center gap-2 text-[9px] font-black uppercase tracking-widest transition-all",
                  isEditMode
                    ? "bg-rose-900/10 hover:bg-rose-900/20 text-rose-500/70"
                    : "bg-rose-900/5 text-rose-500/40 cursor-not-allowed opacity-60",
                )}
              >
                <Trash2 className="h-3 w-3" />
                Del
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
