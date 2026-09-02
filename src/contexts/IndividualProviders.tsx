"use client";

import { CharacterSheetRuntimeProvider } from "./CharacterSheetRuntimeProvider";
import { IdentityProvider } from "./IdentityContext";

export function IndividualProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <CharacterSheetRuntimeProvider>
      <IdentityProvider>{children}</IdentityProvider>
    </CharacterSheetRuntimeProvider>
  );
}
