"use client";

import { useState, useMemo } from "react";
import Image from "next/image";
import { ActionType, DurationType, Power, RangeType } from "./types";
import { calculatePowerCost } from "@/lib/powers/utils";
import { Tip } from "@/components/ui/tip";
import { 
  ChevronDown, 
  Trash2, 
  Sparkles, 
  Edit3, 
  ChevronRight,
} from "lucide-react";
import { ParameterGrid } from "./components/parameter-grid";
import { cn } from "@/lib/utils";

interface PowerCardProps {
  power: Power;
  onDelete: (id: string) => void;
  onEdit?: (power: Power) => void;
  isEditMode: boolean;
}

const SUB_LABEL_MAP: Record<string, string> = {
  "calor-frio": "Calor/Frio",
  "impedir-movimento": "Impedir Mov",
  luz: "Luz",
  visibilidade: "Visib.",
  FOR: "Força",
  VIG: "Vigor",
  AGI: "Agi",
  DES: "Des",
  LUT: "Luta",
  INT: "Int",
  PRO: "Pront.",
  PRE: "Pres.",
  ESQUIVA: "Esq",
  APARAR: "Apa",
  FORTITUDE: "Fort",
  VONTADE: "Vont",
  INICIATIVA: "Ini",
  ACRO: "Acro",
  ATLETISMO: "Atle",
  COMBATE_DISTANCIA: "Dist.",
  COMBATE_CORPO_A_CORPO: "C.a.C",
  ENGANACAO: "Engano",
  ESPECIALIDADE: "Espec.",
  FURTIVIDADE: "Furt.",
  INTIMIDACAO: "Intim.",
  INTUICAO: "Intu.",
  INVESTIGACAO: "Inves.",
  PERCEPCAO: "Perc.",
  PERSUASAO: "Pers.",
  PRESTIDIGITACAO: "M.Leves",
  TECNOLOGIA: "Tecno",
  TRATAMENTO: "Trat.",
  VEICULOS: "Veíc.",
  combate: "Comb.",
  pericia: "Períc.",
  sorte: "Sorte",
  gerais: "Ger.",
  adaptacao: "Adapt.",
  "andar-agua": "Água",
  balancar: "Balanço",
  deslizar: "Desl.",
  escalar: "Escal.",
  estabilidade: "Estab.",
  dimensional: "Dimens.",
  permear: "Perm.",
  "queda-segura": "Queda",
  "sem-rastros": "S.Rastros",
  espacial: "Espaço",
  temporal: "Tempo",
};

export function PowerCard({
  power,
  onDelete,
  onEdit,
  isEditMode,
}: PowerCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [expandedArrangements, setExpandedArrangements] = useState<string[]>(
    ["primary"],
  );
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
    const primaryName = power.primaryArrangementName || power.name || "Arranjo Principal";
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
      rankBadgeClassName: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
      effects: alt.effects || [],
      modifiers: alt.modifiers || [],
      effectOptions: alt.effectOptions || {},
      rank: alt.rank || power.rank,
    }));

    return [primary, ...alternatives];
  }, [power]);

  const cost = useMemo(() => {
    const primaryCost = calculatePowerCost(
      power.effects,
      power.modifiers,
      power.effectOptions || {},
      power.rank,
    );
    return primaryCost + (power.alternatives?.length || 0);
  }, [power]);

  const globalExtras = power.modifiers.filter(
    (m) =>
      m.modifier.type === "extra" && (!m.appliesTo || m.appliesTo.length === 0),
  );
  const globalFlaws = power.modifiers.filter(
    (m) =>
      m.modifier.type === "falha" && (!m.appliesTo || m.appliesTo.length === 0),
  );

  return (
    <div className={cn(
      "group/card relative bg-zinc-900/40 border border-white/5 overflow-hidden transition-all duration-300",
      isExpanded ? "ring-1 ring-blue-500/30" : "hover:border-blue-500/20"
    )}>
      {/* Accent Line */}
      <div className="absolute left-0 top-0 bottom-0 w-1 bg-blue-500/40" />

      {/* Imagem de Capa */}
      {power.image && (
        <div className="relative h-20 sm:h-24 overflow-hidden border-b border-white/5">
          <Image 
            src={power.image.url} 
            alt={power.name}
            fill
            className="w-full h-full object-cover transition-transform duration-700 group-hover/card:scale-105 opacity-60"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/20 to-transparent" />
        </div>
      )}

      {/* Header */}
      <div
        className="p-2.5 flex items-center justify-between cursor-pointer hover:bg-white/[0.02] transition-colors"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-3">
          <Sparkles className="h-3.5 w-3.5 text-blue-500/50 shrink-0" />
          
          <div className="space-y-0.5">
            <h4 className="text-xs font-black tracking-tight text-white uppercase group-hover/card:text-blue-400 transition-colors flex items-center gap-2">
              {power.name}
              <span className="text-[9px] text-blue-500/50 font-mono font-medium lowercase">
                R{power.rank}
              </span>
            </h4>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-baseline gap-1">
            <span className="text-sm font-black text-blue-400 tabular-nums">{cost}</span>
            <span className="text-[8px] text-blue-500/40 font-black uppercase tracking-widest">PP</span>
          </div>
          <div className={cn(
            "p-0.5 transition-transform duration-300",
            isExpanded ? "text-blue-400 rotate-180" : "text-zinc-700"
          )}>
            <ChevronDown className="h-4 w-4" />
          </div>
        </div>
      </div>

      {/* Expanded Content */}
      {isExpanded && (
        <div className="px-3 pb-3 space-y-3 animate-in fade-in slide-in-from-top-1 duration-200">
          <div className="h-px bg-white/5" />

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
                    <span className={cn(
                      "text-[8px] font-black uppercase tracking-[0.2em]",
                      arrangement.labelClassName,
                    )}>
                      {arrangement.label}
                    </span>
                  </div>
                  <span className={cn(
                    "text-[9px] font-bold uppercase tracking-widest",
                    arrangement.nameClassName,
                  )}>
                    {arrangement.name}
                  </span>
                </button>

                {!expandedArrangements.includes(arrangement.id) ? null : arrangement.effects.length === 0 ? (
                  <div className="px-2 py-3 text-[9px] text-zinc-600 border border-dashed border-white/5 uppercase tracking-widest">
                    Sem efeitos
                  </div>
                ) : (
                  <div className="space-y-2">
                    {arrangement.effects.map((effect) => {
                      const opts = arrangement.effectOptions?.[effect.id];
                      const effectKey = `${arrangement.id}-${effect.id}`;

                      const selections = (opts?.selections as Record<string, number>) || {};
                      const effectModifiers = arrangement.modifiers.filter(
                        (m) => m.appliesTo && m.appliesTo.includes(effect.id),
                      );

                      const eAction = opts?.action || effect.action;
                      const eRange = opts?.range || effect.range;
                      const eDuration = opts?.duration || effect.duration;

                      return (
                        <div key={effect.id} className="p-2 bg-white/[0.01] border border-white/5 rounded-sm space-y-2">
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
                                content={opts?.description || effect.description}
                                className="max-w-[220px] whitespace-normal text-xs leading-snug"
                              >
                                <h5 className={cn(
                                  "text-[10px] font-black uppercase tracking-widest shrink-0 underline decoration-dotted underline-offset-2",
                                  arrangement.effectNameClassName,
                                )}>
                                  {opts?.customName || effect.name}
                                </h5>
                              </Tip>
                            </div>
                            <span className={cn(
                              "px-1.5 py-0.5 font-black text-[8px] border uppercase tracking-tighter shrink-0",
                              arrangement.rankBadgeClassName,
                            )}>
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
                              
                              <div className="flex flex-wrap gap-1 justify-start">
                                {Object.entries(selections).slice(0, 3).map(([key, val]) => (
                                  <span
                                    key={key}
                                    className="px-1.5 py-0.5 text-[8px] font-bold bg-zinc-800 text-zinc-500 border border-white/5 uppercase shrink-0"
                                  >
                                    {SUB_LABEL_MAP[key] || key}:{val}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {expandedEffects.includes(effectKey) && effectModifiers.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {effectModifiers.map((m) => (
                                <Tip key={m.id} content={m.customDescription || m.modifier.description}>
                                  <span className={cn(
                                    "px-1 py-0.5 text-[8px] font-black border uppercase tracking-tighter",
                                    m.modifier.type === "extra"
                                      ? "bg-emerald-500/5 text-emerald-500/60 border-emerald-500/10"
                                      : "bg-rose-500/5 text-rose-500/60 border-rose-500/10"
                                  )}>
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

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/5">
            <div className="flex flex-wrap gap-1">
              {power.descriptors.map((descriptor, idx) => (
                <span key={idx} className="text-[8px] font-black uppercase text-zinc-600 tracking-[0.2em]">
                  #{descriptor}
                </span>
              ))}
            </div>
            
            {(globalExtras.length > 0 || globalFlaws.length > 0) && (
              <div className="flex gap-2">
                {globalExtras.length > 0 && (
                  <div className="flex items-center gap-1">
                    <span className="text-[8px] text-emerald-500/50 font-black">EXTRAS:</span>
                    <span className="text-[8px] text-emerald-500/80 font-bold">{globalExtras.length}</span>
                  </div>
                )}
                {globalFlaws.length > 0 && (
                  <div className="flex items-center gap-1">
                    <span className="text-[8px] text-rose-500/50 font-black">FALHAS:</span>
                    <span className="text-[8px] text-rose-500/80 font-bold">{globalFlaws.length}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Notes */}
          {power.notes && (
            <p className="text-[9px] text-zinc-600 italic border-l border-blue-500/20 pl-2 line-clamp-2">
              {power.notes}
            </p>
          )}

          {isEditMode && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={(e) => { e.stopPropagation(); onEdit?.(power); }}
                className="py-1.5 flex items-center justify-center gap-2 text-[9px] font-black uppercase tracking-widest bg-zinc-800 hover:bg-zinc-700 text-zinc-400 transition-all"
              >
                <Edit3 className="h-3 w-3" />
                Edit
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); onDelete(power.id); }}
                className="py-1.5 flex items-center justify-center gap-2 text-[9px] font-black uppercase tracking-widest bg-rose-900/10 hover:bg-rose-900/20 text-rose-500/70 transition-all"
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
