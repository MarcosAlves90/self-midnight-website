"use client";

import { memo, useMemo } from "react";
import { Power, ModifierInstance, Effect } from "./types";
import { PowerProfileDiagnostics } from "./power-profile-diagnostics";
import { PowerCard } from "./power-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ENHANCED_TRAIT_ID, readEnhancedBuildRows } from "../domain/enhanced-trait-build";
import {
  calculateArrayMemberBudget,
  calculatePowerTotalCostDomain,
  DYNAMIC_ALTERNATE_MODIFIER_ID,
  doesModifierApplyToEffectDomain,
  getPowerModifierCostPerRankDomain,
  isRemovableModifier,
  getPowerModifierIsFlatDomain,
  getEnhancedTraitCostBreakdown,
  getRankedEffectCostBreakdown,
} from "../domain/power-cost";

interface PowerBuilderPreviewProps {
  power: Power;
  calculateCost: () => number;
  selectedModifierInstances: ModifierInstance[];
  selectedEffects: Effect[];
  className?: string;
  compact?: boolean;
}

export const PowerBuilderPreview = memo(
  ({
    power,
    calculateCost,
    selectedModifierInstances,
    selectedEffects,
    className,
    compact,
  }: PowerBuilderPreviewProps) => {
    const rankedCosts = selectedEffects.flatMap((effect) => {
      const options = power.effectOptions?.[effect.id] ?? {};
      if (effect.id === ENHANCED_TRAIT_ID && readEnhancedBuildRows(options)) return [];
      return [{
        id: effect.id,
        name: effect.name,
        ...getRankedEffectCostBreakdown(effect, options, selectedModifierInstances, power.rank),
      }];
    });
    const isArray = Boolean(power.alternatives?.length);
    const flatCost = useMemo(
      () =>
        selectedModifierInstances
          .filter(
            (instance) =>
              !isRemovableModifier(instance) &&
              (!isArray ||
                instance.modifierId !== DYNAMIC_ALTERNATE_MODIFIER_ID),
          )
          .flatMap((m) => {
            const effect = selectedEffects.find(
              (candidate) =>
                getPowerModifierIsFlatDomain(candidate, m) &&
                doesModifierApplyToEffectDomain(m, candidate.id),
            );
            if (effect === undefined || (effect.id === ENHANCED_TRAIT_ID && readEnhancedBuildRows(power.effectOptions?.[effect.id] ?? {}))) return [];
            return [
              getPowerModifierCostPerRankDomain(
                effect,
                power.effectOptions?.[effect.id] ?? {},
                m,
              ),
            ];
          })
          .reduce((acc, cost) => acc + cost, 0),
      [
        power.effectOptions,
        selectedEffects,
        selectedModifierInstances,
        isArray,
      ],
    );

    const enhancedCosts = selectedEffects.flatMap(
      (effect) =>
        getEnhancedTraitCostBreakdown(
          effect,
          power.effectOptions?.[effect.id] ?? {},
          selectedModifierInstances.filter(
            (entry) =>
              !isArray || entry.modifierId !== DYNAMIC_ALTERNATE_MODIFIER_ID,
          ),
        ) ?? [],
    );
    const totalCost = calculateCost();
    const grossCost = calculatePowerTotalCostDomain({
      ...power,
      modifiers: power.modifiers.filter((entry) => !isRemovableModifier(entry)),
    });
    const removableDiscount = grossCost - totalCost;
    const arrayFees = isArray
      ? grossCost -
        calculateArrayMemberBudget(
          power.effects,
          power.modifiers,
          power.effectOptions ?? {},
          power.rank,
        )
      : 0;

    return (
      <div className={cn("min-w-0 space-y-3", className)}>
        <PowerCard power={power} isEditMode={false} />
        {selectedEffects.length > 0 && (
          <PowerProfileDiagnostics power={power} />
        )}
        <Card className={cn("gap-3", compact ? "py-3" : "py-4")}>
          <CardHeader className="px-3 sm:px-4">
            <CardTitle className="text-sm">Composição do custo</CardTitle>
          </CardHeader>
          <CardContent className="px-3 sm:px-4">
            <dl className="space-y-2 text-sm tabular-nums">
              {enhancedCosts.length > 0 &&
                enhancedCosts.map((entry) => (
                  <div
                    className="flex justify-between gap-2"
                    key={entry.scopeKey}
                  >
                    <dt>{entry.label}</dt>
                    <dd className="shrink-0">
                      {entry.gross} PP
                      {entry.discount > 0 && " − " + entry.discount + " PP"}
                      {entry.flat !== 0 &&
                        " (" + entry.flat + " PP fixos)"} = {entry.total} PP
                    </dd>
                  </div>
                ))}
              {rankedCosts.map(({ id, name, bands, total }) => (
                <div className="flex justify-between gap-2" key={id}>
                  <dt className="min-w-0">
                    {name}
                    <span className="block text-xs text-muted-foreground">
                      {bands.length === 1
                        ? bands[0].points + ":" + bands[0].ranksPerPoint
                        : bands.map((band) =>
                            band.ranks + " × " + band.points + ":" + band.ranksPerPoint
                          ).join(" · ")}
                      {" (PP:graduações)"}
                    </span>
                  </dt>
                  <dd className="shrink-0">{total} PP</dd>
                </div>
              ))}
              {flatCost !== 0 && (
                <div className="flex justify-between gap-2">
                  <dt>Modificadores fixos</dt>
                  <dd className="shrink-0">{flatCost > 0 ? "+" : ""}{flatCost} PP</dd>
                </div>
              )}
              {arrayFees > 0 && (
                <div className="flex justify-between gap-2">
                  <dt>Taxas do arranjo</dt>
                  <dd className="shrink-0">+{arrayFees} PP</dd>
                </div>
              )}
              {removableDiscount > 0 && (
                <div className="flex justify-between gap-2">
                  <dt>Desconto por removibilidade</dt>
                  <dd className="shrink-0">−{removableDiscount} PP</dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 border-t pt-2 font-semibold">
                <dt>Total final</dt>
                <dd className="shrink-0 text-primary">{totalCost} PP</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>
    );
  },
);

PowerBuilderPreview.displayName = "PowerBuilderPreview";
