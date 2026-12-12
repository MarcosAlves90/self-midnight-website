export type AuditValue = null | boolean | number | string | AuditValue[] | AuditDocument;
export type AuditDocument = { [key: string]: AuditValue };
type Slot = { present: false } | { present: true; value: AuditValue };
export type RecordedChange = { path: string[]; before: Slot; after: Slot };

const missing: Slot = { present: false };

function isDocument(value: AuditValue): value is AuditDocument {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function property(document: AuditDocument, key: string): Slot {
  return Object.hasOwn(document, key) ? { present: true, value: document[key]! } : missing;
}

function equalValue(left: AuditValue, right: AuditValue): boolean {
  if (left === right) return true;
  if (Array.isArray(left)) return Array.isArray(right) && left.length === right.length &&
    left.every((value, index) => equalValue(value, right[index]!));
  if (!isDocument(left) || !isDocument(right)) return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && equalValue(left[key]!, right[key]!));
}

function equalSlot(left: Slot, right: Slot): boolean {
  return left.present ? right.present && equalValue(left.value, right.value) : !right.present;
}

/** Arrays are atomic: reusing an index after insertion could otherwise affect a different object. */
export function describeChanges(before: AuditDocument, after: AuditDocument): RecordedChange[] {
  const changes: RecordedChange[] = [];
  function visit(left: AuditDocument, right: AuditDocument, parent: string[]) {
    const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
    for (const key of [...keys].sort()) {
      const path = [...parent, key];
      const old = property(left, key);
      const next = property(right, key);
      if (old.present && next.present && isDocument(old.value) && isDocument(next.value)) {
        visit(old.value, next.value, path);
      } else if (!equalSlot(old, next)) {
        changes.push({ path, before: structuredClone(old), after: structuredClone(next) });
      }
    }
  }
  visit(before, after, []);
  return changes;
}

type ApplyResult = { ok: true; value: AuditDocument } | { ok: false; conflict: string[] };

export function applyRecordedChanges(
  document: AuditDocument, changes: readonly RecordedChange[], direction: "undo" | "redo",
): ApplyResult {
  const output = structuredClone(document);
  for (const { path, before, after } of changes) {
    // Validate the expected recorded value before changing each field. No partial result escapes.
    const expected = direction === "undo" ? after : before;
    const replacement = direction === "undo" ? before : after;
    let target = output;
    for (const segment of path.slice(0, -1)) {
      const entry = property(target, segment);
      if (!entry.present || !isDocument(entry.value)) return { ok: false, conflict: path };
      target = entry.value;
    }
    const key = path.at(-1);
    if (key === undefined || !equalSlot(property(target, key), expected)) return { ok: false, conflict: path };
    if (replacement.present) Object.defineProperty(target, key, {
      value: structuredClone(replacement.value), enumerable: true, configurable: true, writable: true,
    });
    else delete target[key];
  }
  return { ok: true, value: output };
}
