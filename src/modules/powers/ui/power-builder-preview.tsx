"use client";

import { memo, useMemo } from "react";
import { Power, ModifierInstance, Effect } from "./types";
import { PowerProfileDiagnostics } from "./power-profile-diagnostics";
import { PowerCard } from "./power-card";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  doesModifierApplyToEffectDomain,
  getPowerModifierCostPerRankDomain,
  isRemovableModifier,
  getPowerModifierIsFlatDomain,
  getPowerModifierRankDomain,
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
    const baseCost = useMemo(
      () =>
        selectedEffects.reduce((acc: number, e: Effect) => {
          const opts = power.effectOptions?.[e.id];
          const r = opts?.rank ?? 1;
          const b = opts?.ppCost ?? e.baseCost;
          return acc + r * b;
        }, 0),
      [power.effectOptions, selectedEffects],
    );

    const extrasCost = useMemo(
      () =>
        selectedEffects.reduce((effectTotal, effect) => {
          const options = power.effectOptions?.[effect.id] ?? {};
          const effectTotalModifiers = selectedModifierInstances
            .filter(
              (m) =>
                m.modifier.type === "extra" &&
                !getPowerModifierIsFlatDomain(effect, m) &&
                doesModifierApplyToEffectDomain(m, effect.id),
            )
            .reduce((modifierTotal, m) => {
              const modifierRank = getPowerModifierRankDomain(
                effect,
                options,
                m,
                power.rank,
              );
              return (
                modifierTotal +
                getPowerModifierCostPerRankDomain(effect, options, m) *
                  modifierRank
              );
            }, 0);
          return effectTotal + effectTotalModifiers;
        }, 0),
      [
        power.effectOptions,
        power.rank,
        selectedEffects,
        selectedModifierInstances,
      ],
    );

    const flawsCost = useMemo(
      () =>
        selectedEffects.reduce((effectTotal, effect) => {
          const options = power.effectOptions?.[effect.id] ?? {};
          const effectTotalModifiers = selectedModifierInstances
            .filter(
              (m) =>
                m.modifier.type === "falha" &&
                !getPowerModifierIsFlatDomain(effect, m) &&
                doesModifierApplyToEffectDomain(m, effect.id),
            )
            .reduce((modifierTotal, m) => {
              const modifierRank = getPowerModifierRankDomain(
                effect,
                options,
                m,
                power.rank,
              );
              return (
                modifierTotal +
                getPowerModifierCostPerRankDomain(effect, options, m) *
                  modifierRank
              );
            }, 0);
          return effectTotal + effectTotalModifiers;
        }, 0),
      [
        power.effectOptions,
        power.rank,
        selectedEffects,
        selectedModifierInstances,
      ],
    );

    const flatCost = useMemo(
      () =>
        selectedModifierInstances
          .filter((instance) => !isRemovableModifier(instance))
          .flatMap((m) => {
            const effect = selectedEffects.find(
              (candidate) =>
                getPowerModifierIsFlatDomain(candidate, m) &&
                doesModifierApplyToEffectDomain(m, candidate.id),
            );
            if (effect === undefined) return [];
            return [
              getPowerModifierCostPerRankDomain(
                effect,
                power.effectOptions?.[effect.id] ?? {},
                m,
              ),
            ];
          })
          .reduce((acc, cost) => acc + cost, 0),
      [power.effectOptions, selectedEffects, selectedModifierInstances],
    );

    return (
      <div
        className={cn(
          "flex flex-col bg-muted/5 border-border/50",
          compact ? "rounded-xl" : "",
          className,
        )}
      >
        <div
          className={cn("sticky top-6", compact ? "space-y-3" : "space-y-5")}
        >
          <div>
            <PowerCard power={power} isEditMode={false} />
            {selectedEffects.length > 0 && <PowerProfileDiagnostics power={power} />}

          </div>

          <div
            className={cn(
              "bg-background/50 border border-border/50",
              compact ? "p-3 space-y-3" : "p-4 space-y-4",
            )}
          >
            <h4
              className={cn(
                "font-semibold text-foreground flex items-center gap-2",
                compact ? "text-xs" : "text-sm",
              )}
            >
              <Sparkles
                className={cn(
                  "text-blue-400",
                  compact ? "h-3.5 w-3.5" : "h-4 w-4",
                )}
              />
              Custo Total
            </h4>

            <div className={cn("space-y-2", compact ? "text-xs" : "text-sm")}>
              <div className="flex justify-between text-muted-foreground">
                <span>Base ({selectedEffects.length} efeitos)</span>
                <span>{baseCost} PP</span>
              </div>

              {selectedModifierInstances.length > 0 && (
                <>
                  <div className="flex justify-between text-emerald-400">
                    <span>Extras (Graduação)</span>
                    <span>+{extrasCost} PP</span>
                  </div>
                  <div className="flex justify-between text-rose-400">
                    <span>Falhas (Graduação)</span>
                    <span>{flawsCost} PP</span>
                  </div>
                  <div className="flex justify-between text-blue-400 border-t border-border/50 pt-1 mt-1">
                    <span>Modificadores Fixos</span>
                    <span>{flatCost} PP</span>
                  </div>
                </>
              )}
            </div>

            <div
              className={cn(
                "border-t border-border/50 flex items-center justify-between",
                compact ? "pt-3" : "pt-4",
              )}
            >
              <span
                className={cn(
                  "font-medium text-muted-foreground",
                  compact ? "text-xs" : "text-sm",
                )}
              >
                Total Final
              </span>
              <span
                className={cn(
                  "font-bold text-blue-400",
                  compact ? "text-xl" : "text-2xl",
                )}
              >
                {calculateCost()} PP
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  },
);

PowerBuilderPreview.displayName = "PowerBuilderPreview";
