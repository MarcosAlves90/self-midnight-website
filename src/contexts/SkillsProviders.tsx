"use client";

import { AttributesProvider } from "./AttributesContext";
import { CharacterSheetProvider } from "./CharacterSheetContext";
import { SkillsProvider } from "./SkillsContext";
import { StatusProvider } from "./StatusContext";

export function SkillsProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <CharacterSheetProvider>
      <StatusProvider>
        <AttributesProvider>
          <SkillsProvider>{children}</SkillsProvider>
        </AttributesProvider>
      </StatusProvider>
    </CharacterSheetProvider>
  );
}
