"use client";

import { Input } from "@/components/ui/input";
import { memo, useCallback, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, Circle, Plus, Zap } from "lucide-react";
import { PowerSummaryHeader } from "./components/summary-header";
import { HubGlobalConfig } from "./components/hub-global-config";
import { EffectSelector } from "./effect-selector";
import { PowerBuilderProvider } from "./context/PowerBuilderContext";
import { PowerBuilderPreview } from "./power-builder-preview";
import { Button } from "@/components/ui/button";
import {
  Effect,
  EffectOptions,
  Modifier,
  ModifierInstance,
  Power,
} from "./types";
import {
  COMMON_EXTRAS,
  COMMON_FLAWS,
  EFFECT_SPECIFIC_EXTRAS,
  EFFECT_SPECIFIC_FLAWS,
} from "@/lib/powers";
import { calculateArrayPurchaseCost } from "../domain/power-cost";
import { calculatePowerCost, filterModifiers } from "@/modules/powers";
import { HubEffectItem } from "./components/hub-effect-item";
import { useCustomDescriptors } from "@/contexts/CustomDescriptorsContext";

type BuilderStep = "base" | "effects" | "alternatives" | "review";

interface PowerCompositionHubProps {
  name: string;
  onNameChange: (val: string) => void;
  primaryArrangementName: string;
  onPrimaryArrangementNameChange: (val: string) => void;
  selectedEffects: Effect[];
  onToggleEffect: (effect: Effect) => void;
  effectOptions: Record<string, EffectOptions>;
  onUpdateEffectOptions: (id: string, opts: EffectOptions) => void;
  rank: number;
  selectedModifierInstances: ModifierInstance[];
  onAddModifier: (m: Modifier, effectId: string) => void;
  onRemoveModifier: (id: string) => void;
  onUpdateModifierOptions: (id: string, opts: Record<string, unknown>) => void;
  availableExtras: Modifier[];
  availableFlaws: Modifier[];
  selectedDescriptors: string[];
  onToggleDescriptor: (d: string) => void;
  notes: string;
  onNotesChange: (n: string) => void;
  alternatives: Power[];
  onAddAlternative: () => void;
  onRemoveAlternative: (id: string) => void;
  onUpdateAlternative: (id: string, updates: Partial<Power>) => void;
  onSwapAlternativeWithPrimary: (id: string) => void;
  image?: { url: string; publicId: string };
  onImageChange: (image: { url: string; publicId: string } | undefined) => void;
  pendingImageFile?: File;
  onPendingImageChange: (file: File | undefined) => void;
}

export const PowerCompositionHub = memo(
  ({
    name,
    onNameChange,
    primaryArrangementName,
    onPrimaryArrangementNameChange,
    selectedEffects,
    onToggleEffect,
    effectOptions,
    onUpdateEffectOptions,
    rank,
    selectedModifierInstances,
    onAddModifier,
    onRemoveModifier,
    onUpdateModifierOptions,
    availableExtras,
    availableFlaws,
    selectedDescriptors,
    onToggleDescriptor,
    notes,
    onNotesChange,
    alternatives,
    onAddAlternative,
    onRemoveAlternative,
    onUpdateAlternative,
    onSwapAlternativeWithPrimary,
    image,
    onImageChange,
    pendingImageFile,
    onPendingImageChange,
  }: PowerCompositionHubProps) => {
    const { customDescriptors } = useCustomDescriptors();
    const [activeStep, setActiveStep] = useState<BuilderStep>("base");
    const [expandedEffectId, setExpandedEffectId] = useState<string | null>(
      null,
    );
    const [expandedAltEffects, setExpandedAltEffects] = useState<
      Record<string, string | null>
    >({});
    const [selectorOpen, setSelectorOpen] = useState(false);
    const [targetGroup, setTargetGroup] = useState<
      "primary" | { alternativeId: string }
    >("primary");

    const basePowerCost = useMemo(() => {
      return calculatePowerCost(
        selectedEffects,
        selectedModifierInstances,
        effectOptions,
        rank,
        !alternatives?.length,
      );
    }, [
      selectedEffects,
      selectedModifierInstances,
      effectOptions,
      rank,
      alternatives?.length,
    ]);

    const totalCost = useMemo(
      () =>
        calculateArrayPurchaseCost(
          selectedEffects,
          selectedModifierInstances,
          effectOptions,
          rank,
          alternatives,
        ),
      [
        selectedEffects,
        selectedModifierInstances,
        effectOptions,
        rank,
        alternatives,
      ],
    );

    const steps = useMemo(
      () => [
        {
          id: "base" as const,
          label: "Base",
          hint: name.trim() ? "Nome definido" : "Defina o nome",
          done: !!name.trim(),
        },
        {
          id: "effects" as const,
          label: "Efeitos",
          hint: `${selectedEffects.length} selecionado(s)`,
          done: selectedEffects.length > 0,
        },
        {
          id: "alternatives" as const,
          label: "Variações",
          hint: `${alternatives.length} slot(s)`,
          done: true,
        },
        {
          id: "review" as const,
          label: "Revisão",
          hint: "Resumo final",
          done: selectedEffects.length > 0 && !!name.trim(),
        },
      ],
      [name, selectedEffects.length, alternatives.length],
    );

    const excludeIds = useMemo(() => {
      if (targetGroup === "primary") {
        return selectedEffects.map((e) => e.id);
      }

      const altId = (targetGroup as { alternativeId: string }).alternativeId;
      return (
        alternatives.find((a) => a.id === altId)?.effects.map((e) => e.id) || []
      );
    }, [targetGroup, selectedEffects, alternatives]);

    const handleEffectSelect = useCallback(
      (effect: Effect) => {
        if (targetGroup === "primary") {
          onToggleEffect(effect);
        } else {
          const altId =
            typeof targetGroup === "object" ? targetGroup.alternativeId : null;
          if (altId) {
            const alt = alternatives.find((a) => a.id === altId);
            if (alt) {
              onUpdateAlternative(alt.id, {
                effects: [...alt.effects, effect],
              });
            }
          }
        }
        setSelectorOpen(false);
      },
      [targetGroup, alternatives, onToggleEffect, onUpdateAlternative],
    );

    const goNext = useCallback(() => {
      const order: BuilderStep[] = [
        "base",
        "effects",
        "alternatives",
        "review",
      ];
      const idx = order.indexOf(activeStep);
      setActiveStep(order[Math.min(order.length - 1, idx + 1)]);
    }, [activeStep]);

    const goBack = useCallback(() => {
      const order: BuilderStep[] = [
        "base",
        "effects",
        "alternatives",
        "review",
      ];
      const idx = order.indexOf(activeStep);
      setActiveStep(order[Math.max(0, idx - 1)]);
    }, [activeStep]);

    return (
      <PowerBuilderProvider
        availableExtras={availableExtras}
        availableFlaws={availableFlaws}
        rank={rank}
        effectOptions={effectOptions}
        selectedModifierInstances={selectedModifierInstances}
        onToggleEffect={onToggleEffect}
        onUpdateEffectOptions={onUpdateEffectOptions}
        onAddModifier={onAddModifier}
        onRemoveModifier={onRemoveModifier}
        onUpdateModifierOptions={onUpdateModifierOptions}
        onUpdateAlternative={onUpdateAlternative}
        onRemoveAlternative={onRemoveAlternative}
      >
        <div className="flex flex-col h-full text-zinc-100 selection:bg-blue-500/30">
          <PowerSummaryHeader
            name={name}
            onNameChange={onNameChange}
            totalCost={totalCost}
            rank={rank}
          />

          <div className="border-b border-white/5 bg-muted/20 px-2 sm:px-3 py-2">
            <div className="flex flex-wrap gap-2">
              {steps.map((step) => {
                const isActive = activeStep === step.id;
                const Icon = step.done ? CheckCircle2 : Circle;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setActiveStep(step.id)}
                    className={`flex items-center gap-2 px-3 py-2 border text-left transition-all ${
                      isActive
                        ? "border-blue-500/40 bg-blue-500/10 text-blue-200"
                        : "border-white/10 bg-white/5 text-zinc-400 hover:border-white/30"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${
                        step.done ? "text-emerald-400" : "text-zinc-600"
                      }`}
                    />
                    <div className="flex flex-col leading-tight">
                      <span className="text-[11px] font-black uppercase tracking-widest">
                        {step.label}
                      </span>
                      <span className="text-[10px] text-zinc-500">
                        {step.hint}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-6 custom-scrollbar">
            {activeStep === "base" && (
              <section className="space-y-4">
                <div className="border border-white/5 bg-muted/20 p-4 sm:p-5 space-y-3">
                  <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-zinc-400">
                    <Zap className="h-3.5 w-3.5 text-blue-400" />
                    Arranjo Principal
                  </div>
                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-zinc-500 uppercase tracking-widest">
                      Nome do Arranjo
                    </label>
                    <Input
                      value={primaryArrangementName}
                      onChange={(e) =>
                        onPrimaryArrangementNameChange(e.target.value)
                      }
                      placeholder="Ex: Rajada, Armadura, Teleporte..."
                      className="w-full bg-transparent border border-white/10 p-3 text-sm font-semibold text-white placeholder:text-white/20 focus:border-blue-500/40 focus:ring-1 focus:ring-blue-500/20 transition-colors"
                    />
                    <p className="text-[11px] text-zinc-500">
                      Ajuda a identificar a versão principal do poder.
                    </p>
                  </div>
                </div>

                <HubGlobalConfig
                  selectedDescriptors={selectedDescriptors}
                  onToggleDescriptor={onToggleDescriptor}
                  notes={notes}
                  onNotesChange={onNotesChange}
                  customDescriptors={customDescriptors}
                  image={image}
                  onImageChange={onImageChange}
                  pendingImageFile={pendingImageFile}
                  onPendingImageChange={onPendingImageChange}
                />
              </section>
            )}

            {activeStep === "effects" && (
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-1">
                    <h4 className="text-[11px] font-black uppercase tracking-widest text-blue-400">
                      Efeitos do Arranjo Principal
                    </h4>
                    <p className="text-[11px] text-zinc-500">
                      Adicione efeitos base e configure graduações e
                      modificadores.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setTargetGroup("primary");
                      setSelectorOpen(true);
                    }}
                    className="h-9 border-blue-500/20 bg-blue-500/10 hover:bg-blue-500/20 text-blue-200 rounded-none text-[10px] font-bold uppercase tracking-wider gap-2"
                  >
                    <Plus className="h-3 w-3" />
                    Adicionar efeito
                  </Button>
                </div>

                {selectedEffects.length === 0 ? (
                  <div className="border border-dashed border-white/10 bg-muted/20 p-8 text-center space-y-3">
                    <p className="text-sm text-zinc-400">
                      Nenhum efeito adicionado ainda.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setTargetGroup("primary");
                        setSelectorOpen(true);
                      }}
                      className="h-9 border-blue-500/20 bg-blue-500/10 hover:bg-blue-500/20 text-blue-200 rounded-none text-[10px] font-bold uppercase tracking-wider gap-2"
                    >
                      <Plus className="h-3 w-3" />
                      Escolher primeiro efeito
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedEffects.map((eff) => (
                      <HubEffectItem
                        key={eff.id}
                        effect={eff}
                        isExpanded={expandedEffectId === eff.id}
                        onToggle={() =>
                          setExpandedEffectId((prev) =>
                            prev === eff.id ? null : eff.id,
                          )
                        }
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {activeStep === "alternatives" && (
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-1">
                    <h4 className="text-[11px] font-black uppercase tracking-widest text-emerald-400">
                      Arranjos Alternativos
                    </h4>
                    <p className="text-[11px] text-zinc-500">
                      Variações do poder principal (1 PP por slot).
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onAddAlternative}
                    className="h-9 border-emerald-500/20 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-200 rounded-none text-[10px] font-bold uppercase tracking-wider gap-2"
                  >
                    <Plus className="h-3 w-3" />
                    Novo slot
                  </Button>
                </div>

                {alternatives.length === 0 ? (
                  <div className="border border-dashed border-white/10 bg-muted/20 p-8 text-center space-y-3">
                    <p className="text-sm text-zinc-400">
                      Nenhum arranjo alternativo criado.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={onAddAlternative}
                      className="h-9 border-emerald-500/20 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-200 rounded-none text-[10px] font-bold uppercase tracking-wider gap-2"
                    >
                      <Plus className="h-3 w-3" />
                      Criar primeiro slot
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {alternatives.map((alt) => (
                      <AlternativeSlotCard
                        key={alt.id}
                        alt={alt}
                        basePowerLimit={basePowerCost}
                        expandedEffectId={expandedAltEffects[alt.id] || null}
                        onToggleEffect={(effectId) =>
                          setExpandedAltEffects((prev) => ({
                            ...prev,
                            [alt.id]:
                              prev[alt.id] === effectId ? null : effectId,
                          }))
                        }
                        onSelectAlternative={(id) => {
                          setTargetGroup({ alternativeId: id });
                          setSelectorOpen(true);
                        }}
                        onUpdateAlternative={onUpdateAlternative}
                        onRemoveAlternative={onRemoveAlternative}
                        onSwapAlternativeWithPrimary={
                          onSwapAlternativeWithPrimary
                        }
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {activeStep === "review" && (
              <ReviewPanel
                name={name}
                selectedEffects={selectedEffects}
                selectedModifiers={selectedModifierInstances}
                alternatives={alternatives}
                descriptors={selectedDescriptors}
                notes={notes}
                calculateCost={() => totalCost}
                previewPower={{
                  id: "preview",
                  name: name || "Novo Poder",
                  primaryArrangementName,
                  effects: selectedEffects,
                  rank,
                  descriptors: selectedDescriptors,
                  modifiers: selectedModifierInstances,
                  notes,
                  effectOptions,
                  alternatives,
                  image,
                }}
              />
            )}

            <div className="flex items-center justify-between pt-2">
              <Button
                variant="ghost"
                onClick={goBack}
                disabled={activeStep === "base"}
                className="text-[10px] font-bold uppercase tracking-widest"
              >
                Voltar
              </Button>
              <Button
                variant="outline"
                onClick={goNext}
                disabled={activeStep === "review"}
                className="text-[10px] font-bold uppercase tracking-widest"
              >
                Avançar
              </Button>
            </div>
          </div>

          {selectorOpen && (
            <div className="fixed inset-0 z-100 flex items-center justify-center p-4 bg-background/70 backdrop-blur-sm animate-in fade-in duration-200">
              <div className="w-full max-w-4xl h-[85vh]">
                <EffectSelector
                  onClose={() => setSelectorOpen(false)}
                  onSelect={handleEffectSelect}
                  excludeIds={excludeIds}
                />
              </div>
            </div>
          )}
        </div>
      </PowerBuilderProvider>
    );
  },
);

PowerCompositionHub.displayName = "PowerCompositionHub";

interface AlternativeSlotCardProps {
  alt: Power;
  basePowerLimit: number;
  expandedEffectId: string | null;
  onToggleEffect: (id: string) => void;
  onSelectAlternative: (id: string) => void;
  onUpdateAlternative: (id: string, updates: Partial<Power>) => void;
  onRemoveAlternative: (id: string) => void;
  onSwapAlternativeWithPrimary: (id: string) => void;
}

const AlternativeSlotCard = memo(
  ({
    alt,
    basePowerLimit,
    expandedEffectId,
    onToggleEffect,
    onSelectAlternative,
    onUpdateAlternative,
    onRemoveAlternative,
    onSwapAlternativeWithPrimary,
  }: AlternativeSlotCardProps) => {
    const altCost = useMemo(
      () =>
        calculatePowerCost(
          alt.effects || [],
          alt.modifiers || [],
          alt.effectOptions || {},
          alt.rank || 1,
          false, // Alternate profiles are not priced as standalone devices.
        ),
      [alt.effects, alt.modifiers, alt.effectOptions, alt.rank],
    );

    const isOverLimit = altCost > basePowerLimit;

    const availableExtras = useMemo(() => {
      const common = filterModifiers(COMMON_EXTRAS, "", alt.effects || []);
      const specific = filterModifiers(
        EFFECT_SPECIFIC_EXTRAS || [],
        "",
        alt.effects || [],
      );

      const map = new Map<string, Modifier>();
      [...common, ...specific].forEach((m) => map.set(m.id, m));
      return Array.from(map.values());
    }, [alt.effects]);

    const availableFlaws = useMemo(() => {
      const common = filterModifiers(COMMON_FLAWS, "", alt.effects || []);
      const specific = filterModifiers(
        EFFECT_SPECIFIC_FLAWS || [],
        "",
        alt.effects || [],
      );

      const map = new Map<string, Modifier>();
      [...common, ...specific].forEach((m) => map.set(m.id, m));
      return Array.from(map.values());
    }, [alt.effects]);

    const handleRemoveEffect = useCallback(
      (effect: Effect) => {
        onUpdateAlternative(alt.id, {
          effects: alt.effects.filter((e) => e.id !== effect.id),
        });
      },
      [alt.id, alt.effects, onUpdateAlternative],
    );

    const handleUpdateEffectOptions = useCallback(
      (effectId: string, opts: EffectOptions) => {
        onUpdateAlternative(alt.id, {
          effectOptions: {
            ...(alt.effectOptions || {}),
            [effectId]: opts,
          },
        });
      },
      [alt.id, alt.effectOptions, onUpdateAlternative],
    );

    const handleAddModifier = useCallback(
      (m: Modifier, effectId: string) => {
        const newModifierInstance: ModifierInstance = {
          id: crypto.randomUUID(),
          modifierId: m.id,
          modifier: m,
          options: m.isFlat ? undefined : { rank: 1 },
          appliesTo: [effectId],
        };
        onUpdateAlternative(alt.id, {
          modifiers: [...(alt.modifiers || []), newModifierInstance],
        });
      },
      [alt.id, alt.modifiers, onUpdateAlternative],
    );

    const handleRemoveModifier = useCallback(
      (id: string) => {
        onUpdateAlternative(alt.id, {
          modifiers: (alt.modifiers || []).filter((m) => m.id !== id),
        });
      },
      [alt.id, alt.modifiers, onUpdateAlternative],
    );

    const handleUpdateModifierOptions = useCallback(
      (id: string, opts: Record<string, unknown>) => {
        onUpdateAlternative(alt.id, {
          modifiers: (alt.modifiers || []).map((m) =>
            m.id === id
              ? { ...m, options: { ...(m.options || {}), ...opts } }
              : m,
          ),
        });
      },
      [alt.id, alt.modifiers, onUpdateAlternative],
    );

    return (
      <div className="border border-emerald-500/20 bg-emerald-500/5 p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-2 flex-1">
            <label className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
              Nome do arranjo
            </label>
            <Input
              value={alt.name || ""}
              onChange={(e) =>
                onUpdateAlternative(alt.id, { name: e.target.value })
              }
              placeholder="Ex: Versão furtiva, Versão explosiva..."
              className="w-full bg-transparent border border-white/10 p-3 text-sm font-semibold text-white placeholder:text-white/20 focus:border-emerald-500/40 focus:ring-1 focus:ring-emerald-500/20 transition-colors"
            />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-300 border border-emerald-500/20 px-2.5 py-1">
              {altCost} PP
            </span>
            {isOverLimit && (
              <button
                type="button"
                onClick={() => onSwapAlternativeWithPrimary(alt.id)}
                className="text-[9px] font-black uppercase tracking-widest text-emerald-200 border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1"
              >
                Tornar Principal
              </button>
            )}
            <button
              type="button"
              onClick={() => onRemoveAlternative(alt.id)}
              className="text-[9px] font-black uppercase tracking-widest text-rose-300 border border-rose-500/30 bg-rose-500/10 px-2.5 py-1"
            >
              Remover
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="text-[11px] text-zinc-500">
            {alt.effects.length} efeito(s) selecionado(s)
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onSelectAlternative(alt.id)}
            className="h-8 border-emerald-500/20 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-200 rounded-none text-[10px] font-bold uppercase tracking-wider gap-2"
          >
            <Plus className="h-3 w-3" />
            Adicionar efeito
          </Button>
        </div>

        {alt.effects.length === 0 ? (
          <div className="border border-dashed border-white/10 bg-muted/10 p-6 text-center text-sm text-zinc-400">
            Nenhum efeito ainda.
          </div>
        ) : (
          <div className="space-y-3">
            {alt.effects.map((eff) => (
              <HubEffectItem
                key={eff.id}
                effect={eff}
                isExpanded={expandedEffectId === eff.id}
                onToggle={() => onToggleEffect(eff.id)}
                overrideHandlers={{
                  rank: alt.rank || 1,
                  effectOptions: alt.effectOptions || {},
                  selectedModifierInstances: alt.modifiers || [],
                  onToggleEffect: handleRemoveEffect,
                  onUpdateEffectOptions: handleUpdateEffectOptions,
                  onAddModifier: handleAddModifier,
                  onRemoveModifier: handleRemoveModifier,
                  onUpdateModifierOptions: handleUpdateModifierOptions,
                  availableExtras,
                  availableFlaws,
                }}
              />
            ))}
          </div>
        )}
      </div>
    );
  },
);

AlternativeSlotCard.displayName = "AlternativeSlotCard";

interface ReviewPanelProps {
  name: string;
  selectedEffects: Effect[];
  selectedModifiers: ModifierInstance[];
  alternatives: Power[];
  descriptors: string[];
  notes: string;
  calculateCost: () => number;
  previewPower: Power;
}

const ReviewPanel = memo(
  ({
    name,
    selectedEffects,
    selectedModifiers,
    alternatives,
    descriptors,
    notes,
    calculateCost,
    previewPower,
  }: ReviewPanelProps) => {
    const alternativeEffects = alternatives.reduce(
      (sum, alt) => sum + (alt.effects?.length || 0),
      0,
    );
    const alternativeModifiers = alternatives.reduce(
      (sum, alt) => sum + (alt.modifiers?.length || 0),
      0,
    );

    return (
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="border border-white/5 bg-muted/20 p-4 space-y-4">
          <div className="space-y-1">
            <h4 className="text-[11px] font-black uppercase tracking-widest text-blue-400">
              Resumo do Poder
            </h4>
            <p className="text-[11px] text-zinc-500">
              Revise os dados antes de finalizar.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-[11px]">
            <div className="flex flex-col gap-1 border border-white/5 p-3">
              <span className="text-zinc-500 uppercase tracking-widest text-[9px] font-bold">
                Nome
              </span>
              <span className="font-semibold text-zinc-200">
                {name || "Não definido"}
              </span>
            </div>
            <div className="flex flex-col gap-1 border border-white/5 p-3">
              <span className="text-zinc-500 uppercase tracking-widest text-[9px] font-bold">
                Descritores
              </span>
              <span className="font-semibold text-zinc-200">
                {descriptors.length > 0 ? descriptors.join(", ") : "Nenhum"}
              </span>
            </div>
            <div className="flex flex-col gap-1 border border-white/5 p-3">
              <span className="text-zinc-500 uppercase tracking-widest text-[9px] font-bold">
                Efeitos
              </span>
              <span className="font-semibold text-zinc-200">
                {selectedEffects.length} principal / {alternativeEffects}{" "}
                alternativo
              </span>
            </div>
            <div className="flex flex-col gap-1 border border-white/5 p-3">
              <span className="text-zinc-500 uppercase tracking-widest text-[9px] font-bold">
                Modificadores
              </span>
              <span className="font-semibold text-zinc-200">
                {selectedModifiers.length} principal / {alternativeModifiers}{" "}
                alternativo
              </span>
            </div>
          </div>

          <div className="border border-white/5 p-3 text-[11px] text-zinc-400">
            <span className="text-zinc-500 uppercase tracking-widest text-[9px] font-bold">
              Notas
            </span>
            <p className="mt-2">
              {notes.trim().length > 0
                ? notes
                : "Nenhuma nota adicional informada."}
            </p>
          </div>
        </div>

        <div className="lg:hidden">
          <PowerBuilderPreview
            power={previewPower}
            calculateCost={calculateCost}
            selectedModifierInstances={selectedModifiers}
            selectedEffects={selectedEffects}
            compact
          />
        </div>
      </section>
    );
  },
);

ReviewPanel.displayName = "ReviewPanel";
