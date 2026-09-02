"use client";

import { AttributesProvider } from "./AttributesContext";
import { CharacterSheetRuntimeProvider } from "./CharacterSheetRuntimeProvider";
import { SkillsProvider } from "./SkillsContext";
import { StatusProvider } from "./StatusContext";

export function SkillsProviders({ children }: { children: React.ReactNode }) {
  return (
    <CharacterSheetRuntimeProvider>
      <StatusProvider>
        <AttributesProvider>
          <SkillsProvider>{children}</SkillsProvider>
        </AttributesProvider>
      </StatusProvider>
    </CharacterSheetRuntimeProvider>
  );
}
