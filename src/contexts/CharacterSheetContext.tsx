"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { useAuth } from "./AuthContext";
import { useCharacter } from "./CharacterContext";
import { useCharacterPersistence } from "@/hooks/use-character-persistence";
import type { CharacterDocument, CharacterData } from "@/lib/types/character";
import type { IdentityData } from "./IdentityContext";
import type { Attribute } from "@/components/pages/status/attributes-grid/types";
import type { Skill } from "@/components/pages/status/skills/types";
import type { Power } from "@/components/pages/status/powers/types";
import { SheetManager } from "@/services/sheet-manager";
import { getCheapFingerprint } from "@/lib/utils";

const buildCharacterFingerprint = (data: CharacterDocument): string =>
  [
    getCheapFingerprint(data.identity),
    getCheapFingerprint(data.attributes),
    getCheapFingerprint(data.skills),
    getCheapFingerprint(data.powers),
    getCheapFingerprint(data.status),
    getCheapFingerprint(data.defenses),
    getCheapFingerprint(data.customDescriptors),
  ].join("|");

const hasValueChanged = (prev: unknown, next: unknown): boolean => {
  if (Object.is(prev, next)) return false;
  if (prev === undefined || next === undefined) return prev !== next;
  if (prev === null || next === null) return prev !== next;
  const prevIsObj = typeof prev === "object";
  const nextIsObj = typeof next === "object";
  if (prevIsObj || nextIsObj) {
    return getCheapFingerprint(prev) !== getCheapFingerprint(next);
  }
  return prev !== next;
};

const pickSectionChanges = <T extends Record<string, unknown>>(
  prevSection: T,
  nextUpdates: Partial<T>,
): { realChanges: Partial<T>; hasChanges: boolean } => {
  const realChanges: Partial<T> = {};
  let hasChanges = false;

  Object.keys(nextUpdates).forEach((k) => {
    const key = k as keyof T;
    if (hasValueChanged(prevSection[key], nextUpdates[key])) {
      realChanges[key] = nextUpdates[key];
      hasChanges = true;
    }
  });

  return { realChanges, hasChanges };
};

const mergeSection = <T,>(
  prevSection: T,
  serverSection: T,
  dirtyFields: Set<string>,
  fieldKey: string,
): T => (dirtyFields.has(fieldKey) ? prevSection : serverSection);

const mergeObjectByDirtyKeys = <T extends Record<string, unknown>>(
  prevSection: T,
  serverSection: T,
  dirtyFields: Set<string>,
  prefix: string,
): T => {
  const next = { ...serverSection } as T;
  Object.keys(prevSection).forEach((k) => {
    if (dirtyFields.has(`${prefix}.${k}`)) {
      next[k as keyof T] = prevSection[k];
    }
  });
  return next;
};

const applySectionUpdate = <T extends Record<string, unknown>>(
  prevSection: T,
  nextUpdates: Partial<T>,
  prefix: string,
  scheduleAutoSave: (updates: Partial<CharacterData>) => void,
  setDirtyFields: React.Dispatch<React.SetStateAction<Set<string>>>,
  setIsSyncing: React.Dispatch<React.SetStateAction<boolean>>,
  stateRef: React.MutableRefObject<CharacterSheetState | null>,
  buildNextState: (nextSection: T) => CharacterSheetState,
): CharacterSheetState => {
  const { realChanges, hasChanges } = pickSectionChanges(prevSection, nextUpdates);
  if (!hasChanges) return buildNextState(prevSection);

  setIsSyncing(true);
  setDirtyFields((d) =>
    SheetManager.getNewDirtyFields(
      d,
      realChanges as Record<string, unknown>,
      prefix,
    ),
  );

  const nextSection = { ...prevSection, ...realChanges } as T;
  const nextState = buildNextState(nextSection);
  stateRef.current = nextState;
  scheduleAutoSave({ [prefix]: nextSection } as Partial<CharacterData>);
  return nextState;
};

const applyListSectionUpdate = <T,>(
  prevSection: T,
  nextSection: T,
  key: keyof CharacterSheetState,
  scheduleAutoSave: (updates: Partial<CharacterData>) => void,
  setDirtyFields: React.Dispatch<React.SetStateAction<Set<string>>>,
  setIsSyncing: React.Dispatch<React.SetStateAction<boolean>>,
  stateRef: React.MutableRefObject<CharacterSheetState | null>,
  buildNextState: (nextSection: T) => CharacterSheetState,
): CharacterSheetState => {
  if (!hasValueChanged(prevSection, nextSection)) {
    return buildNextState(prevSection);
  }

  setIsSyncing(true);
  setDirtyFields((d) => {
    const next = new Set(d);
    next.add(String(key));
    return next;
  });

  const nextState = buildNextState(nextSection);
  stateRef.current = nextState;
  scheduleAutoSave({ [key]: nextSection } as Partial<CharacterData>);
  return nextState;
};

interface CharacterSheetState {
  identity: IdentityData;
  attributes: Attribute[];
  skills: Skill[];
  powers: Power[];
  status: CharacterDocument["status"];
  defenses?: CharacterDocument["defenses"];
  customDescriptors: string[];
}

interface CharacterSheetContextType {
  state: CharacterSheetState | null;
  isSyncing: boolean;
  isReady: boolean;
  dirtyFields: Set<string>;

  // Conflict resolution
  conflict: null | {
    server: CharacterDocument;
    attempted: Partial<CharacterData>;
  };
  resolveKeepLocal: () => Promise<void>;
  resolveUseServer: () => void;

  // Actions
  updateIdentity: (updates: Partial<IdentityData>) => void;
  updateAttributes: (
    updater: Attribute[] | ((prev: Attribute[]) => Attribute[]),
  ) => void;
  updateSkills: (updater: Skill[] | ((prev: Skill[]) => Skill[])) => void;
  updatePowers: (updater: Power[] | ((prev: Power[]) => Power[])) => void;
  updateStatus: (status: Partial<CharacterSheetState["status"]>) => void;
  updateDefenses: (
    updater:
      | CharacterDocument["defenses"]
      | ((
          prev: CharacterDocument["defenses"] | undefined,
        ) => CharacterDocument["defenses"] | undefined),
  ) => void;
  markFieldDirty: (field: string) => void;
  updateCustomDescriptors: (
    updater: string[] | ((prev: string[]) => string[]),
  ) => void;

  // Persistence
  saveNow: () => Promise<void>;
}

const CharacterSheetContext = createContext<
  CharacterSheetContextType | undefined
>(undefined);

export function CharacterSheetProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const { selectedCharacter } = useCharacter();

  const [state, setState] = useState<CharacterSheetState | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [dirtyFields, setDirtyFields] = useState<Set<string>>(new Set());
  const [conflict, setConflict] = useState<null | {
    server: CharacterDocument;
    attempted: Partial<CharacterData>;
  }>(null);

  // Watchdog para evitar spinner infinito em caso de erro não capturado
  useEffect(() => {
    if (!isSyncing) return;
    const timeout = setTimeout(() => {
      console.warn(
        "[CharacterSheet] Syncing watchdog: Forçando encerramento do indicador de sincronização.",
      );
      setIsSyncing(false);
    }, 15000); // 15 segundos de segurança
    return () => clearTimeout(timeout);
  }, [isSyncing]);

  // Se o personagem selecionado pertencer a outro usuário (Admin mode), usamos o userId dono da ficha
  const persistenceUserId = selectedCharacter?.userId ?? user?.uid ?? null;

  const {
    scheduleAutoSave,
    saveImmediately,
    setOnSaveSuccess,
    setOnSaveError,
  } = useCharacterPersistence(persistenceUserId, selectedCharacter?.id);

  // Setup save success callback
  useEffect(() => {
    setOnSaveSuccess((fields) => {
      setIsSyncing(false);
      setDirtyFields((prev) => {
        const next = new Set(prev);
        fields.forEach((f) => next.delete(f));
        return next;
      });
    });

    // Handle autosave errors/conflicts
    setOnSaveError(
      (payload: {
        type: "conflict" | "error";
        server?: CharacterDocument;
        attempted?: Partial<CharacterData>;
        error?: unknown;
      }) => {
        console.debug("[CharacterSheet] onSaveError callback", payload);
        setIsSyncing(false);
        if (payload.type === "conflict" && payload.server) {
          setConflict({
            server: payload.server,
            attempted: (payload.attempted as Partial<CharacterData>) ?? {},
          });
        }
      },
    );

    return () => {
      setOnSaveSuccess(null);
      setOnSaveError(null);
    };
  }, [setOnSaveSuccess, setOnSaveError, dirtyFields]);

  const resolveKeepLocal = useCallback(async () => {
    if (!conflict || !selectedCharacter?.id) return;
    try {
      await saveImmediately(conflict.attempted as Partial<CharacterData>);
      setConflict(null);
    } catch (e) {
      console.error("Failed to resolve conflict (keep local):", e);
    }
  }, [conflict, selectedCharacter?.id, saveImmediately]);

  const resolveUseServer = useCallback(() => {
    if (!conflict) return;
    setState({
      identity: conflict.server.identity,
      attributes: conflict.server.attributes,
      skills: conflict.server.skills,
      powers: conflict.server.powers,
      status: conflict.server.status,
      defenses: conflict.server.defenses,
      customDescriptors: conflict.server.customDescriptors,
    });
    setDirtyFields(new Set());
    setConflict(null);
  }, [conflict]);

  const characterIdRef = useRef<string | null>(null);
  const lastSyncedRef = useRef<string | null>(null);
  const stateRef = useRef<CharacterSheetState | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Initialize and sync state from selectedCharacter
  useEffect(() => {
    if (!selectedCharacter) {
      setState(null);
      characterIdRef.current = null;
      lastSyncedRef.current = null;
      return;
    }

    const idChanged = characterIdRef.current !== selectedCharacter.id;
    const currentHash = buildCharacterFingerprint(selectedCharacter);
    const dataChanged = lastSyncedRef.current !== currentHash;

    if (!idChanged && !dataChanged) return;

    characterIdRef.current = selectedCharacter.id;
    lastSyncedRef.current = currentHash;

    setState((prev) => {
      if (!prev || idChanged) {
        return {
          identity: selectedCharacter.identity,
          attributes: selectedCharacter.attributes,
          skills: selectedCharacter.skills,
          powers: selectedCharacter.powers,
          status: selectedCharacter.status,
          defenses: selectedCharacter.defenses,
          customDescriptors: selectedCharacter.customDescriptors,
        };
      }

      return {
        ...prev,
        attributes: mergeSection(
          prev.attributes,
          selectedCharacter.attributes,
          dirtyFields,
          "attributes",
        ),
        skills: mergeSection(
          prev.skills,
          selectedCharacter.skills,
          dirtyFields,
          "skills",
        ),
        powers: mergeSection(
          prev.powers,
          selectedCharacter.powers,
          dirtyFields,
          "powers",
        ),
        customDescriptors: mergeSection(
          prev.customDescriptors,
          selectedCharacter.customDescriptors,
          dirtyFields,
          "customDescriptors",
        ),
        identity: mergeObjectByDirtyKeys(
          prev.identity as Record<string, unknown>,
          selectedCharacter.identity as Record<string, unknown>,
          dirtyFields,
          "identity",
        ) as IdentityData,
        status: mergeObjectByDirtyKeys(
          prev.status as Record<string, unknown>,
          selectedCharacter.status as Record<string, unknown>,
          dirtyFields,
          "status",
        ) as CharacterDocument["status"],
        defenses: mergeSection(
          prev.defenses,
          selectedCharacter.defenses,
          dirtyFields,
          "defenses",
        ),
      };
    });

    if (idChanged) setDirtyFields(new Set());
  }, [selectedCharacter, dirtyFields]);

  const isReady = useMemo(() => {
    if (!selectedCharacter) return false;
    return state !== null && characterIdRef.current === selectedCharacter.id;
  }, [state, selectedCharacter]);

  const updateState = useCallback(
    (
      updates:
        | Partial<CharacterSheetState>
        | ((prev: CharacterSheetState) => Partial<CharacterSheetState>),
    ) => {
      setState((prev) => {
        if (!prev) {
          console.warn("[CharacterSheet] updateState ignorado: state é null");
          return prev;
        }

        const nextUpdates =
          typeof updates === "function" ? updates(prev) : updates;

        // Detecção de mudança real para evitar disparos desnecessários
        const hasChanges = Object.keys(nextUpdates).some((k) => {
          const key = k as keyof CharacterSheetState;
          return hasValueChanged(prev[key], nextUpdates[key]);
        });

        if (!hasChanges) {
          return prev;
        }

        console.debug(
          "[CharacterSheet] updateState - Iniciando sincronização",
          {
            fields: Object.keys(nextUpdates),
            skillsChanged: !!nextUpdates.skills,
          },
        );

        setIsSyncing(true);

        setDirtyFields((d) =>
          SheetManager.getNewDirtyFields(
            d,
            nextUpdates as Record<string, unknown>,
          ),
        );

        const nextState = { ...prev, ...nextUpdates };
        stateRef.current = nextState; // Atualização imediata do ref para evitar lag em chamadas subsequentes

        // Agenda o salvamento
        scheduleAutoSave(nextUpdates as Partial<CharacterData>);

        return nextState;
      });
    },
    [scheduleAutoSave],
  );

  const updateIdentity = useCallback(
    (
      identity:
        | Partial<IdentityData>
        | ((prev: IdentityData) => Partial<IdentityData>),
    ) => {
      setState((prev) => {
        if (!prev) return prev;
        const nextIdentityUpdates =
          typeof identity === "function" ? identity(prev.identity) : identity;

        console.debug(
          "[CharacterSheet] updateIdentity - Sincronizando",
          Object.keys(nextIdentityUpdates),
        );

        return applySectionUpdate(
          prev.identity as Record<string, unknown>,
          nextIdentityUpdates as Record<string, unknown>,
          "identity",
          scheduleAutoSave,
          setDirtyFields,
          setIsSyncing,
          stateRef,
          (nextIdentity) => ({ ...prev, identity: nextIdentity as IdentityData }),
        );
      });
    },
    [scheduleAutoSave],
  );

  const updateStatus = useCallback(
    (
      status:
        | Partial<CharacterSheetState["status"]>
        | ((
            prev: CharacterSheetState["status"],
          ) => Partial<CharacterSheetState["status"]>),
    ) => {
      setState((prev) => {
        if (!prev) return prev;
        const nextStatusUpdates =
          typeof status === "function" ? status(prev.status) : status;

        console.debug(
          "[CharacterSheet] updateStatus - Sincronizando",
          Object.keys(nextStatusUpdates),
        );

        return applySectionUpdate(
          prev.status as Record<string, unknown>,
          nextStatusUpdates as Record<string, unknown>,
          "status",
          scheduleAutoSave,
          setDirtyFields,
          setIsSyncing,
          stateRef,
          (nextStatus) => ({
            ...prev,
            status: nextStatus as CharacterSheetState["status"],
          }),
        );
      });
    },
    [scheduleAutoSave],
  );

  const updateAttributes = useCallback(
    (updater: Attribute[] | ((prev: Attribute[]) => Attribute[])) => {
      setState((prev) => {
        if (!prev) return prev;
        const nextAttributes =
          typeof updater === "function" ? updater(prev.attributes) : updater;

        return applyListSectionUpdate(
          prev.attributes,
          nextAttributes,
          "attributes",
          scheduleAutoSave,
          setDirtyFields,
          setIsSyncing,
          stateRef,
          (nextSection) => ({ ...prev, attributes: nextSection }),
        );
      });
    },
    [scheduleAutoSave],
  );

  const updateSkills = useCallback(
    (updater: Skill[] | ((prev: Skill[]) => Skill[])) => {
      setState((prev) => {
        if (!prev) return prev;
        const nextSkills =
          typeof updater === "function" ? updater(prev.skills) : updater;

        return applyListSectionUpdate(
          prev.skills,
          nextSkills,
          "skills",
          scheduleAutoSave,
          setDirtyFields,
          setIsSyncing,
          stateRef,
          (nextSection) => ({ ...prev, skills: nextSection }),
        );
      });
    },
    [scheduleAutoSave],
  );

  const updatePowers = useCallback(
    (updater: Power[] | ((prev: Power[]) => Power[])) => {
      setState((prev) => {
        if (!prev) return prev;
        const nextPowers =
          typeof updater === "function" ? updater(prev.powers) : updater;

        return applyListSectionUpdate(
          prev.powers,
          nextPowers,
          "powers",
          scheduleAutoSave,
          setDirtyFields,
          setIsSyncing,
          stateRef,
          (nextSection) => ({ ...prev, powers: nextSection }),
        );
      });
    },
    [scheduleAutoSave],
  );

  const updateCustomDescriptors = useCallback(
    (updater: string[] | ((prev: string[]) => string[])) => {
      setState((prev) => {
        if (!prev) return prev;
        const nextDescriptors =
          typeof updater === "function"
            ? updater(prev.customDescriptors)
            : updater;

        return applyListSectionUpdate(
          prev.customDescriptors,
          nextDescriptors,
          "customDescriptors",
          scheduleAutoSave,
          setDirtyFields,
          setIsSyncing,
          stateRef,
          (nextSection) => ({ ...prev, customDescriptors: nextSection }),
        );
      });
    },
    [scheduleAutoSave],
  );

  const updateDefenses = useCallback(
    (
      updater:
        | CharacterDocument["defenses"]
        | ((
            prev: CharacterDocument["defenses"] | undefined,
          ) => CharacterDocument["defenses"] | undefined),
    ) => {
      setState((prev) => {
        if (!prev) return prev;
        const nextDefenses =
          typeof updater === "function" ? updater(prev.defenses) : updater;

        return applyListSectionUpdate(
          prev.defenses,
          nextDefenses,
          "defenses",
          scheduleAutoSave,
          setDirtyFields,
          setIsSyncing,
          stateRef,
          (nextSection) => ({ ...prev, defenses: nextSection }),
        );
      });
    },
    [scheduleAutoSave],
  );

  // Mark an arbitrary field as dirty (useful for per-field controls)
  const markFieldDirty = useCallback((field: string) => {
    console.debug("[CharacterSheet] markFieldDirty", { field });
    setDirtyFields((d) => {
      if (d.has(field)) return d;
      const n = new Set(d);
      n.add(field);
      console.debug("[CharacterSheet] dirtyFields now", Array.from(n));
      return n;
    });
  }, []);

  const saveNow = useCallback(async () => {
    if (!stateRef.current || !selectedCharacter?.id) return;
    await saveImmediately(stateRef.current as Partial<CharacterData>);
  }, [selectedCharacter?.id, saveImmediately]);

  const actions = useMemo(
    () => ({
      updateIdentity,
      updateAttributes,
      updateSkills,
      updatePowers,
      updateStatus,
      updateDefenses,
      markFieldDirty,
      updateCustomDescriptors,
      saveNow,
      resolveKeepLocal,
      resolveUseServer,
    }),
    [
      updateIdentity,
      updateAttributes,
      updateSkills,
      updatePowers,
      updateStatus,
      markFieldDirty,
      updateDefenses,
      updateCustomDescriptors,
      saveNow,
      resolveKeepLocal,
      resolveUseServer,
    ],
  );

  const value = useMemo(
    () => ({
      state,
      isSyncing,
      isReady,
      dirtyFields,
      conflict,
      ...actions,
    }),
    [state, isSyncing, isReady, dirtyFields, conflict, actions],
  );

  return (
    <CharacterSheetContext.Provider value={value}>
      {children}
    </CharacterSheetContext.Provider>
  );
}

export function useCharacterSheet() {
  const context = useContext(CharacterSheetContext);
  if (context === undefined) {
    throw new Error(
      "useCharacterSheet must be used within a CharacterSheetProvider",
    );
  }
  return context;
}
