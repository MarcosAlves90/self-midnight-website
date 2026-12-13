"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useAdmin } from "@/contexts/AdminContext";
import { useCharacter } from "@/contexts/CharacterContext";
import { useCharacterPersistence } from "@/hooks/use-character-persistence";
import { canReuseSelectedCharacter } from "@/lib/character-route";
import { buildFolderVisibility } from "@/lib/folder-visibility";

function RouteError({ message }: { message: string }) {
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

export function CharacterRouteBoundary({
  id,
  fallback,
  children,
}: {
  id: string;
  fallback: ReactNode;
  children: ReactNode;
}) {
  const { loading, user, isAdmin } = useAuth();
  const { activeContextId, isAdminRestored } = useAdmin();
  if (loading || !isAdminRestored) return fallback;
  if (!user || !activeContextId || !id)
    return <RouteError message="Usuário não autenticado ou id inválido" />;
  if (!isAdmin && activeContextId !== user.uid)
    return <RouteError message="Ficha indisponível" />;
  return (
    <ScopedCharacterRoute
      key={JSON.stringify([user.uid, isAdmin, activeContextId, id])}
      id={id}
      owner={activeContextId}
      isOtherUser={activeContextId !== user.uid}
      fallback={fallback}
    >
      {children}
    </ScopedCharacterRoute>
  );
}

function ScopedCharacterRoute({
  id,
  owner,
  isOtherUser,
  fallback,
  children,
}: {
  id: string;
  owner: string;
  isOtherUser: boolean;
  fallback: ReactNode;
  children: ReactNode;
}) {
  const { selectedCharacter, setSelectedCharacter } = useCharacter();
  const { loadCharacter, loadFoldersList } = useCharacterPersistence(owner);
  const [admittedScope, setAdmittedScope] = useState<string | null>(null);
  const [failure, setFailure] = useState<{
    selectedScope: string | null;
    message: string;
  }>();

  const selectedMatches = canReuseSelectedCharacter(
    selectedCharacter?.id,
    selectedCharacter?.userId,
    id,
    owner,
  );
  const selectedScope =
    selectedMatches && selectedCharacter
      ? JSON.stringify([
          selectedCharacter.folderId ?? null,
          selectedCharacter.adminHidden === true,
        ])
      : null;
  const mayRender = Boolean(
    selectedScope &&
    (!isOtherUser ||
      (admittedScope === selectedScope && !selectedCharacter?.adminHidden)),
  );

  useEffect(() => {
    if (mayRender) return;
    let current = true;
    const report = (message: string) => {
      if (!current) return;
      setFailure({ selectedScope, message });
    };
    const load = async () => {
      try {
        const character = await loadCharacter(id);
        if (!current) return;
        if (!character) {
          report("Ficha não encontrada");
          return;
        }
        if (
          character.id !== id ||
          character.userId !== owner ||
          (isOtherUser && character.adminHidden)
        ) {
          report("Ficha indisponível");
          return;
        }
        if (isOtherUser && character.folderId) {
          const folders = await loadFoldersList();
          if (!current) return;
          if (buildFolderVisibility(folders).isHidden(character.folderId)) {
            report("Ficha indisponível");
            return;
          }
        }
        setFailure(undefined);
        setAdmittedScope(
          JSON.stringify([
            character.folderId ?? null,
            character.adminHidden === true,
          ]),
        );
        setSelectedCharacter(character);
      } catch {
        report("Erro ao carregar ficha");
      }
    };
    void load();
    return () => {
      current = false;
    };
  }, [
    id,
    owner,
    isOtherUser,
    mayRender,
    selectedScope,
    loadCharacter,
    loadFoldersList,
    setSelectedCharacter,
  ]);

  if (mayRender) return children;
  return failure && failure.selectedScope === selectedScope ? (
    <RouteError message={failure.message} />
  ) : (
    fallback
  );
}
