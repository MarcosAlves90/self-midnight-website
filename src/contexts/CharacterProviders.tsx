"use client";

import { AdminProvider } from "./AdminContext";
import { CharacterProvider } from "./CharacterContext";

export function CharacterProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminProvider>
      <CharacterProvider>{children}</CharacterProvider>
    </AdminProvider>
  );
}
