"use client";

import React, { createContext, useContext, useCallback, useMemo } from "react";
import { toast } from "@/lib/toast";
import { deriveCanonicalAssetPrice } from "@/modules/character-assets/domain/canonical-asset-pricing";
import { listPowerAssetDependencies } from "@/modules/character-assets/domain/plan-canonical-asset-edit";
import { assertDeviceLinksPreserved } from "@/modules/character-assets/domain/preserve-device-links";
import type { Power } from "@/modules/powers/domain/types";
import { useCharacterSheet } from "./CharacterSheetContext";

interface PowersContextType {
  powers: Power[];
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
        id:
          power.id === "preview" || power.id === "temp-preview-id" || !power.id
            ? crypto.randomUUID()
            : power.id,
      };

      updatePowers((prev) => {
        // Evitar duplicatas exatas de ID se o usuário salvar várias vezes rápido
        if (prev.some((p) => p.id === cleanPower.id)) {
          return prev.map((p) => (p.id === cleanPower.id ? cleanPower : p));
        }
        return [...prev, cleanPower];
      });
      markFieldDirty("powers");
    },
    [updatePowers, markFieldDirty],
  );

  const updatePower = useCallback(
    (power: Power) => {
      if (state) {
        const before = { powers: state.powers, assets: state.assets };
        const next = { ...before, powers: before.powers.map((p) => p.id === power.id ? power : p) };
        try {
          assertDeviceLinksPreserved(before, next);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Revise os vínculos do dispositivo.");
          return;
        }
        const affected = new Set(listPowerAssetDependencies(power.id, before.assets, before.powers));
        const changed = before.assets.filter((asset) => affected.has(asset.id) &&
          JSON.stringify(deriveCanonicalAssetPrice(asset, before)) !==
          JSON.stringify(deriveCanonicalAssetPrice(asset, next)));
        if (changed.length) toast.info("Revise o custo de " + changed.map(({ name }) => name).join(", ") +
          " no Inventário. O valor informado não foi alterado.");
      }
      updatePowers((prev) => prev.map((p) => (p.id === power.id ? power : p)));
      markFieldDirty("powers");
    },
    [state, updatePowers, markFieldDirty],
  );

  const deletePower = useCallback(
    (id: string) => {
      if (state) {
        try {
          assertDeviceLinksPreserved(
            { assets: state.assets, powers: state.powers },
            { assets: state.assets, powers: state.powers.filter((power) => power.id !== id) },
          );
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Revise os vínculos do dispositivo.");
          return;
        }
      }
      updatePowers((prev) => prev.filter((p) => p.id !== id));
      markFieldDirty("powers");
    },
    [state, updatePowers, markFieldDirty],
  );

  const value = useMemo(
    () => ({
      powers,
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
