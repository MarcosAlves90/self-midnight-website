"use client";
import React, { createContext, useContext, useCallback, useMemo } from "react";
import { useCharacterSheet } from "./CharacterSheetContext";
import type { CharacterDocument } from "@/lib/types/character";
import type { CharacterDefenseId } from "@/modules/character-defense/domain/types";
import { isManualDefenseBonus } from "@/modules/character-defense/domain/manual-bonuses";

interface DefensesContextType {
  defenses: NonNullable<CharacterDocument["defenses"]>;
  updateDefense: (
    key: CharacterDefenseId,
    value: number,
  ) => void;
  updateManualDefenseBonus: (id: CharacterDefenseId, value: number) => void;
  markFieldDirty: (field?: string) => void;
}

const DefensesContext = createContext<DefensesContextType | undefined>(
  undefined,
);

export const DefensesProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const {
    state,
    updateDefenses,
    markFieldDirty: markSheetDirty,
  } = useCharacterSheet();

  const defenses = useMemo(
    () => ({
      aparar: state?.defenses?.aparar ?? 0,
      esquiva: state?.defenses?.esquiva ?? 0,
      fortitude: state?.defenses?.fortitude ?? 0,
      resistencia: state?.defenses?.resistencia ?? 0,
      vontade: state?.defenses?.vontade ?? 0,
      ...(state?.defenses?.manualBonuses ? { manualBonuses: state.defenses.manualBonuses } : {}),
    }),
    [state?.defenses],
  );

  const updateDefense = useCallback(
    (key: CharacterDefenseId, value: number) => {
      if (!updateDefenses) return;
      const baseDefenses = {
        aparar: 0,
        esquiva: 0,
        fortitude: 0,
        resistencia: 0,
        vontade: 0,
      } as NonNullable<CharacterDocument["defenses"]>;
      updateDefenses((prev) => ({
        ...baseDefenses,
        ...(prev || {}),
        [key]: value,
      }));
    },
    [updateDefenses],
  );

  const updateManualDefenseBonus = useCallback(
    (id: CharacterDefenseId, value: number) => {
      if (!isManualDefenseBonus(value)) return;
      updateDefenses((prev) => {
        if ((prev?.manualBonuses?.[id] ?? 0) === value) return prev;
        const manualBonuses = { ...prev?.manualBonuses };
        if (value === 0) delete manualBonuses[id];
        else manualBonuses[id] = value;
        return { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0, ...prev, manualBonuses };
      });
    },
    [updateDefenses],
  );

  const markFieldDirty = useCallback(
    (field: string = "defenses") => {
      markSheetDirty(field);
    },
    [markSheetDirty],
  );

  return (
    <DefensesContext.Provider
      value={{ defenses, updateDefense, updateManualDefenseBonus, markFieldDirty }}
    >
      {children}
    </DefensesContext.Provider>
  );
};

export function useDefenses() {
  const ctx = useContext(DefensesContext);
  if (!ctx)
    throw new Error("useDefenses must be used within a DefensesProvider");
  return ctx;
}
