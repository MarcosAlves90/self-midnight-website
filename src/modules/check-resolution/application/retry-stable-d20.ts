import type { D20Roller } from "./roll-check";

/** One sequence per request; one fresh cursor per transaction callback. */
export function createRetryStableD20(
  draw: D20Roller = () => Math.floor(Math.random() * 20) + 1,
): () => D20Roller {
  const values: number[] = [];
  return () => {
    let cursor = 0;
    return () => {
      const index = cursor++;
      return (values[index] ??= draw());
    };
  };
}
