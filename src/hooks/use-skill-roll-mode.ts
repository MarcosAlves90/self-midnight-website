import { useCallback, useSyncExternalStore } from "react";

export type RollMode = "dialog" | "direct";
const MODE_CHANGE_EVENT = "midnight:skill-roll-mode-change";
const failedStorageWrites = new Map<string, RollMode>();

const getStoredMode = (characterId?: string): RollMode => {
  if (!characterId || typeof window === "undefined") return "dialog";
  const fallbackMode = failedStorageWrites.get(characterId);
  if (fallbackMode) return fallbackMode;

  try {
    return window.localStorage.getItem(
      `midnight:status-block:skills-roll-mode:${characterId}`,
    ) === "direct"
      ? "direct"
      : "dialog";
  } catch {
    return "dialog";
  }
};

const subscribe = (onStoreChange: () => void) => {
  if (typeof window === "undefined") return () => {};

  window.addEventListener("storage", onStoreChange);
  window.addEventListener(MODE_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(MODE_CHANGE_EVENT, onStoreChange);
  };
};

const getServerSnapshot = (): RollMode => "dialog";

/**
 * Hook para gerenciar a preferência de UI de rolagem de habilidades por personagem.
 * Persiste em localStorage usando a chave: midnight:status-block:skills-roll-mode:${characterId}
 */
export function useSkillRollMode(characterId: string | undefined): {
  mode: RollMode;
  setMode: (newMode: RollMode) => void;
} {
  const getSnapshot = useCallback(
    () => getStoredMode(characterId),
    [characterId],
  );
  const mode = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setMode = useCallback(
    (newMode: RollMode) => {
      if (!characterId || typeof window === "undefined") return;

      try {
        window.localStorage.setItem(
          `midnight:status-block:skills-roll-mode:${characterId}`,
          newMode,
        );
        failedStorageWrites.delete(characterId);
      } catch {
        // Storage unavailable — fall back to dialog per contract.
        failedStorageWrites.set(characterId, "dialog");
      }
      window.dispatchEvent(new Event(MODE_CHANGE_EVENT));
    },
    [characterId],
  );

  return { mode, setMode };
}
