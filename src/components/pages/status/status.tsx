"use client";

import StatusPageContent from "./status-page-content";
import { useCharacterSheet } from "@/contexts/CharacterSheetContext";
import { StatusSkeleton } from "./status-skeleton";

export default function Status() {
  const { isReady } = useCharacterSheet();

  if (!isReady) {
    return <StatusSkeleton />;
  }

  return <StatusPageContent />;
}
