import { resolveCheck } from "../domain/resolve-check";
import type { CheckRequest, ResolutionResult } from "../domain/types";

export type D20Roller = () => number;

export function rollCheck(
  request: Omit<CheckRequest, "d20">,
  rollD20: D20Roller = () => Math.floor(Math.random() * 20) + 1,
): ResolutionResult {
  const d20 = rollD20();

  return resolveCheck({ ...request, d20 });
}
