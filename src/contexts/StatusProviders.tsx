"use client";

import { AttributesProvider } from "./AttributesContext";
import { CharacterSheetRuntimeProvider } from "./CharacterSheetRuntimeProvider";
import { CustomDescriptorsProvider } from "./CustomDescriptorsContext";
import { DefensesProvider } from "./DefensesContext";
import { PowersProvider } from "./PowersContext";
import { SkillsProvider } from "./SkillsContext";
import { StatusProvider } from "./StatusContext";

export function StatusProviders({ children }: { children: React.ReactNode }) {
  return (
    <CharacterSheetRuntimeProvider>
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
    </CharacterSheetRuntimeProvider>
  );
}
