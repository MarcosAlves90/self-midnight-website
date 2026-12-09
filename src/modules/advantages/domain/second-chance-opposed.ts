import { resolveOpposedCheck, type D20Roller, type OpposedCheckResolution } from "@/modules/check-resolution";

/** Second Chance never rerolls the opponent or reruns an existing tie-break
 * for an equally good defensive die. Only a failed rolled defense qualifies. */
export function retryOpposedDefense(
  initial: OpposedCheckResolution,
  enabled: boolean,
  roll: D20Roller,
): OpposedCheckResolution {
  if (!enabled || initial.winner !== "first") return initial;
  const defense = roll();
  if (!Number.isInteger(defense) || defense < 1 || defense > 20) throw new Error("Invalid d20 result");
  if (defense <= initial.second.request.d20) return initial;
  const replay = [initial.first.request.d20, defense];
  return resolveOpposedCheck(initial.request, () => replay.shift() ?? roll());
}
