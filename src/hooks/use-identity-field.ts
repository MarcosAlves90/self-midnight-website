import { useEffect, useState, useCallback } from "react";
import { useIdentityActions } from "@/contexts/IdentityContext";
import type { IdentityData } from "@/lib/types/character";

// Hook to subscribe to a single identity field, avoiding re-renders when unrelated fields change.
export function useIdentityField<K extends keyof IdentityData>(field: K) {
  const actions = useIdentityActions();

  // read initial value directly from actions.getField (which reads current ref)
  const getCurrent = useCallback(
    () => actions.getField(field),
    [actions, field],
  );

  const [value, setValue] = useState(() => getCurrent());

  useEffect(() => {
    // sync once in case initial value changed before mount
    const id = setTimeout(() => setValue(getCurrent()), 0);
    // Subscribe to field updates
    const unsub = actions.subscribeToField(String(field), () => {
      setValue(getCurrent());
    });
    return () => {
      clearTimeout(id);
      unsub();
    };
  }, [actions, field, getCurrent]);

  return value;
}
