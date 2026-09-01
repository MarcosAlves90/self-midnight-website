import { useId } from "react";

export function useStableId(length = 6): string {
  return useId()
    .replace(/[^a-z0-9]/gi, "")
    .slice(-length)
    .toUpperCase()
    .padStart(length, "0");
}
