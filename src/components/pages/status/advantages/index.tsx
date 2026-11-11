"use client";

import { useCallback, useState } from "react";
import { EditToggle } from "@/components/ui/edit-toggle";
import { useCharacterSheet } from "@/contexts/CharacterSheetContext";
import type { AdvantageInstance } from "@/modules/advantages";
import AdvantageList from "./advantage-list";

export default function AdvantagesSection({
  initialIsEditMode = false,
}: {
  initialIsEditMode?: boolean;
}) {
  const { state, buildReport, updateAdvantages } = useCharacterSheet();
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
      <div className="flex items-center justify-between gap-3">
        <h2 id="advantages-heading" className="text-lg font-semibold">
          Vantagens
        </h2>
        <EditToggle
          isActive={isEditMode}
          onToggle={() => setIsEditMode((previous) => !previous)}
          activeTitle="Desativar modo de edição"
          inactiveTitle="Ativar modo de edição"
        />
      </div>
      <div aria-live="polite" className="sr-only">
        {isEditMode
          ? "Modo de edição de vantagens ativado"
          : "Modo de edição de vantagens desativado"}
      </div>
      <AdvantageList
        advantages={advantages}
        skills={state?.skills ?? []}
        onAdvantagesChange={handleAdvantagesChange}
        violations={buildReport?.violations ?? []}
        isEditMode={isEditMode}
        advantagePointCost={advantagePointCost}
        powerLevel={state?.status.powerLevel ?? 0}
      />
    </section>
  );
}
