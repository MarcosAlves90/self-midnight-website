"use client";

import { CharacterSheetProvider } from "./CharacterSheetContext";
import { IdentityProvider } from "./IdentityContext";
import { CharacterProviders } from "./CharacterProviders";

export function IndividualProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <CharacterProviders>
      <CharacterSheetProvider>
        <IdentityProvider>{children}</IdentityProvider>
      </CharacterSheetProvider>
    </CharacterProviders>
  );
}
