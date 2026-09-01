"use client";

import { CharacterSheetProvider } from "./CharacterSheetContext";

export function CharacterSheetRuntimeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  return <CharacterSheetProvider>{children}</CharacterSheetProvider>;
}
