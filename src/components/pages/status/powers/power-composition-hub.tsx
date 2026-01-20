"use client";

import { memo, useState, useMemo, useCallback } from "react";
import {
  Plus,
  Zap,
  ArrowRight
} from "lucide-react";
import { HubGlobalConfig } from "./components/hub-global-config";

import { HubArrangementSlot } from "./components/hub-arrangement-slot";
import { PowerSummaryHeader } from "./components/summary-header";
import {
  Effect,
  EffectOptions,
  Modifier,
  ModifierInstance,
  Power,
} from "./types";
import { EffectSelector } from "./effect-selector";
import { calculatePowerCost } from "@/lib/powers/utils";
import { Button } from "@/components/ui/button";
import { useCustomDescriptors } from "@/contexts/CustomDescriptorsContext";
import { PowerBuilderProvider } from "./context/PowerBuilderContext";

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
    const [expandedIds, setExpandedIds] = useState<string[]>(["global-config"]);
    const [selectorOpen, setSelectorOpen] = useState(false);
    const [targetGroup, setTargetGroup] = useState<
      "primary" | { alternativeId: string }
    >("primary");
    const { customDescriptors } = useCustomDescriptors();

    const toggleExpand = useCallback((id: string) =>
      setExpandedIds((prev) =>
        prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
      ), []);

    const basePowerCost = useMemo(() => {
      return calculatePowerCost(
        selectedEffects,
        selectedModifierInstances,
        effectOptions,
        rank
      );
    }, [
      selectedEffects,
      selectedModifierInstances,
      effectOptions,
      rank,
    ]);

    const totalCost = basePowerCost + (alternatives?.length || 0);

    const handleEffectSelect = useCallback((effect: Effect) => {
      if (targetGroup === "primary") {
        onToggleEffect(effect);
      } else {
        const altId = typeof targetGroup === 'object' ? targetGroup.alternativeId : null;
        if (altId) {
          const alt = alternatives.find((a) => a.id === altId);
          if (alt) {
            onUpdateAlternative(alt.id, { effects: [...alt.effects, effect] });
          }
        }
      }
      setSelectorOpen(false);
    }, [targetGroup, alternatives, onToggleEffect, onUpdateAlternative]);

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

          <div className="flex-1 overflow-y-auto p-2 space-y-6 custom-scrollbar">
            {/* Bloco 0: Parâmetros Globais e Descritores */}
            <section className="space-y-3">
              <HubGlobalConfig
                expanded={expandedIds.includes("global-config")}
                onToggle={() => toggleExpand("global-config")}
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

            {/* Seção de Efeitos (Arranjo Principal) */}
            <section className="space-y-4">
              <HubArrangementSlot
                id="primary-arrangement"
                name={primaryArrangementName}
                onNameChange={onPrimaryArrangementNameChange}
                effects={selectedEffects}
                modifiers={selectedModifierInstances}
                effectOptions={effectOptions}
                rank={rank}
                variant="blue"
                icon={Zap}
                isExpanded={expandedIds.includes("primary-arrangement")}
                onToggle={() => toggleExpand("primary-arrangement")}
                onAddEffect={() => {
                  setTargetGroup("primary");
                  setSelectorOpen(true);
                }}
                onRemoveEffect={onToggleEffect}
                onUpdateEffectOptions={onUpdateEffectOptions}
                onAddModifier={onAddModifier}
                onRemoveModifier={onRemoveModifier}
                onUpdateModifierOptions={onUpdateModifierOptions}
                expandedIds={expandedIds}
                onToggleExpand={toggleExpand}
              />
            </section>

            {/* Bloco 3: Arranjos Alternativos */}
            <section className="space-y-4 pt-4 border-t border-white/5">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <h4 className="text-[10px] font-black uppercase tracking-[0.25em] text-emerald-500/70">
                    Arranjos Alternativos
                  </h4>
                  <p className="text-[10px] text-zinc-500 font-medium">
                    Slots para variações do mesmo poder (Custo fixo: 1 PP/slot).
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onAddAlternative}
                  className="h-8 border-emerald-500/20 bg-emerald-500/5 hover:bg-emerald-500/10 text-emerald-400 rounded-none text-[10px] font-bold uppercase tracking-wider gap-2"
                >
                  <Plus className="h-3 w-3" /> Novo Slot Alt
                </Button>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {alternatives.map((alt) => (
                  <HubArrangementSlot
                    key={alt.id}
                    id={alt.id}
                    name={alt.name}
                    onNameChange={(val) => onUpdateAlternative(alt.id, { name: val })}
                    effects={alt.effects}
                    modifiers={alt.modifiers || []}
                    effectOptions={alt.effectOptions || {}}
                    rank={alt.rank}
                    variant="emerald"
                    icon={ArrowRight}
                    isExpanded={expandedIds.includes(alt.id)}
                    onToggle={() => toggleExpand(alt.id)}
                    onAddEffect={() => {
                      setTargetGroup({ alternativeId: alt.id });
                      setSelectorOpen(true);
                    }}
                    onRemoveEffect={(effect) => {
                        onUpdateAlternative(alt.id, {
                            effects: alt.effects.filter((e) => e.id !== effect.id),
                        });
                    }}
                    onUpdateEffectOptions={(effectId, opts) => {
                        onUpdateAlternative(alt.id, {
                            effectOptions: {
                              ...(alt.effectOptions || {}),
                              [effectId]: opts,
                            },
                        });
                    }}
                    onAddModifier={(m, effectId) => {
                        const newId = Math.random().toString(36).substr(2, 9);
                        const newModifierInstance: ModifierInstance = {
                            id: newId,
                            modifierId: m.id,
                            modifier: m,
                            appliesTo: [effectId],
                        };
                        onUpdateAlternative(alt.id, {
                            modifiers: [...(alt.modifiers || []), newModifierInstance],
                        });
                    }}
                    onRemoveModifier={(id) => {
                        onUpdateAlternative(alt.id, {
                            modifiers: (alt.modifiers || []).filter((m) => m.id !== id),
                        });
                    }}
                    onUpdateModifierOptions={(id, opts) => {
                        onUpdateAlternative(alt.id, {
                            modifiers: (alt.modifiers || []).map((m) =>
                              m.id === id ? { ...m, options: { ...(m.options || {}), ...opts } } : m
                            ),
                        });
                    }}
                    onSwapWithPrimary={() => onSwapAlternativeWithPrimary(alt.id)}
                    onDelete={() => onRemoveAlternative(alt.id)}
                    basePowerLimit={basePowerCost}
                    expandedIds={expandedIds}
                    onToggleExpand={toggleExpand}
                  />
                ))}
              </div>
            </section>

          </div>

          {/* Catálogo de Efeitos (Modal) */}
          {selectorOpen && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
              <div className="w-full max-w-lg h-[80vh]">
                <EffectSelector
                  onClose={() => setSelectorOpen(false)}
                  onSelect={handleEffectSelect}
                  excludeIds={
                    targetGroup === "primary"
                      ? selectedEffects.map((e) => e.id)
                      : alternatives
                          .find((a) => a.id === (targetGroup as { alternativeId: string }).alternativeId)
                          ?.effects.map((e) => e.id) || []
                  }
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
