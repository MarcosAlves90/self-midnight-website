"use client";

import { CharacterSheetProvider } from "./CharacterSheetContext";
import { useAuth } from "./AuthContext";
import { useAdmin } from "./AdminContext";

export function CharacterSheetRuntimeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const { activeContextId } = useAdmin();
  const scope = JSON.stringify([user?.uid ?? null, activeContextId]);
  return (
    <CharacterSheetProvider key={scope}>{children}</CharacterSheetProvider>
  );
}
