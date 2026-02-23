"use client";

import React, { createContext, useContext, useCallback, useMemo } from "react";
import { Power } from "@/modules/powers/ui/types";
import { useCharacterSheet } from "./CharacterSheetContext";

interface PowersContextType {
  powers: Power[];
  setPowers: React.Dispatch<React.SetStateAction<Power[]>>;
  updatePowers: (action: React.SetStateAction<Power[]>) => void;
  addPower: (power: Power) => void;
  updatePower: (power: Power) => void;
  deletePower: (id: string) => void;
  isSyncing: boolean;
  dirtyFields: Set<string>;
  markFieldDirty: (field: string) => void;
}

const PowersContext = createContext<PowersContextType | undefined>(undefined);

export const PowersProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const {
    state,
    updatePowers: updateSheet,
    isSyncing,
    dirtyFields,
    markFieldDirty,
  } = useCharacterSheet();

  const powers = useMemo(() => state?.powers ?? [], [state?.powers]);

  const updatePowers = useCallback(
    (action: React.SetStateAction<Power[]>) => {
      updateSheet(action);
    },
    [updateSheet],
  );

  const addPower = useCallback(
    (power: Power) => {
      // Garantir que o ID é único e não é um ID temporário
      const cleanPower = {
        ...power,
        id: (power.id === "preview" || power.id === "temp-preview-id" || !power.id)
          ? crypto.randomUUID()
          : power.id
      };
      
      updatePowers((prev) => {
        // Evitar duplicatas exatas de ID se o usuário salvar várias vezes rápido
        if (prev.some(p => p.id === cleanPower.id)) {
          return prev.map(p => p.id === cleanPower.id ? cleanPower : p);
        }
        return [...prev, cleanPower];
      });
      markFieldDirty("powers");
    },
    [updatePowers, markFieldDirty],
  );

  const updatePower = useCallback(
    (power: Power) => {
      updatePowers((prev) => prev.map((p) => (p.id === power.id ? power : p)));
      markFieldDirty("powers");
    },
    [updatePowers, markFieldDirty],
  );

  const deletePower = useCallback(
    (id: string) => {
      updatePowers((prev) => prev.filter((p) => p.id !== id));
      markFieldDirty("powers");
    },
    [updatePowers, markFieldDirty],
  );

  const value = useMemo(
    () => ({
      powers,
      setPowers: () => {}, // No longer used directly
      updatePowers,
      addPower,
      updatePower,
      deletePower,
      isSyncing,
      dirtyFields,
      markFieldDirty,
    }),
    [
      powers,
      updatePowers,
      addPower,
      updatePower,
      deletePower,
      isSyncing,
      dirtyFields,
      markFieldDirty,
    ],
  );

  return (
    <PowersContext.Provider value={value}>{children}</PowersContext.Provider>
  );
};

export const usePowersContext = () => {
  const context = useContext(PowersContext);
  if (context === undefined) {
    throw new Error("usePowersContext must be used within a PowersProvider");
  }
  return context;
};
