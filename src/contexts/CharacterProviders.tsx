"use client";

import { AdminProvider } from "./AdminContext";
import { CharacterProvider } from "./CharacterContext";
import { useAuth } from "./AuthContext";

function ScopedCharacterProvider({ children }: { children: React.ReactNode }) {
  const { user, isAdmin } = useAuth();
  return (
    <CharacterProvider key={JSON.stringify([user?.uid ?? null, isAdmin])}>
      {children}
    </CharacterProvider>
  );
}

export function CharacterProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminProvider>
      <ScopedCharacterProvider>{children}</ScopedCharacterProvider>
    </AdminProvider>
  );
}
