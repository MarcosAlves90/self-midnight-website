import type { D20Roller } from "@/modules/check-resolution";

/** Create one sequence per request and restart its cursor on each attempt. */
export function createCureTransactionRolls(mode: string | undefined, draw: D20Roller) {
  const limit = mode === "at-distance" ? 2
    : mode === undefined || mode === "empathetic" || mode === "energizing" ||
        mode === "at-perception" || mode === "affliction-recovery" ||
        mode === "resurrection" || mode === "area" ? 1 : 0;
  const rolls: number[] = [];
  return (): D20Roller => {
    let index = 0;
    return () => {
      if (index >= limit)
        throw new Error("A resolução consumiu mais rolagens do que o fluxo suporta");
      const current = index++;
      return (rolls[current] ??= draw());
    };
  };
}
