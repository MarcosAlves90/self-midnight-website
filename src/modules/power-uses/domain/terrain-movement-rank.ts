import type { ConfirmedMovementMedium } from "../../encounter-state/domain/confirmed-movement-terrain";

export type TerrainMovementEffect = "escavacao" | "natacao";
export type TerrainMovementRank =
  | { status: "verified"; rank: number }
  | { status: "adjudication"; reason: "missing-medium" | "incompatible-medium" | "mixed-medium" };

/**
 * Deluxe Hero's Handbook pp. 151, 183. Each medium is supplied by trusted
 * scene state, never inferred from labels. This only computes a speed rank;
 * it does not grant passage, waive Athletics, or change the scene.
 */
export function resolveTerrainMovementRank(
  effect: TerrainMovementEffect,
  effectRank: number,
  pathMedia: readonly (ConfirmedMovementMedium | undefined)[],
): TerrainMovementRank {
  if (!Number.isSafeInteger(effectRank) || effectRank < 1) {
    throw new Error("A graduação comprada de deslocamento é inválida.");
  }
  if (!pathMedia.length || pathMedia.some((medium) =>
    medium !== "loose-soil" && medium !== "packed-earth" && medium !== "rock" && medium !== "water")) {
    return { status: "adjudication", reason: "missing-medium" };
  }
  if (effect === "natacao") {
    return pathMedia.every((medium) => medium === "water")
      ? { status: "verified", rank: effectRank - 2 }
      : { status: "adjudication", reason: "incompatible-medium" };
  }
  if (pathMedia.includes("water")) return { status: "adjudication", reason: "incompatible-medium" };
  const onlyMedium = pathMedia[0];
  // The map cannot yet account for time spent at different speed ranks in
  // one move; expose the gap rather than inventing a whole-path cost.
  if (pathMedia.some((medium) => medium !== onlyMedium)) {
    return { status: "adjudication", reason: "mixed-medium" };
  }
  const hardnessPenalty = onlyMedium === "rock" ? 2 : onlyMedium === "packed-earth" ? 1 : 0;
  return { status: "verified", rank: effectRank - 5 - hardnessPenalty };
}
