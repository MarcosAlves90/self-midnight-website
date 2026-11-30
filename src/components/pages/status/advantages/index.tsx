"use client";

import { StatusHeader } from "@/components/ui/status-controls";
import { useCallback, useState } from "react";
import { EditToggle } from "@/components/ui/edit-toggle";
import { useCharacterSheet } from "@/contexts/CharacterSheetContext";
import type { AdvantageInstance } from "@/modules/advantages";
import AdvantageList from "./advantage-list";
import { CompanionBudgetPanel } from "./companion-budget-panel";

export default function AdvantagesSection({
  initialIsEditMode = false,
}: {
  initialIsEditMode?: boolean;
}) {
  const { state, isReady, buildReport, updateAdvantages } = useCharacterSheet();
  const [isEditMode, setIsEditMode] = useState(initialIsEditMode);
  const advantages = state?.advantages ?? [];
  const rawAdvantagePointCost = buildReport?.budget.spentByCategory.advantages;
  const advantagePointCost =
    typeof rawAdvantagePointCost === "number" &&
    Number.isFinite(rawAdvantagePointCost)
      ? rawAdvantagePointCost
      : null;

  const handleAdvantagesChange = useCallback(
    (
      updater:
        | AdvantageInstance[]
        | ((previous: AdvantageInstance[]) => AdvantageInstance[]),
    ) => {
      updateAdvantages(updater);
    },
    [updateAdvantages],
  );

  return (
    <section aria-labelledby="advantages-heading" className="min-w-0 space-y-4">
      <StatusHeader
        id="advantages-heading"
        title="Vantagens"
        actions={
          <EditToggle
            isActive={isEditMode}
            onToggle={() => setIsEditMode((previous) => !previous)}
            label="Editar vantagens"
            activeTitle="Desativar modo de edição"
            inactiveTitle="Ativar modo de edição"
          />
        }
      />
      <div aria-live="polite" className="sr-only">
        {isEditMode
          ? "Modo de edição de vantagens ativado"
          : "Modo de edição de vantagens desativado"}
      </div>
      <AdvantageList
        advantages={advantages}
        skills={state?.skills ?? []}
        powers={state?.powers ?? []}
        onAdvantagesChange={handleAdvantagesChange}
        violations={buildReport?.violations ?? []}
        isEditMode={isEditMode}
        advantagePointCost={advantagePointCost}
        powerLevel={state?.status.powerLevel ?? 0}
      />
      {isReady &&
        advantages.some(
          ({ advantageId }) =>
            advantageId === "capanga" || advantageId === "sidekick",
        ) && (
          <CompanionBudgetPanel
            advantages={advantages}
            ownerPowerPoints={buildReport?.budget.initial}
            isEditMode={isEditMode}
            onAdvantagesChange={handleAdvantagesChange}
          />
        )}
    </section>
  );
}
