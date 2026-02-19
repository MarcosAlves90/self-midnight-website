"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useAdmin } from "@/contexts/AdminContext";
import { useCharacterPersistence } from "@/hooks/use-character-persistence";
import { useCharacter } from "@/contexts/CharacterContext";
import Status from "@/components/pages/status/status";
import { StatusSkeleton } from "@/components/pages/status/status-skeleton";
import { buildFolderVisibility } from "@/lib/folder-visibility";

export default function Loader({ id }: { id: string }) {
  const { loading: authLoading, user, isAdmin } = useAuth();
  const { activeContextId } = useAdmin();

  const { loadCharacter, loadFoldersList } =
    useCharacterPersistence(activeContextId);
  const { setSelectedCharacter } = useCharacter();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;
    const load = async () => {
      if (!activeContextId || !id) {
        setError("Usuário não autenticado ou id inválido");
        setLoading(false);
        return;
      }

      try {
        const char = await loadCharacter(id);
        if (!cancelled) {
          const isViewingOtherUser =
            isAdmin && activeContextId && user?.uid
              ? activeContextId !== user.uid
              : false;

          if (char) {
            if (isViewingOtherUser && char.adminHidden) {
              setSelectedCharacter(null);
              setError("Ficha indisponível");
              return;
            }
            if (isViewingOtherUser && char.folderId) {
              const folders = await loadFoldersList();
              const visibility = buildFolderVisibility(folders);
              if (visibility.isHidden(char.folderId)) {
                setSelectedCharacter(null);
                setError("Ficha indisponível");
                return;
              }
            }
            setSelectedCharacter(char);
            setError(null);
          } else {
            setSelectedCharacter(null);
            setError("Ficha não encontrada");
          }
        }
      } catch (err) {
        console.error("Falha ao carregar personagem por id:", err);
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
    loadCharacter,
    loadFoldersList,
    setSelectedCharacter,
    isAdmin,
    user?.uid,
  ]);

  if (loading) return <StatusSkeleton />;
  if (error) return <div className="text-red-500">{error}</div>;

  return <Status />;
}
