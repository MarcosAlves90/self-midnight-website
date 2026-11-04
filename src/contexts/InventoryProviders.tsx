"use client";

import { CharacterSheetRuntimeProvider } from "./CharacterSheetRuntimeProvider";

export function InventoryProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <CharacterSheetRuntimeProvider>{children}</CharacterSheetRuntimeProvider>
  );
}
