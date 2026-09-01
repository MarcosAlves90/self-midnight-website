"use client";

import { AttributesProvider } from "./AttributesContext";
import { CharacterProviders } from "./CharacterProviders";
import { CharacterSheetProvider } from "./CharacterSheetContext";
import { SkillsProvider } from "./SkillsContext";
import { StatusProvider } from "./StatusContext";

export function SkillsProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <CharacterProviders>
      <CharacterSheetProvider>
        <StatusProvider>
          <AttributesProvider>
            <SkillsProvider>{children}</SkillsProvider>
          </AttributesProvider>
        </StatusProvider>
      </CharacterSheetProvider>
    </CharacterProviders>
  );
}
