"use client";

import { isDefenseManualBonuses } from "@/modules/character-defense/domain/manual-bonuses";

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
import type {
  Attribute,
  CharacterDocument,
  CharacterData,
  IdentityData,
  Skill,
} from "@/lib/types/character";
import type { Power } from "@/modules/powers/domain/types";
import type { AdvantageInstance } from "@/modules/advantages/domain/types";
import type { CharacterAsset } from "@/modules/character-assets";
import {
  validateCharacterBuild,
  type CharacterBuildReport,
  type RuleViolation,
} from "@/modules/character-build";
import { SheetManager } from "@/services/sheet-manager";
import { getConstructBuybackRankViolations } from "@/modules/constructs";
import { purchaseConstructAbility, type ConstructBuybackAbility } from "@/modules/constructs/domain/construct-buyback";
import { getCheapFingerprint } from "@/lib/utils";

const createSheetStateFromDocument = (
  document: CharacterDocument,
): CharacterSheetState => ({
  identity: document.identity,
  attributes: document.attributes,
  constructProfile: document.constructProfile,
  skills: document.skills,
  powers: document.powers,
  advantages: document.advantages,
  assets: document.assets ?? [],
  awardedPowerPoints: document.awardedPowerPoints ?? 0,
  status: document.status,
  defenses: document.defenses,
  customDescriptors: document.customDescriptors,
});

export const buildCharacterFingerprint = (data: CharacterDocument): string =>
  [
    getCheapFingerprint(data.identity),
    getCheapFingerprint(data.attributes),
    getCheapFingerprint(data.constructProfile),
    getCheapFingerprint(data.skills),
    getCheapFingerprint(data.powers),
    getCheapFingerprint(data.advantages),
    getCheapFingerprint(data.assets ?? []),
    getCheapFingerprint(data.awardedPowerPoints ?? 0),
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

const mergeObjectByDirtyKeys = (
  prevSection: Record<string, unknown>,
  serverSection: Record<string, unknown>,
  dirtyFields: Set<string>,
  prefix: string,
): Record<string, unknown> => {
  const next: Record<string, unknown> = { ...serverSection };
  Object.keys(prevSection).forEach((k) => {
    if (dirtyFields.has(`${prefix}.${k}`)) {
      next[k] = prevSection[k];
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
  const { realChanges, hasChanges } = pickSectionChanges(
    prevSection,
    nextUpdates,
  );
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

export const applyListSectionUpdate = <T,>(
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

export interface CharacterSheetState {
  identity: IdentityData;
  attributes: Attribute[];
  constructProfile?: CharacterDocument["constructProfile"];
  skills: Skill[];
  powers: Power[];
  advantages: AdvantageInstance[];
  assets: CharacterAsset[];
  awardedPowerPoints?: number;
  status: CharacterDocument["status"];
  defenses?: CharacterDocument["defenses"];
  customDescriptors: string[];
}

export interface CharacterSheetContextType {
  state: CharacterSheetState | null;
  buildReport: CharacterBuildReport | null;
  isSyncing: boolean;
  isReady: boolean;
  dirtyFields: Set<string>;
  lastPrecisionViolation: RuleViolation | null;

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
  buyConstructAbility: (id: ConstructBuybackAbility) => void;
  updateSkills: (updater: Skill[] | ((prev: Skill[]) => Skill[])) => void;
  updatePowers: (updater: Power[] | ((prev: Power[]) => Power[])) => void;
  updateAdvantages: (
    updater:
      | AdvantageInstance[]
      | ((prev: AdvantageInstance[]) => AdvantageInstance[]),
  ) => void;
  updateAssets: (
    updater: CharacterAsset[] | ((prev: CharacterAsset[]) => CharacterAsset[]),
  ) => void;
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

  const [state, setState] = useState<CharacterSheetState | null>(() =>
    selectedCharacter ? createSheetStateFromDocument(selectedCharacter) : null,
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [dirtyFields, setDirtyFields] = useState<Set<string>>(new Set());
  const [lastPrecisionViolation, setLastPrecisionViolation] =
    useState<RuleViolation | null>(null);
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
  }, [setOnSaveSuccess, setOnSaveError]);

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
    setState(createSheetStateFromDocument(conflict.server));
    setDirtyFields(new Set());
    setConflict(null);
  }, [conflict]);

  const [loadedCharacterId, setLoadedCharacterId] = useState<string | null>(
    null,
  );
  const lastSyncedRef = useRef<string | null>(null);
  const stateRef = useRef<CharacterSheetState | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Initialize and sync state from selectedCharacter
  useEffect(() => {
    if (!selectedCharacter) {
      lastSyncedRef.current = null;
      // schedule state resets to avoid cascading renders
      const resetTimeout = setTimeout(() => {
        setLoadedCharacterId(null);
        setState(null);
      }, 0);
      return () => clearTimeout(resetTimeout);
    }

    const idChanged = loadedCharacterId !== selectedCharacter.id;
    const currentHash = buildCharacterFingerprint(selectedCharacter);
    const dataChanged = lastSyncedRef.current !== currentHash;

    if (!idChanged && !dataChanged) return;

    // batch updates asynchronously to avoid lint rule
    const syncTimeout = setTimeout(() => {
      setLoadedCharacterId(selectedCharacter.id);
      lastSyncedRef.current = currentHash;

      setState((prev) => {
        if (!prev || idChanged) {
          return createSheetStateFromDocument(selectedCharacter);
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
          advantages: mergeSection(
            prev.advantages,
            selectedCharacter.advantages,
            dirtyFields,
            "advantages",
          ),
          assets: mergeSection(
            prev.assets,
            selectedCharacter.assets ?? [],
            dirtyFields,
            "assets",
          ),
          awardedPowerPoints: selectedCharacter.awardedPowerPoints ?? 0,
          constructProfile: mergeSection(prev.constructProfile, selectedCharacter.constructProfile, dirtyFields, "constructProfile"),
          customDescriptors: mergeSection(
            prev.customDescriptors,
            selectedCharacter.customDescriptors,
            dirtyFields,
            "customDescriptors",
          ),
          identity: mergeObjectByDirtyKeys(
            prev.identity as unknown as Record<string, unknown>,
            selectedCharacter.identity as unknown as Record<string, unknown>,
            dirtyFields,
            "identity",
          ) as unknown as IdentityData,
          status: mergeObjectByDirtyKeys(
            prev.status as Record<string, unknown>,
            selectedCharacter.status as Record<string, unknown>,
            dirtyFields,
            "status",
          ) as unknown as CharacterDocument["status"],
          defenses: mergeSection(
            prev.defenses,
            selectedCharacter.defenses,
            dirtyFields,
            "defenses",
          ),
        };
      });

      if (idChanged) setDirtyFields(new Set());
    }, 0);

    return () => clearTimeout(syncTimeout);
  }, [selectedCharacter, dirtyFields, loadedCharacterId]);

  const isReady = useMemo(() => {
    if (!selectedCharacter) return false;
    return state !== null && loadedCharacterId === selectedCharacter.id;
  }, [state, selectedCharacter, loadedCharacterId]);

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
          prev.identity as unknown as Record<string, unknown>,
          nextIdentityUpdates as unknown as Record<string, unknown>,
          "identity",
          scheduleAutoSave,
          setDirtyFields,
          setIsSyncing,
          stateRef,
          (nextIdentity) => ({
            ...prev,
            identity: nextIdentity as unknown as IdentityData,
          }),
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
        if (prev.constructProfile && getConstructBuybackRankViolations(prev.constructProfile, nextAttributes).length) return prev;

        // Reject precision overflow before touching state, dirty, or autosave.
        const report = validateCharacterBuild({
          powerLevel: prev.status.powerLevel,
          extraPoints: prev.status.extraPoints,
          awardedPowerPoints: prev.awardedPowerPoints,
          constructProfile: prev.constructProfile,
          attributes: nextAttributes,
          defenses: {
            aparar: prev.defenses?.aparar ?? 0,
            esquiva: prev.defenses?.esquiva ?? 0,
            fortitude: prev.defenses?.fortitude ?? 0,
            resistencia: prev.defenses?.resistencia ?? 0,
            vontade: prev.defenses?.vontade ?? 0,
          ...(prev.defenses?.manualBonuses ? { manualBonuses: prev.defenses.manualBonuses } : {}),
          },
          skills: prev.skills,
          advantages: prev.advantages,
          powers: prev.powers,
          assets: prev.assets,
        });
        const precisionViolation = report.violations.find(
          (v) => v.code === "budget.precision-overflow",
        );
        if (precisionViolation) {
          // Allow gradual repair: prev already has precision-overflow and every
          // changed value is non-increasing (repairing toward safety without
          // aggravating any other field).
          const prevReport = validateCharacterBuild({
            powerLevel: prev.status.powerLevel,
            extraPoints: prev.status.extraPoints,
            awardedPowerPoints: prev.awardedPowerPoints,
            constructProfile: prev.constructProfile,
            attributes: prev.attributes,
            defenses: {
              aparar: prev.defenses?.aparar ?? 0,
              esquiva: prev.defenses?.esquiva ?? 0,
              fortitude: prev.defenses?.fortitude ?? 0,
              resistencia: prev.defenses?.resistencia ?? 0,
              vontade: prev.defenses?.vontade ?? 0,
          ...(prev.defenses?.manualBonuses ? { manualBonuses: prev.defenses.manualBonuses } : {}),
            },
            skills: prev.skills,
            advantages: prev.advantages,
            powers: prev.powers,
            assets: prev.assets,
          });
          const prevOverflow = prevReport.violations.some(
            (v) => v.code === "budget.precision-overflow",
          );
          const isRepair = (() => {
            if (!prevOverflow) return false;
            if (nextAttributes.length !== prev.attributes.length) return false;
            let valueChangedCount = 0;
            for (let i = 0; i < nextAttributes.length; i++) {
              const a = nextAttributes[i];
              const prevAttr = prev.attributes[i] as Attribute;
              if (a.id !== prevAttr.id) return false;
              const allKeys = [
                ...new Set([...Object.keys(a), ...Object.keys(prevAttr)]),
              ].filter((k) => k !== "value");
              for (const k of allKeys) {
                if (
                  !Object.is(
                    (a as unknown as Record<string, unknown>)[k],
                    (prevAttr as unknown as Record<string, unknown>)[k],
                  )
                )
                  return false;
              }
              const nv = a.value;
              const pv = prevAttr.value;
              if (Object.is(nv, pv)) continue;
              valueChangedCount++;
              if (valueChangedCount > 1) return false;
              if (
                !Number.isFinite(nv) ||
                !Number.isFinite(pv) ||
                Math.abs(nv) >= Math.abs(pv)
              )
                return false;
            }
            return valueChangedCount === 1;
          })();
          if (isRepair) {
            setLastPrecisionViolation(null);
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
          }
          setLastPrecisionViolation(precisionViolation);
          return prev;
        }
        setLastPrecisionViolation(null);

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

        // Reject precision overflow before touching state, dirty, or autosave.
        const report = validateCharacterBuild({
          powerLevel: prev.status.powerLevel,
          extraPoints: prev.status.extraPoints,
          awardedPowerPoints: prev.awardedPowerPoints,
          constructProfile: prev.constructProfile,
          attributes: prev.attributes,
          defenses: {
            aparar: prev.defenses?.aparar ?? 0,
            esquiva: prev.defenses?.esquiva ?? 0,
            fortitude: prev.defenses?.fortitude ?? 0,
            resistencia: prev.defenses?.resistencia ?? 0,
            vontade: prev.defenses?.vontade ?? 0,
          ...(prev.defenses?.manualBonuses ? { manualBonuses: prev.defenses.manualBonuses } : {}),
          },
          skills: nextSkills,
          advantages: prev.advantages,
          powers: prev.powers,
          assets: prev.assets,
        });
        const precisionViolation = report.violations.find(
          (v) => v.code === "budget.precision-overflow",
        );
        if (precisionViolation) {
          const prevReport = validateCharacterBuild({
            powerLevel: prev.status.powerLevel,
            extraPoints: prev.status.extraPoints,
            awardedPowerPoints: prev.awardedPowerPoints,
            constructProfile: prev.constructProfile,
            attributes: prev.attributes,
            defenses: {
              aparar: prev.defenses?.aparar ?? 0,
              esquiva: prev.defenses?.esquiva ?? 0,
              fortitude: prev.defenses?.fortitude ?? 0,
              resistencia: prev.defenses?.resistencia ?? 0,
              vontade: prev.defenses?.vontade ?? 0,
          ...(prev.defenses?.manualBonuses ? { manualBonuses: prev.defenses.manualBonuses } : {}),
            },
            skills: prev.skills,
            advantages: prev.advantages,
            powers: prev.powers,
            assets: prev.assets,
          });
          const prevOverflow = prevReport.violations.some(
            (v) => v.code === "budget.precision-overflow",
          );
          const isRepair = (() => {
            if (!prevOverflow) return false;
            if (nextSkills.length !== prev.skills.length) return false;
            let valueChangedCount = 0;
            for (let i = 0; i < nextSkills.length; i++) {
              const s = nextSkills[i];
              const prevSkill = prev.skills[i];
              if (s.id !== prevSkill?.id) return false;
              const allKeys = [
                ...new Set([...Object.keys(s), ...Object.keys(prevSkill)]),
              ].filter((k) => k !== "value");
              for (const k of allKeys) {
                if (
                  !Object.is(
                    (s as unknown as Record<string, unknown>)[k],
                    (prevSkill as unknown as Record<string, unknown>)[k],
                  )
                )
                  return false;
              }
              const nv = s.value;
              const pv = prevSkill.value;
              if (Object.is(nv, pv)) continue;
              valueChangedCount++;
              if (valueChangedCount > 1) return false;
              if (!Number.isFinite(nv) || !Number.isFinite(pv)) return false;
              if (Math.abs(nv as number) >= Math.abs(pv as number))
                return false;
            }
            return valueChangedCount === 1;
          })();
          if (isRepair) {
            setLastPrecisionViolation(null);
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
          }
          setLastPrecisionViolation(precisionViolation);
          return prev;
        }
        setLastPrecisionViolation(null);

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

  const updateAdvantages = useCallback(
    (
      updater:
        | AdvantageInstance[]
        | ((prev: AdvantageInstance[]) => AdvantageInstance[]),
    ) => {
      setState((prev) => {
        if (!prev) return prev;
        const nextAdvantages =
          typeof updater === "function" ? updater(prev.advantages) : updater;

        return applyListSectionUpdate(
          prev.advantages,
          nextAdvantages,
          "advantages",
          scheduleAutoSave,
          setDirtyFields,
          setIsSyncing,
          stateRef,
          (nextSection) => ({ ...prev, advantages: nextSection }),
        );
      });
    },
    [scheduleAutoSave],
  );

  const updateAssets = useCallback(
    (
      updater:
        | CharacterAsset[]
        | ((prev: CharacterAsset[]) => CharacterAsset[]),
    ) => {
      setState((prev) => {
        if (!prev) return prev;
        const nextAssets =
          typeof updater === "function" ? updater(prev.assets) : updater;

        return applyListSectionUpdate(
          prev.assets,
          nextAssets,
          "assets",
          scheduleAutoSave,
          setDirtyFields,
          setIsSyncing,
          stateRef,
          (nextSection) => ({ ...prev, assets: nextSection }),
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
        if (nextDefenses?.manualBonuses !== undefined && !isDefenseManualBonuses(nextDefenses.manualBonuses)) return prev;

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

  const buyConstructAbility = useCallback((id: ConstructBuybackAbility) => {
    setState((prev) => {
      if (!prev?.constructProfile) return prev;
      const updates = purchaseConstructAbility(prev.constructProfile, prev.attributes, id);
      if (!updates) return prev;
      const next = { ...prev, ...updates };
      setDirtyFields((fields) => new Set([...fields, "attributes", "constructProfile"]));
      setIsSyncing(true);
      stateRef.current = next;
      scheduleAutoSave(updates);
      return next;
    });
  }, [scheduleAutoSave]);

  const saveNow = useCallback(async () => {
    if (!stateRef.current || !selectedCharacter?.id) return;
    await saveImmediately(stateRef.current as Partial<CharacterData>);
  }, [selectedCharacter?.id, saveImmediately]);

  const actions = useMemo(
    () => ({
      updateIdentity,
      updateAttributes,
      buyConstructAbility,
      updateSkills,
      updatePowers,
      updateAdvantages,
      updateAssets,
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
      buyConstructAbility,
      updateSkills,
      updatePowers,
      updateAdvantages,
      updateAssets,
      updateStatus,
      markFieldDirty,
      updateDefenses,
      updateCustomDescriptors,
      saveNow,
      resolveKeepLocal,
      resolveUseServer,
    ],
  );

  const rawBuildReport = useMemo(() => {
    if (!state) return null;

    return validateCharacterBuild({
      powerLevel: state.status.powerLevel,
      extraPoints: state.status.extraPoints,
      awardedPowerPoints: state.awardedPowerPoints,
      constructProfile: state.constructProfile,
      attributes: state.attributes,
      defenses: {
        aparar: state.defenses?.aparar ?? 0,
        esquiva: state.defenses?.esquiva ?? 0,
        fortitude: state.defenses?.fortitude ?? 0,
        resistencia: state.defenses?.resistencia ?? 0,
        vontade: state.defenses?.vontade ?? 0,
        ...(state.defenses?.manualBonuses ? { manualBonuses: state.defenses.manualBonuses } : {}),
      },
      skills: state.skills,
      advantages: state.advantages,
      powers: state.powers,
      assets: state.assets,
    });
  }, [state]);

  // When a precision overflow was rejected, merge it into the report so
  // consumers can see the violation even though state reverted.
  const buildReport: CharacterBuildReport | null = useMemo(() => {
    if (!rawBuildReport) return null;
    if (!lastPrecisionViolation) return rawBuildReport;
    if (
      rawBuildReport.violations.some(
        (v) => v.code === "budget.precision-overflow",
      )
    ) {
      return rawBuildReport;
    }
    return {
      ...rawBuildReport,
      violations: [...rawBuildReport.violations, lastPrecisionViolation],
    };
  }, [rawBuildReport, lastPrecisionViolation]);

  const value = useMemo(
    () => ({
      state,
      buildReport,
      isSyncing,
      isReady,
      dirtyFields,
      lastPrecisionViolation,
      conflict,
      ...actions,
    }),
    [
      state,
      buildReport,
      isSyncing,
      isReady,
      dirtyFields,
      lastPrecisionViolation,
      conflict,
      actions,
    ],
  );

  return (
    <CharacterSheetContext.Provider value={value}>
      {children}
    </CharacterSheetContext.Provider>
  );
}

export function useOptionalCharacterSheet() {
  return useContext(CharacterSheetContext);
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
