"use client";
import React, { createContext, useContext, useCallback, useMemo } from "react";
import type { Attribute } from "@/lib/types/character";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import { useCharacterSheet, type CharacterSheetContextType, type CharacterSheetState } from "./CharacterSheetContext";
import type {
  RuleViolation,
  CharacterBuildReport,
} from "@/modules/character-build";

interface AttributesContextType {
  attributes: Attribute[];
  constructProfile?: CharacterSheetState["constructProfile"];
  buyConstructAbility: CharacterSheetContextType["buyConstructAbility"];
  updateAttributes: (action: React.SetStateAction<Attribute[]>) => void;
  resetAttributes: () => void;
  isSyncing: boolean;
  dirtyFields: Set<string>;
  markFieldDirty: (field: string) => void;
  lastPrecisionViolation: RuleViolation | null;
  buildReport: CharacterBuildReport | null;
}

const AttributesContext = createContext<AttributesContextType | undefined>(
  undefined,
);

export const AttributesProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const {
    state,
    updateAttributes: updateSheet,
    buyConstructAbility,
    isSyncing,
    dirtyFields,
    markFieldDirty,
    lastPrecisionViolation,
    buildReport,
  } = useCharacterSheet();

  const attributes = state?.attributes ?? INITIAL_ATTRIBUTES;
  const constructProfile = state?.constructProfile;

  const updateAttributes = useCallback(
    (action: React.SetStateAction<Attribute[]>) => {
      updateSheet(action);
    },
    [updateSheet],
  );

  const resetAttributes = useCallback(() => {
    updateSheet(INITIAL_ATTRIBUTES);
  }, [updateSheet]);

  const value = useMemo(
    () => ({
      attributes,
      constructProfile,
      buyConstructAbility,
      updateAttributes,
      resetAttributes,
      isSyncing,
      dirtyFields,
      markFieldDirty,
      lastPrecisionViolation,
      buildReport,
    }),
    [
      attributes,
      constructProfile,
      buyConstructAbility,
      updateAttributes,
      resetAttributes,
      isSyncing,
      dirtyFields,
      markFieldDirty,
      lastPrecisionViolation,
      buildReport,
    ],
  );

  return (
    <AttributesContext.Provider value={value}>
      {children}
    </AttributesContext.Provider>
  );
};

export function useAttributesContext() {
  const context = useContext(AttributesContext);
  if (!context)
    throw new Error(
      "useAttributesContext deve ser usado dentro de AttributesProvider",
    );
  return context;
}
