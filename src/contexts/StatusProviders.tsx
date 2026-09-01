"use client";

import { AttributesProvider } from "./AttributesContext";
import { CharacterProviders } from "./CharacterProviders";
import { CharacterSheetProvider } from "./CharacterSheetContext";
import { CustomDescriptorsProvider } from "./CustomDescriptorsContext";
import { DefensesProvider } from "./DefensesContext";
import { PowersProvider } from "./PowersContext";
import { SkillsProvider } from "./SkillsContext";
import { StatusProvider } from "./StatusContext";

export function StatusProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <CharacterProviders>
      <CharacterSheetProvider>
        <CustomDescriptorsProvider>
          <StatusProvider>
            <DefensesProvider>
              <PowersProvider>
                <AttributesProvider>
                  <SkillsProvider>{children}</SkillsProvider>
                </AttributesProvider>
              </PowersProvider>
            </DefensesProvider>
          </StatusProvider>
        </CustomDescriptorsProvider>
      </CharacterSheetProvider>
    </CharacterProviders>
  );
}
