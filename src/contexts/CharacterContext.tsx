"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useMemo,
  useCallback,
} from "react";
import type { CharacterDocument } from "@/lib/types/character";
import { useAuth } from "@/contexts/AuthContext";
import { useAdmin } from "@/contexts/AdminContext";
import { useCharacterPersistence } from "@/hooks/use-character-persistence";
import { LazyCharacterRepository } from "@/services/repository/lazy-character-repo";
import { CharacterStorageService } from "@/services/character-storage";
import { CharacterResolver } from "@/services/character-resolver";

interface CharacterContextType {
  selectedCharacter: CharacterDocument | null;
  setSelectedCharacter: (character: CharacterDocument | null) => void;
  openNewDialog: boolean;
  setOpenNewDialog: (open: boolean) => void;
  isLoading: boolean;
  activeContextId: string | null;
}

const CharacterContext = createContext<CharacterContextType | undefined>(
  undefined,
);

export function CharacterProvider({ children }: { children: React.ReactNode }) {
  const [selectedCharacter, internalSetSelectedCharacter] =
    useState<CharacterDocument | null>(null);
  const [openNewDialog, setOpenNewDialog] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const { user } = useAuth();
  const { isAdminMode, isAdminRestored, activeContextId } = useAdmin();
  const lastResolvedIdRef = React.useRef<string | null>(null);

  // Hook de persistência configurado para o usuário ativo no contexto
  const { loadCharacter, loadLastSelected } =
    useCharacterPersistence(activeContextId);

  // Instância do repositório garantida para o usuário ativo (Observer Pattern)
  const repo = useMemo(
    () =>
      activeContextId ? new LazyCharacterRepository(activeContextId) : null,
    [activeContextId],
  );

  // 1. Limpeza reativa em troca de contexto (Admin <-> User)
  // Se o activeContextId mudar, resetamos a seleção local IMEDIATAMENTE
  useEffect(() => {
    if (activeContextId !== lastResolvedIdRef.current) {
      internalSetSelectedCharacter(null);
      lastResolvedIdRef.current = activeContextId;
    }
  }, [activeContextId]);

  // Escuta mudanças em tempo real (Subscription Strategy)
  useEffect(() => {
    if (!repo || !selectedCharacter?.id) return;

    return repo.onCharacterChange(selectedCharacter.id, (updatedChar) => {
      if (!updatedChar) return;

      // Só atualiza se houver mudança real de versão ou timestamp para evitar loops
      if (
        updatedChar.version !== selectedCharacter.version ||
        updatedChar.updatedAt.getTime() !==
          selectedCharacter.updatedAt.getTime()
      ) {
        internalSetSelectedCharacter(updatedChar);
      }
    });
  }, [
    repo,
    selectedCharacter?.id,
    selectedCharacter?.version,
    selectedCharacter?.updatedAt,
  ]);

  // Wrapper tipado e centralizado para seleção (Encapsulamento de Persistência)
  const setSelectedCharacter = useCallback(
    (character: CharacterDocument | null) => {
      internalSetSelectedCharacter(character);
      if (character) {
        CharacterStorageService.saveSelection(
          character,
          character.userId === user?.uid,
        );
      } else {
        CharacterStorageService.clearSelection();
      }
    },
    [user?.uid],
  );

  // 2. Orquestrador de Restauração Simplificado
  useEffect(() => {
    if (!isAdminRestored || !activeContextId) {
      if (!activeContextId && isAdminRestored) {
        internalSetSelectedCharacter(null);
        setIsLoading(false);
      }
      return;
    }

    let isSubscribed = true;

    const resolveInitialCharacter = async () => {
      setIsLoading(true);
      try {
        const char = await CharacterResolver.resolveInitial({
          activeContextId,
          isAdminMode,
          userId: user?.uid,
          loadCharacter,
          loadLastSelected,
        });

        if (isSubscribed) {
          internalSetSelectedCharacter(char);
        }
      } catch (err) {
        console.error("[CharacterContext] Erro na restauração:", err);
      } finally {
        if (isSubscribed) setIsLoading(false);
      }
    };

    resolveInitialCharacter();
    return () => {
      isSubscribed = false;
    };
  }, [
    activeContextId,
    isAdminRestored,
    isAdminMode,
    loadCharacter,
    loadLastSelected,
    user?.uid,
  ]);

  const visibleCharacter = selectedCharacter?.userId === activeContextId ? selectedCharacter : null;
  const value = useMemo(
    () => ({
      selectedCharacter: visibleCharacter,
      setSelectedCharacter,
      openNewDialog,
      setOpenNewDialog,
      isLoading,
      activeContextId,
    }),
    [
      visibleCharacter,
      setSelectedCharacter,
      openNewDialog,
      setOpenNewDialog,
      isLoading,
      activeContextId,
    ],
  );

  return (
    <CharacterContext.Provider value={value}>
      {children}
    </CharacterContext.Provider>
  );
}

export function useCharacter() {
  const context = useContext(CharacterContext);
  if (!context)
    throw new Error("useCharacter deve ser usado dentro de CharacterProvider");
  return context;
}
