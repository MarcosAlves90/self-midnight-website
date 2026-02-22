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
import { calculatePowerCost, filterModifiers } from "@/lib/powers/utils";
import { Button } from "@/components/ui/button";
import { useCustomDescriptors } from "@/contexts/CustomDescriptorsContext";
import { PowerBuilderProvider } from "./context/PowerBuilderContext";
import {
  COMMON_EXTRAS,
  COMMON_FLAWS,
  EFFECT_SPECIFIC_EXTRAS,
  EFFECT_SPECIFIC_FLAWS,
} from "@/lib/powers";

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

    const totalCost = useMemo(
      () => basePowerCost + (alternatives?.length || 0),
      [basePowerCost, alternatives],
    );

    const excludeIds = useMemo(() => {
      if (targetGroup === "primary") {
        return selectedEffects.map((e) => e.id);
      }

      const altId = (targetGroup as { alternativeId: string }).alternativeId;
      return (
        alternatives
          .find((a) => a.id === altId)
          ?.effects.map((e) => e.id) || []
      );
    }, [targetGroup, selectedEffects, alternatives]);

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
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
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
                  <AlternativeArrangementSlot
                    key={alt.id}
                    alt={alt}
                    basePowerLimit={basePowerCost}
                    expandedIds={expandedIds}
                    onToggleExpand={toggleExpand}
                    onSelectAlternative={(id) => {
                      setTargetGroup({ alternativeId: id });
                      setSelectorOpen(true);
                    }}
                    onUpdateAlternative={onUpdateAlternative}
                    onRemoveAlternative={onRemoveAlternative}
                    onSwapAlternativeWithPrimary={onSwapAlternativeWithPrimary}
                  />
                ))}
              </div>
            </section>

          </div>

          {/* Catálogo de Efeitos (Modal) */}
          {selectorOpen && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-background/70 backdrop-blur-sm animate-in fade-in duration-200">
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

interface AlternativeArrangementSlotProps {
  alt: Power;
  basePowerLimit: number;
  expandedIds: string[];
  onToggleExpand: (id: string) => void;
  onSelectAlternative: (id: string) => void;
  onUpdateAlternative: (id: string, updates: Partial<Power>) => void;
  onRemoveAlternative: (id: string) => void;
  onSwapAlternativeWithPrimary: (id: string) => void;
}

const AlternativeArrangementSlot = memo(
  ({
    alt,
    basePowerLimit,
    expandedIds,
    onToggleExpand,
    onSelectAlternative,
    onUpdateAlternative,
    onRemoveAlternative,
    onSwapAlternativeWithPrimary,
  }: AlternativeArrangementSlotProps) => {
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

    const handleAddEffect = useCallback(() => {
      onSelectAlternative(alt.id);
    }, [onSelectAlternative, alt.id]);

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
            m.id === id ? { ...m, options: { ...(m.options || {}), ...opts } } : m
          ),
        });
      },
      [alt.id, alt.modifiers, onUpdateAlternative],
    );

    return (
      <HubArrangementSlot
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
        onToggle={() => onToggleExpand(alt.id)}
        onAddEffect={handleAddEffect}
        onRemoveEffect={handleRemoveEffect}
        onUpdateEffectOptions={handleUpdateEffectOptions}
        onAddModifier={handleAddModifier}
        onRemoveModifier={handleRemoveModifier}
        onUpdateModifierOptions={handleUpdateModifierOptions}
        onSwapWithPrimary={() => onSwapAlternativeWithPrimary(alt.id)}
        onDelete={() => onRemoveAlternative(alt.id)}
        basePowerLimit={basePowerLimit}
        availableExtras={availableExtras}
        availableFlaws={availableFlaws}
        expandedIds={expandedIds}
        onToggleExpand={onToggleExpand}
      />
    );
  },
);

AlternativeArrangementSlot.displayName = "AlternativeArrangementSlot";
