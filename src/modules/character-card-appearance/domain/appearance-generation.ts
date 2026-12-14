/** Stable Firestore create-time identity, not the editable createdAt field. */
export function appearanceSheetGeneration(
  time: { seconds: number; nanoseconds: number } | undefined,
): string | undefined {
  if (!time || !Number.isSafeInteger(time.seconds) || !Number.isInteger(time.nanoseconds) ||
      time.nanoseconds < 0 || time.nanoseconds >= 1_000_000_000) return undefined;
  return `${time.seconds}:${time.nanoseconds}`;
}
