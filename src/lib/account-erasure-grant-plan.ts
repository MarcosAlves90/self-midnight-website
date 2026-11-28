import { randomUUID } from "node:crypto";

export type GrantErasurePatch = {
  createdBy: string;
  reason: string;
  recipients: readonly Record<string, unknown>[];
};

/** Retain the accounting event; remove identity and free-text reason on affected records. */
export function planPowerPointGrantErasure(
  uid: string,
  record: Record<string, unknown>,
  ownedCharacters: ReadonlySet<string>,
  newAlias = () => "removed:" + randomUUID(),
): GrantErasurePatch | undefined {
  if (typeof record.createdBy !== "string" || !Array.isArray(record.recipients))
    return;
  let changed = record.createdBy === uid;
  const recipients: Record<string, unknown>[] = [];
  for (const value of record.recipients) {
    if (!value || typeof value !== "object" || typeof value.userId !== "string" ||
      typeof value.characterId !== "string") return;
    if (value.userId === uid) {
      if (!Number.isSafeInteger(value.balanceBefore) || !Number.isSafeInteger(value.balanceAfter))
        return;
      changed = true;
      recipients.push({
        userId: newAlias(),
        characterId: newAlias(),
        balanceBefore: value.balanceBefore,
        balanceAfter: value.balanceAfter,
      });
    } else {
      // A shared or mismatched stable ID is not proof that a foreign row is ours.
      if (ownedCharacters.has(value.characterId)) return;
      recipients.push(value);
    }
  }
  return changed ? {
    createdBy: record.createdBy === uid ? newAlias() : record.createdBy,
    reason: "Registro histórico anonimizado.",
    recipients,
  } : undefined;
}
