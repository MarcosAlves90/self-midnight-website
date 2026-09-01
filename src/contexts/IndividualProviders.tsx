"use client";

import { CharacterSheetProvider } from "./CharacterSheetContext";
import { IdentityProvider } from "./IdentityContext";

export function IndividualProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <CharacterSheetProvider>
      <IdentityProvider>{children}</IdentityProvider>
    </CharacterSheetProvider>
  );
}
