"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useAdmin } from "@/contexts/AdminContext";
import { useCharacterPersistence } from "@/hooks/use-character-persistence";
import { useCharacter } from "@/contexts/CharacterContext";
import Inventory from "@/components/pages/inventory/inventory";
import { InventorySkeleton } from "@/components/pages/inventory/inventory-skeleton";
import { buildFolderVisibility } from "@/lib/folder-visibility";
import { canReuseSelectedCharacter } from "@/lib/character-route";

export default function Loader({ id }: { id: string }) {
  const { loading: authLoading, user, isAdmin } = useAuth();
  const { activeContextId, isAdminRestored } = useAdmin();
  const { loadCharacter, loadFoldersList } =
    useCharacterPersistence(activeContextId);
  const { selectedCharacter, setSelectedCharacter } = useCharacter();
  const selectedCharacterId = selectedCharacter?.id;
  const selectedCharacterUserId = selectedCharacter?.userId;

  const [loading, setLoading] = useState(
    () =>
      !canReuseSelectedCharacter(
        selectedCharacterId,
        selectedCharacterUserId,
        id,
        activeContextId,
      ),
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !isAdminRestored) return;

    if (
      canReuseSelectedCharacter(
        selectedCharacterId,
        selectedCharacterUserId,
        id,
        activeContextId,
      )
    ) {
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const load = async () => {
      setLoading(true);
      if (!activeContextId || !id) {
        setError("Usuário não autenticado ou id inválido");
        setLoading(false);
        return;
      }

      try {
        const character = await loadCharacter(id);
        if (cancelled) return;

        const isViewingOtherUser =
          isAdmin && activeContextId && user?.uid
            ? activeContextId !== user.uid
            : false;

        if (!character) {
          setSelectedCharacter(null);
          setError("Ficha não encontrada");
          return;
        }

        if (isViewingOtherUser && character.adminHidden) {
          setSelectedCharacter(null);
          setError("Ficha indisponível");
          return;
        }

        if (isViewingOtherUser && character.folderId) {
          const folders = await loadFoldersList();
          const visibility = buildFolderVisibility(folders);
          if (visibility.isHidden(character.folderId)) {
            setSelectedCharacter(null);
            setError("Ficha indisponível");
            return;
          }
        }

        setSelectedCharacter(character);
        setError(null);
      } catch (err) {
        console.error("Falha ao carregar personagem para o inventário:", err);
        if (!cancelled) setError("Erro ao carregar ficha");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [
    id,
    activeContextId,
    authLoading,
    isAdminRestored,
    loadCharacter,
    loadFoldersList,
    setSelectedCharacter,
    isAdmin,
    user?.uid,
    selectedCharacterId,
    selectedCharacterUserId,
  ]);

  if (loading) return <InventorySkeleton />;
  if (error) return <div className="text-red-500">{error}</div>;

  return <Inventory />;
}
