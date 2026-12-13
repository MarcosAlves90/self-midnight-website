"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdmin } from "@/contexts/AdminContext";
import { useAuth } from "@/contexts/AuthContext";
import { useCharacter } from "@/contexts/CharacterContext";
import { useCharacterPersistence } from "@/hooks/use-character-persistence";
import type { CharacterDocument, Folder } from "@/lib/types/character";
import { buildFolderVisibility } from "@/lib/folder-visibility";

export const RECENT_DOSSIERS_LIMIT = 3;

export function useDashboardRecentCharacters() {
  const router = useRouter();
  const { user } = useAuth();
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

    let current = true;
    const ownScope = activeContextId === user?.uid;
    let characterError = false;
    let folderError = false;
    let pendingCharacters: CharacterDocument[] | undefined;
    let pendingFolders: Folder[] | undefined;

    const visible = (rows: CharacterDocument[]) => {
      if (ownScope) return rows;
      if (!pendingFolders || folderError) return [];
      const visibility = buildFolderVisibility(pendingFolders);
      return rows.filter(
        (char) => !char.adminHidden && !visibility.isHidden(char.folderId),
      );
    };

    const publish = () => {
      if (!current) return;
      if (characterError || folderError) {
        // Retain already admitted rows during a same-scope character
        // refresh failure, but never publish a failed stream's pending rows.
        setCharacters((previous) => visible(previous));
        setError(
          characterError
            ? "Erro ao sincronizar personagens"
            : "Erro ao sincronizar pastas",
        );
        setIsLoading(false);
        return;
      }
      if (!pendingCharacters || (!ownScope && !pendingFolders)) return;
      setCharacters(visible(pendingCharacters));
      setIsLoading(false);
      setError(null);
    };
    const unsubscribeCharacters = listenToRecentCharacters(
      RECENT_DOSSIERS_LIMIT,
      (characters) => {
        pendingCharacters = characters;
        characterError = false;
        publish();
      },
      () => {
        pendingCharacters = undefined;
        characterError = true;
        publish();
      },
    );
    const unsubscribeFolders = listenToFolders(
      (folders) => {
        if (!current) return;
        pendingFolders = folders;
        folderError = false;
        setFolders(folders);
        publish();
      },
      () => {
        pendingFolders = undefined;
        folderError = true;
        publish();
      },
    );

    return () => {
      current = false;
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
    user?.uid,
  ]);

  const handleSelectCharacter = useCallback(
    async (character: CharacterDocument) => {
      try {
        setSelectedCharacter(character);
        await selectCharacter(character.id);
        router.push(`/dashboard/individual/${character.id}`);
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
