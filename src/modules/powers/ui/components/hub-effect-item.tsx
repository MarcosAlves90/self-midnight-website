"use client";

import { memo, useMemo } from "react";
import { Layers, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HubCollapsibleSection } from "./hub-collapsible-section";
import { EffectDescriptorEditor } from "./descriptor-scope-editor";
import { AttackProfilePicker } from "./attack-profile-picker";
import { QuickEffectOptions } from "./quick-options";
import { EffectModifierManager } from "../effect-modifier-manager";
import { Effect, EffectOptions, Modifier, ModifierInstance } from "../types";
import { calculatePowerCost } from "@/modules/powers";
import { usePowerBuilderContext } from "../context/PowerBuilderContext";
import {
  countModifierApplications,
  getAfflictionMaximumDegree,
} from "../../domain/modifier-applications";
import { getEffectivePowerEffectAction } from "../../domain/power-effect-profile";

interface HubEffectItemProps {
  effect: Effect;
  inheritedDescriptors?: readonly string[];
  effectDescriptors?: readonly string[];
  onEffectDescriptorsChange?: (values: string[]) => void;
  isExpanded: boolean;
  onToggle: () => void;
  // Permite sobrescrever dados quando dentro de um slot alternativo
  overrideHandlers?: {
    rank: number;
    effectOptions: Record<string, EffectOptions>;
    selectedModifierInstances: ModifierInstance[];
    onToggleEffect: (effect: Effect) => void;
    onUpdateEffectOptions: (id: string, opts: EffectOptions) => void;
    onAddModifier: (m: Modifier, effectId: string) => void;
    onRemoveModifier: (id: string) => void;
    onUpdateModifierOptions: (
      id: string,
      opts: Record<string, unknown>,
    ) => void;
    availableExtras?: Modifier[];
    availableFlaws?: Modifier[];
  };
}

export const HubEffectItem = memo(
  ({ effect, inheritedDescriptors = [], effectDescriptors = [], onEffectDescriptorsChange, isExpanded, onToggle, overrideHandlers }: HubEffectItemProps) => {
    const context = usePowerBuilderContext();

    // Resolve handlers (prioridade para override se existir)
    const handlers = overrideHandlers || context;
    const {
      rank,
      effectOptions,
      selectedModifierInstances,
      onToggleEffect,
      onUpdateEffectOptions,
      onAddModifier,
      onRemoveModifier,
      onUpdateModifierOptions,
    } = handlers;

    const resolvedExtras =
      overrideHandlers?.availableExtras ?? context.availableExtras;
    const resolvedFlaws =
      overrideHandlers?.availableFlaws ?? context.availableFlaws;

    const extraConditionCount = useMemo(
      () =>
        countModifierApplications(
          selectedModifierInstances,
          effect.id,
          "condicao-extra",
        ),
      [effect.id, selectedModifierInstances],
    );

    const maxAfflictionDegree = useMemo(
      () =>
        getAfflictionMaximumDegree(
          countModifierApplications(
            selectedModifierInstances,
            effect.id,
            "grau-limitado",
          ),
        ),
      [effect.id, selectedModifierInstances],
    );

    const currentEffectOptions = effectOptions[effect.id] || {};
    const effectiveAction = getEffectivePowerEffectAction(
      effect.id,
      currentEffectOptions.action ?? effect.action,
      selectedModifierInstances,
    );

    const currentEffectCost = useMemo(
      () =>
        calculatePowerCost(
          [effect],
          selectedModifierInstances,
          effectOptions,
          effectOptions[effect.id]?.rank ?? rank,
          false, // This is an individual effect, not the whole power.
        ),
      [effect, selectedModifierInstances, effectOptions, rank],
    );

    const displayName = effectOptions[effect.id]?.customName || effect.name;

    return (
      <HubCollapsibleSection
        isOpen={isExpanded}
        onToggle={onToggle}
        icon={<Layers className="h-4 w-4" />}
        title={
          <span className="block">
            {displayName}
            {displayName !== effect.name && (
              <span className="ml-1 text-xs text-muted-foreground">
                ({effect.name})
              </span>
            )}
          </span>
        }
        actions={
          <>
            <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
              Grad. {effectOptions[effect.id]?.rank ?? rank}
            </span>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-primary">
              {currentEffectCost} PP
            </span>
            <Button
              type="button"
              variant="ghost"
              size="toolbar-icon"
              aria-label={`Remover ${displayName}`}
              className="text-muted-foreground hover:text-destructive"
              onClick={() => onToggleEffect(effect)}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </>
        }
      >
        <div className="min-w-0 space-y-4 border-t p-3">
          {onEffectDescriptorsChange && <EffectDescriptorEditor inheritedDescriptors={inheritedDescriptors} values={effectDescriptors}
            onChange={onEffectDescriptorsChange} />}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="space-y-4">
              <QuickEffectOptions
                effect={effect}
                options={currentEffectOptions}
                effectiveAction={effectiveAction}
                rank={rank}
                extraConditionCount={extraConditionCount}
                maxAfflictionDegree={maxAfflictionDegree}
                onUpdate={(opts) => onUpdateEffectOptions(effect.id, opts)}
              />
              <AttackProfilePicker
                effect={effect}
                rank={rank}
                options={currentEffectOptions}
                modifiers={selectedModifierInstances}
                onChange={(opts) => onUpdateEffectOptions(effect.id, opts)}
              />
            </div>

            <div className="space-y-4">
              <EffectModifierManager
                effectId={effect.id}
                effect={effect}
                effectRank={currentEffectOptions.rank ?? rank}
                effectOptions={currentEffectOptions}
                effectiveAction={effectiveAction}
                selectedModifierInstances={selectedModifierInstances}
                onAddModifier={onAddModifier}
                onRemoveModifier={onRemoveModifier}
                onUpdateModifierOptions={onUpdateModifierOptions}
                availableExtras={resolvedExtras}
                availableFlaws={resolvedFlaws}
              />
            </div>
          </div>
        </div>
      </HubCollapsibleSection>
    );
  },
);

HubEffectItem.displayName = "HubEffectItem";
