"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdmin } from "@/contexts/AdminContext";
import { useCharacter } from "@/contexts/CharacterContext";
import { useCharacterPersistence } from "@/hooks/use-character-persistence";
import type { CharacterDocument, Folder } from "@/lib/types/character";
import { buildFolderVisibility } from "@/lib/folder-visibility";

export const RECENT_DOSSIERS_LIMIT = 3;

export function useDashboardRecentCharacters() {
  const router = useRouter();
  const { setSelectedCharacter, setOpenNewDialog } = useCharacter();
  const { isAdminMode, targetUserId, isAdminRestored, activeContextId } =
    useAdmin();
  const {
    listenToRecentCharacters,
    listenToFolders,
    selectCharacter,
    removeCharacter,
  } = useCharacterPersistence(activeContextId);

  const [characters, setCharacters] = useState<CharacterDocument[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdminRestored) return;

    setCharacters([]);
    setFolders([]);
    setError(null);
    setIsLoading(Boolean(activeContextId));

    if (!activeContextId || (isAdminMode && !targetUserId)) {
      setIsLoading(false);
      return;
    }

    const unsubscribeCharacters = listenToRecentCharacters(
      RECENT_DOSSIERS_LIMIT,
      (recentCharacters) => {
        setCharacters(recentCharacters);
        setIsLoading(false);
      },
      () => {
        setError("Erro ao sincronizar personagens");
        setIsLoading(false);
      },
    );
    const unsubscribeFolders = listenToFolders(setFolders, () =>
      setError("Erro ao sincronizar pastas"),
    );

    return () => {
      unsubscribeCharacters();
      unsubscribeFolders();
    };
  }, [
    activeContextId,
    isAdminMode,
    isAdminRestored,
    listenToFolders,
    listenToRecentCharacters,
    targetUserId,
  ]);

  const handleSelectCharacter = useCallback(
    async (character: CharacterDocument) => {
      try {
        setSelectedCharacter(character);
        await selectCharacter(character.id);
        router.push(`/dashboard/personagem/individual/${character.id}`);
      } catch {
        setError("Erro ao abrir personagem");
      }
    },
    [router, selectCharacter, setSelectedCharacter],
  );

  const handleDeleteCharacter = useCallback(
    async (id: string) => {
      setDeletingId(id);
      try {
        await removeCharacter(id);
      } catch {
        setError("Erro ao deletar personagem");
      } finally {
        setDeletingId(null);
      }
    },
    [removeCharacter],
  );

  const openNewCharacterDialog = useCallback(
    () => setOpenNewDialog(true),
    [setOpenNewDialog],
  );

  return useMemo(
    () => ({
      characters,
      folderVisibility: buildFolderVisibility(folders),
      isLoading,
      error,
      deletingId,
      handleSelectCharacter,
      handleDeleteCharacter,
      openNewCharacterDialog,
    }),
    [
      characters,
      folders,
      isLoading,
      error,
      deletingId,
      handleSelectCharacter,
      handleDeleteCharacter,
      openNewCharacterDialog,
    ],
  );
}
