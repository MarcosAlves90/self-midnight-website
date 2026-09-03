import type { CheckTarget } from "../../check-resolution";

export interface PowerSavingThrowDifficulty {
  label: string;
  value: number;
  kind: "cd";
}

export function getPowerSavingThrowDifficulty(
  rank: number,
  label = "CD",
): CheckTarget & PowerSavingThrowDifficulty {
  if (!Number.isInteger(rank) || rank < 0) {
    throw new Error(
      "power saving throw rank must be a non-negative integer",
    );
  }
  if (typeof label !== "string" || label.trim() === "") {
    throw new Error("power saving throw label must not be empty");
  }

  return { label, value: 10 + rank, kind: "cd" };
}
