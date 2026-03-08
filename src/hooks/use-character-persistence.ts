import { useCallback, useRef, useEffect } from "react";
import { FirebaseCharacterRepository } from "@/services/repository/character-repo";
import type {
  CharacterDocument,
  CharacterData,
  Folder,
} from "@/lib/types/character";
import { AutoSaveService } from "@/services/auto-save";
import { PersistenceManager } from "@/services/persistence-manager";
import { setItemAsync } from "@/lib/local-storage-async";
import { measureAndWarn } from "@/lib/perf-utils";
import { getCheapFingerprint } from "@/lib/utils";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";

export function useCharacterPersistence(
  userId: string | null,
  characterId?: string,
) {
  // Store last saved fingerprint to avoid repeated stringify costs
  const lastSavedDataRef = useRef<string | null>(null);
  const pendingObjRef = useRef<Partial<CharacterData> | null>(null);

  // Track all fields that have been scheduled for saving (accumulated across multiple rapid edits)
  // This ensures we clear all dirtyFields even when AutoSaveService coalesces multiple saves
  const pendingFieldsRef = useRef<Set<string>>(new Set());

  // PersistenceManager + AutoSaveService instances (per hook instance)
  const persistenceManagerRef = useRef<PersistenceManager | null>(null);
  const autoSaveServiceRef = useRef<AutoSaveService<
    Partial<CharacterData>
  > | null>(null);
  const repoRef = useRef<FirebaseCharacterRepository | null>(null);

  // Callback ref for notifying when save succeeds (used by IdentityContext to clear dirtyFields)
  const onSaveSuccessRef = useRef<((savedFields: string[]) => void) | null>(
    null,
  );
  // Callback ref for notifying errors or conflicts from autosave
  const onSaveErrorRef = useRef<
    | ((payload: {
        type: "conflict" | "error";
        server?: CharacterDocument;
        attempted?: Partial<CharacterData>;
        error?: unknown;
      }) => void)
    | null
  >(null);

  // Initialize repo when userId changes
  useEffect(() => {
    if (userId) {
      if (!repoRef.current || repoRef.current.userId !== userId) {
        repoRef.current = new FirebaseCharacterRepository(userId);
        persistenceManagerRef.current = new PersistenceManager(userId);
      }
    }
  }, [userId]);

  useEffect(() => {
    // instantiate autosave service when userId/characterId available
    if (userId && characterId && repoRef.current) {
      // Reset fingerprint when characterId changes to avoid false positives
      lastSavedDataRef.current = null;
      pendingObjRef.current = null;
      pendingFieldsRef.current = new Set();

      autoSaveServiceRef.current = new AutoSaveService(
        async (data) => {
          if (!persistenceManagerRef.current)
            throw new Error("PersistenceManager not initialized");

          // Capturamos os campos que estão sendo salvos NESTE lote para limpar apenas eles no sucesso.
          // Isso evita limpar campos que foram modificados enquanto o salvamento estava em voo.
          const currentBatchFields = new Set(pendingFieldsRef.current);

          // Delegate complex save logic to PersistenceManager
          const result = await persistenceManagerRef.current.save(
            characterId,
            data,
            currentBatchFields,
          );
          return { ...result, batchFields: Array.from(currentBatchFields) };
        },
        {
          debounceMs: 3000,
          onSuccess: (result?: unknown) => {
            let batchFields: string[] = [];
            let fingerprint: string | null = null;

            if (result && typeof result === "object") {
              const res = result as {
                fingerprint?: string;
                batchFields?: string[];
              };
              fingerprint = res.fingerprint ?? null;
              batchFields = res.batchFields ?? [];
            }

            if (fingerprint) {
              lastSavedDataRef.current = fingerprint;
              pendingObjRef.current = null;
            }

            // Removemos do pendingFieldsRef APENAS os campos que acabamos de salvar com sucesso.
            // Se o usuário digitou algo novo no mesmo campo enquanto salvava, o campo continuará no set.
            batchFields.forEach((f) => pendingFieldsRef.current.delete(f));

            console.debug("[auto-save] success (service)", {
              userId,
              characterId,
              savedFields: batchFields,
              fingerprint,
            });

            // Always notify the UI that an autosave attempt finished so UI syncing state can be cleared.
            if (onSaveSuccessRef.current) {
              try {
                onSaveSuccessRef.current(batchFields);
              } catch (err) {
                console.error(
                  "[auto-save] Error in onSaveSuccess callback:",
                  err,
                );
              }
            }
          },
          onError: (err: unknown) => {
            // On error, reset fingerprint to allow retry
            // BUT keep pendingFieldsRef so fields can be retried
            lastSavedDataRef.current = null;

            const maybeConflict = (
              err as Error & { conflict?: CharacterDocument }
            ).conflict;
            if (maybeConflict) {
              console.warn("[auto-save] conflict (service)", maybeConflict);
              // Notify context about conflict with server payload and our attempted pending object
              try {
                onSaveErrorRef.current?.({
                  type: "conflict",
                  server: maybeConflict,
                  attempted: pendingObjRef.current ?? undefined,
                });
              } catch (e) {
                console.error(
                  "[auto-save] error notifying conflict handler:",
                  e,
                );
              }
            } else {
              console.error("[auto-save] error (service)", err, {
                pendingFields: Array.from(pendingFieldsRef.current),
              });
              try {
                onSaveErrorRef.current?.({ type: "error", error: err });
              } catch (e) {
                console.error("[auto-save] error notifying error handler:", e);
              }
            }

            // Ensure UI syncing state is cleared even on error (we didn't save, but sync attempt finished)
            try {
              onSaveSuccessRef.current?.([]);
            } catch {
              /* ignore */
            }
          },
        },
      );
    } else {
      autoSaveServiceRef.current = null;
      // Reset fingerprint when no character is selected
      lastSavedDataRef.current = null;
      pendingObjRef.current = null;
      pendingFieldsRef.current = new Set();
    }

    return () => {
      // Flush any pending changes when the character context changes
      if (autoSaveServiceRef.current) {
        autoSaveServiceRef.current.flush().catch((err) => {
          console.debug("[auto-save] suppress flush error on unmount", err);
        });
      }
    };
  }, [userId, characterId]);

  /**
   * Schedule autosave with 3-second debounce
   * Uses improved fingerprint for change detection
   */
  const scheduleAutoSave = useCallback(
    (data: Partial<CharacterData>) => {
      if (!userId || !characterId) {
        console.debug(
          "[scheduleAutoSave] Skipping - no userId or characterId",
          { userId, characterId },
        );
        return;
      }

      console.debug("[scheduleAutoSave] Agendando salvamento", {
        fields: Object.keys(data),
        hasSkills: !!data.skills,
      });

      const fingerprint = getCheapFingerprint(data);

      // Skip if identical to last saved (only if save was successful)
      if (lastSavedDataRef.current === fingerprint) {
        console.debug("[scheduleAutoSave] Skipping - identical fingerprint", {
          fingerprint,
        });
        // Importante: Notificar sucesso para limpar o estado isSyncing da UI,
        // mesmo que tenhamos pulado o save real.
        if (onSaveSuccessRef.current) {
          onSaveSuccessRef.current([]);
        }
        return;
      }

      // Store pending data (fingerprint will be updated in onSuccess after save completes)
      if (!pendingObjRef.current) {
        pendingObjRef.current = { ...data };
      } else {
        pendingObjRef.current = { ...pendingObjRef.current, ...data };
        // Deep merge for identity and status if needed
        if (data.identity && pendingObjRef.current.identity) {
          pendingObjRef.current.identity = {
            ...pendingObjRef.current.identity,
            ...data.identity,
          };
        }
        if (data.status && pendingObjRef.current.status) {
          pendingObjRef.current.status = {
            ...pendingObjRef.current.status,
            ...data.status,
          };
        }
      }

      // Accumulate fields that are being scheduled for saving
      if (data.identity && typeof data.identity === "object") {
        const identityFields = data.identity as unknown as Record<
          string,
          unknown
        >;
        Object.keys(identityFields).forEach((key) => {
          pendingFieldsRef.current.add(`identity.${key}`);
        });
      }

      if (data.status && typeof data.status === "object") {
        const statusFields = data.status as unknown as Record<string, unknown>;
        Object.keys(statusFields).forEach((key) => {
          pendingFieldsRef.current.add(`status.${key}`);
        });
      }

      if (data.attributes) pendingFieldsRef.current.add("attributes");
      if (data.skills) pendingFieldsRef.current.add("skills");
      if (data.powers) pendingFieldsRef.current.add("powers");
      if (data.customDescriptors)
        pendingFieldsRef.current.add("customDescriptors");
      if (data.defenses) pendingFieldsRef.current.add("defenses");

      // Delegate to AutoSaveService
      if (autoSaveServiceRef.current) {
        autoSaveServiceRef.current.schedule(data);
        console.debug("[scheduleAutoSave] Scheduled", {
          fingerprint,
          hasPending: !!pendingObjRef.current,
          pendingFields: Array.from(pendingFieldsRef.current),
          pendingObj: pendingObjRef.current,
        });
      } else {
        console.warn("[scheduleAutoSave] AutoSaveService not initialized", {
          userId,
          characterId,
        });
      }
    },
    [userId, characterId],
  );

  /**
   * Salva imediatamente um novo personagem
   */
  const createCharacter = useCallback(
    async (data: CharacterData, newCharacterId?: string): Promise<string> => {
      if (!userId) throw new Error("Usuário não autenticado");
      if (!repoRef.current) {
        repoRef.current = new FirebaseCharacterRepository(userId);
      }
      return repoRef.current.saveCharacter(data, newCharacterId);
    },
    [userId],
  );

  /**
   * Carrega um personagem específico
   *
   * Estratégia de carregamento:
   * 1. Tenta carregar do localStorage para resposta instantânea
   * 2. Se encontrar dados stale (>5s), busca dados frescos do Firebase
   * 3. Se dados são recentes (<5s), retorna imediatamente e atualiza em background
   * 4. Sempre garante que dados frescos sejam buscados e o estado seja atualizado
   */
  const loadCharacter = useCallback(
    async (
      charId: string,
      options?: { forceFresh?: boolean },
    ): Promise<CharacterDocument | null> => {
      if (!userId) return null;
      console.debug("[loadCharacter] fetching", {
        userId,
        charId,
        forceFresh: options?.forceFresh,
      });

      if (!repoRef.current) {
        repoRef.current = new FirebaseCharacterRepository(userId);
      }

      const perfKey = `loadCharacter:${charId}`;
      try {
        performance.mark(`${perfKey}-start`);
      } catch {
        // ignore
      }

      const localStorageKey = `midnight-current-character-doc:${charId}`;
      const STALE_THRESHOLD_MS = 5000; // Considera stale se > 5 segundos

      // Se forceFresh, pula localStorage e busca direto do Firebase
      if (options?.forceFresh) {
        try {
          const fresh = await repoRef.current.getCharacter(charId);
          if (fresh) {
            try {
              setItemAsync(localStorageKey, fresh);
            } catch {}
          }

          try {
            measureAndWarn(perfKey, 100);
          } catch {
            // ignore
          }

          return fresh;
        } catch (err) {
          console.error("[loadCharacter] Failed to load fresh data:", err);
          // Fall through to cached/localStorage approach
        }
      }

      // Fast-path: attempt to restore from localStorage
      try {
        const storedRaw = (() => {
          try {
            const s = localStorage.getItem(localStorageKey);
            return s ? (JSON.parse(s) as Record<string, unknown>) : null;
          } catch {
            return null;
          }
        })();

        if (storedRaw) {
          // Re-map raw stored data to ensure Date objects and consistent structure
          const stored = mapFirestoreToCharacter(
            storedRaw.id as string,
            storedRaw,
          );

          // Check if stored data is stale by checking updatedAt timestamp
          // Consider stale if updatedAt is more than STALE_THRESHOLD_MS ago
          const storedUpdatedAt = stored.updatedAt.getTime();
          const isStale = Date.now() - storedUpdatedAt > STALE_THRESHOLD_MS;

          if (isStale) {
            // Data is stale, fetch fresh data but don't block UI
            // Start fresh fetch immediately but return stored data
            console.debug(
              "[loadCharacter] Stale data detected, fetching fresh in background",
              { charId },
            );

            // Fetch fresh data (non-blocking but we'll wait a bit for it)
            const freshPromise = repoRef.current
              .getCharacter(charId)
              .catch(() => null);

            // Wait up to 500ms for fresh data, then return stored if not ready
            const fresh = await Promise.race([
              freshPromise,
              new Promise<CharacterDocument | null>((resolve) =>
                setTimeout(() => resolve(null), 500),
              ),
            ]);

            if (fresh) {
              // Fresh data arrived quickly, use it
              try {
                setItemAsync(localStorageKey, fresh);
              } catch {}
              console.debug("[loadCharacter] Fresh data loaded", { charId });

              try {
                measureAndWarn(perfKey, 100);
              } catch {
                // ignore
              }

              return fresh;
            } else {
              // Fresh data didn't arrive in time, return stored but continue fetching
              freshPromise
                .then((fresh) => {
                  if (fresh) {
                    try {
                      setItemAsync(localStorageKey, fresh);
                    } catch {}
                    console.debug(
                      "[loadCharacter] Fresh data arrived after initial load",
                      { charId },
                    );
                    // Note: We can't update React state here, but cache is updated for next load
                  }
                })
                .catch(() => {});
            }
          } else {
            // Data is fresh, return immediately and update in background
            (async () => {
              try {
                const fresh = await repoRef.current?.getCharacter(charId);
                if (fresh) {
                  try {
                    setItemAsync(localStorageKey, fresh);
                  } catch {}
                }
              } catch {
                // ignore background error
              }
            })();
          }

          try {
            console.debug("[loadCharacter] restored from localStorage", {
              isStale,
            });
          } catch {}
          return stored;
        }
      } catch {
        // ignore localStorage errors and fall through to network/cache
      }

      // No localStorage data, fetch from cache/network
      let res: CharacterDocument | null = null;
      try {
        if (!repoRef.current)
          repoRef.current = new FirebaseCharacterRepository(userId);
        res = await repoRef.current.getCharacter(charId);
      } catch {
        // ignore
      }

      // Persist a fresh copy to localStorage for faster future restores
      try {
        if (res) {
          try {
            setItemAsync(localStorageKey, res);
          } catch {}
        }
      } catch {
        // ignore
      }

      try {
        measureAndWarn(perfKey, 100);
      } catch {
        // ignore
      }

      return res;
    },
    [userId],
  );

  /**
   * Lista todos os personagens do usuário
   */
  const loadCharactersList = useCallback(async (): Promise<
    CharacterDocument[]
  > => {
    if (!userId) throw new Error("Usuário não autenticado");
    if (!repoRef.current)
      repoRef.current = new FirebaseCharacterRepository(userId);
    return repoRef.current.listCharacters();
  }, [userId]);

  /**
   * Atualiza um personagem imediatamente
   */
  const saveImmediately = useCallback(
    async (
      updates: Partial<CharacterData>,
      options?: { baseVersion?: number },
    ) => {
      if (!userId || !characterId) throw new Error("Dados incompletos");

      console.debug("[saveImmediately] start", { userId, characterId });
      if (!repoRef.current)
        repoRef.current = new FirebaseCharacterRepository(userId);

      const res = await repoRef.current.updateCharacter(characterId, updates, {
        baseVersion: options?.baseVersion,
      });

      if (res && res.success === false) {
        // Conflict returned - surface to caller
        console.warn("[saveImmediately] conflict detected", res.conflict);
        return res;
      }

      // Clear pending state since we just saved
      const fingerprint = getCheapFingerprint(updates);
      lastSavedDataRef.current = fingerprint;
      pendingObjRef.current = null;

      console.debug("[saveImmediately] done", { userId, characterId });
      return res;
    },
    [userId, characterId],
  );

  /**
   * Remove um personagem
   */
  const removeCharacter = useCallback(
    async (charId: string) => {
      if (!userId) throw new Error("Usuário não autenticado");
      if (!repoRef.current)
        repoRef.current = new FirebaseCharacterRepository(userId);
      return repoRef.current.deleteCharacter(charId);
    },
    [userId],
  );

  /**
   * Marca um personagem como o último selecionado
   */
  const selectCharacter = useCallback(
    async (charId: string) => {
      if (!userId) throw new Error("Usuário não autenticado");
      if (!repoRef.current)
        repoRef.current = new FirebaseCharacterRepository(userId);
      return repoRef.current.setLastSelectedCharacter(charId);
    },
    [userId],
  );

  /**
   * Recupera o ID do último personagem selecionado
   */
  const getLastSelectedId = useCallback(async () => {
    if (!userId) throw new Error("Usuário não autenticado");
    if (!repoRef.current)
      repoRef.current = new FirebaseCharacterRepository(userId);
    return repoRef.current.getLastSelectedCharacterId();
  }, [userId]);

  /**
   * Recupera o último personagem selecionado com todos os dados
   */
  const loadLastSelected = useCallback(async () => {
    if (!userId) return null;
    if (!repoRef.current)
      repoRef.current = new FirebaseCharacterRepository(userId);
    const id = await repoRef.current.getLastSelectedCharacterId();
    if (!id) return null;
    return repoRef.current.getCharacter(id);
  }, [userId]);

  /**
   * Escuta mudanças em tempo real na lista de personagens
   */
  const listenToCharacters = useCallback(
    (
      callback: (characters: CharacterDocument[]) => void,
      onError?: (error: Error) => void,
    ) => {
      if (!userId) throw new Error("Usuário não autenticado");
      if (!repoRef.current)
        repoRef.current = new FirebaseCharacterRepository(userId);
      return repoRef.current.onCharactersChange(callback, onError);
    },
    [userId],
  );

  /**
   * Cria uma nova pasta
   */
  const createFolder = useCallback(
    async (name: string, parentId: string | null = null) => {
      if (!userId) throw new Error("Usuário não autenticado");
      if (!repoRef.current)
        repoRef.current = new FirebaseCharacterRepository(userId);
      return repoRef.current.createFolder(name, parentId);
    },
    [userId],
  );

  /**
   * Deleta uma pasta
   */
  const deleteFolder = useCallback(
    async (folderId: string) => {
      if (!userId) throw new Error("Usuário não autenticado");
      if (!repoRef.current)
        repoRef.current = new FirebaseCharacterRepository(userId);
      return repoRef.current.deleteFolder(folderId);
    },
    [userId],
  );

  /**
   * Atualiza o nome de uma pasta
   */
  const updateFolder = useCallback(
    async (folderId: string, name: string) => {
      if (!userId) throw new Error("Usuário não autenticado");
      if (!repoRef.current)
        repoRef.current = new FirebaseCharacterRepository(userId);
      return repoRef.current.updateFolder(folderId, name);
    },
    [userId],
  );

  /**
   * Move um personagem para uma pasta
   */
  const moveCharacterToFolder = useCallback(
    async (characterId: string, folderId: string | null) => {
      if (!userId) throw new Error("Usuário não autenticado");
      if (!repoRef.current)
        repoRef.current = new FirebaseCharacterRepository(userId);
      return repoRef.current.moveCharacterToFolder(characterId, folderId);
    },
    [userId],
  );

  /**
   * Oculta/mostra um personagem para outros admins
   */
  const setAdminHidden = useCallback(
    async (characterId: string, hidden: boolean) => {
      if (!userId) throw new Error("Usuário não autenticado");
      if (!repoRef.current)
        repoRef.current = new FirebaseCharacterRepository(userId);
      return repoRef.current.patchCharacter(characterId, {
        adminHidden: hidden,
      });
    },
    [userId],
  );

  /**
   * Escuta mudanças em tempo real nas pastas
   */
  const listenToFolders = useCallback(
    (
      callback: (folders: Folder[]) => void,
      onError?: (error: Error) => void,
    ) => {
      if (!userId) return () => {};
      if (!repoRef.current)
        repoRef.current = new FirebaseCharacterRepository(userId);
      return repoRef.current.onFoldersChange(callback, onError);
    },
    [userId],
  );

  /**
   * Lista todas as pastas do usuário
   */
  const loadFoldersList = useCallback(async (): Promise<Folder[]> => {
    if (!userId) throw new Error("Usuário não autenticado");
    if (!repoRef.current)
      repoRef.current = new FirebaseCharacterRepository(userId);
    return repoRef.current.listFolders();
  }, [userId]);

  /**
   * Oculta/mostra uma pasta para outros admins
   */
  const setFolderAdminHidden = useCallback(
    async (folderId: string, hidden: boolean) => {
      if (!userId) throw new Error("Usuário não autenticado");
      if (!repoRef.current)
        repoRef.current = new FirebaseCharacterRepository(userId);
      return repoRef.current.setFolderAdminHidden(folderId, hidden);
    },
    [userId],
  );

  // Try to flush pending saves when page is hidden/unloaded to reduce chance of lost edits
  useEffect(() => {
    const flushIfAny = () => {
      try {
        if (autoSaveServiceRef.current) {
          // Best-effort flush (non-blocking in unload/paghide handlers)
          void autoSaveServiceRef.current.flush();
        }
      } catch {
        // ignore
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushIfAny();
    };

    window.addEventListener("pagehide", flushIfAny);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", flushIfAny);

    return () => {
      window.removeEventListener("pagehide", flushIfAny);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", flushIfAny);
    };
  }, []);

  /**
   * Sets a callback to be called when auto-save succeeds
   * Used by IdentityContext to clear dirtyFields when fields are saved
   */
  const setOnSaveSuccess = useCallback(
    (callback: ((savedFields: string[]) => void) | null) => {
      onSaveSuccessRef.current = callback;
    },
    [],
  );

  const setOnSaveError = useCallback(
    (
      callback:
        | ((payload: {
            type: "conflict" | "error";
            server?: CharacterDocument;
            attempted?: Partial<CharacterData>;
            error?: unknown;
          }) => void)
        | null,
    ) => {
      onSaveErrorRef.current = callback;
    },
    [],
  );

  return {
    createCharacter,
    loadCharacter,
    loadCharactersList,
    listenToCharacters,
    scheduleAutoSave,
    saveImmediately,
    removeCharacter,
    selectCharacter,
    getLastSelectedId,
    loadLastSelected,
    setOnSaveSuccess,
    setOnSaveError,
    createFolder,
    updateFolder,
    deleteFolder,
    moveCharacterToFolder,
    listenToFolders,
    setAdminHidden,
    loadFoldersList,
    setFolderAdminHidden,
  };
}
