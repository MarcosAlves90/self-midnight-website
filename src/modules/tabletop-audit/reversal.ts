import { applyRecordedChanges, type AuditDocument, type RecordedChange } from "./changes";

export const MAX_REVERSAL_ACTIONS = 16;

export type RetainedAction = {
  id: string;
  sequence: number;
  changes: readonly RecordedChange[];
  active: boolean;
  reversible: boolean;
  /** An audited mutation whose effects cannot be reconstructed from retained history. */
  barrier?: boolean;
};

export type UndoSelection =
  | { mode: "latest" }
  | { mode: "through"; actionId: string }
  | { mode: "selected"; actionIds: readonly string[] };

type ReversalFailure =
  | { ok: false; reason: "outside-history" | "invalid-selection" | "limit" | "nothing-to-undo" }
  | { ok: false; reason: "dependent-action" | "non-reversible"; actionId: string }
  | { ok: false; reason: "state-conflict"; actionId: string };

type ReversalResult = ReversalFailure | { ok: true; value: AuditDocument; actionIds: string[] };

function overlaps(left: RecordedChange, right: RecordedChange) {
  const anchorPath = (path: string[]) => {
    if (path[0] !== "state" || path[1] !== "participants") return path;
    if (path[3] === "positionLocked") return [...path.slice(0, 3), "position", ...path.slice(4)];
    if (path[3] === "vehiclePositionLocked") return [...path.slice(0, 3), "vehiclePosition", ...path.slice(4)];
    return path;
  };
  // A move depends on its anchor having been unlocked, even though the lock and
  // coordinates are persisted as sibling fields.
  const a = anchorPath(left.path);
  const b = anchorPath(right.path);
  return a.slice(0, Math.min(a.length, b.length)).every((segment, index) => segment === b[index]);
}

/** Plan against the actual committed projection and still-active entries. Caller persists only
 * the successful result, comparing its revision against the one used to read these entries. */
export function planUndo(
  current: AuditDocument, history: readonly RetainedAction[], selection: UndoSelection,
): ReversalResult {
  const active = history.filter((action) => action.active && (action.barrier || action.changes.length))
    .sort((a, b) => b.sequence - a.sequence);
  let selected: RetainedAction[];
  if (selection.mode === "latest") {
    if (!active[0]) return { ok: false, reason: "nothing-to-undo" };
    selected = [active[0]];
  } else if (selection.mode === "through") {
    const index = active.findIndex(({ id }) => id === selection.actionId);
    if (index < 0) return { ok: false, reason: "outside-history" };
    selected = active.slice(0, index + 1);
  } else {
    const ids = new Set(selection.actionIds);
    if (!ids.size || ids.size !== selection.actionIds.length) return { ok: false, reason: "invalid-selection" };
    if (ids.size > MAX_REVERSAL_ACTIONS) return { ok: false, reason: "limit" };
    selected = active.filter(({ id }) => ids.has(id));
    if (selected.length !== ids.size) return { ok: false, reason: "outside-history" };
  }
  if (selected.length > MAX_REVERSAL_ACTIONS) return { ok: false, reason: "limit" };

  let value = current;
  const ids = new Set(selected.map(({ id }) => id));
  for (const action of selected) {
    if (!action.reversible || action.barrier) return { ok: false, reason: "non-reversible", actionId: action.id };
    const dependency = active.find((other) => other.sequence > action.sequence && !ids.has(other.id) &&
      (other.barrier || other.changes.some((otherChange) => action.changes.some((change) => overlaps(change, otherChange)))));
    if (dependency) return { ok: false, reason: "dependent-action", actionId: dependency.id };
    const result = applyRecordedChanges(value, action.changes, "undo");
    if (!result.ok) return { ok: false, reason: "state-conflict", actionId: action.id };
    value = result.value;
  }
  return { ok: true, value, actionIds: [...ids] };
}

export type RetainedUndo = {
  id: string;
  lineage: number;
  /** IDs in undo (newest-first) order from the immutable undo record. */
  actionIds: readonly string[];
};

export function planRedo(
  current: AuditDocument, history: readonly RetainedAction[],
  undo: RetainedUndo, activeLineage: number,
): ReversalResult {
  if (undo.lineage !== activeLineage) return { ok: false, reason: "invalid-selection" };
  if (!undo.actionIds.length || new Set(undo.actionIds).size !== undo.actionIds.length)
    return { ok: false, reason: "invalid-selection" };
  if (undo.actionIds.length > MAX_REVERSAL_ACTIONS) return { ok: false, reason: "limit" };

  let value = current;
  const actionIds = [...undo.actionIds].reverse();
  for (const id of actionIds) {
    const action = history.find((candidate) => candidate.id === id);
    if (!action) return { ok: false, reason: "outside-history" };
    if (action.active || !action.reversible || action.barrier)
      return { ok: false, reason: "non-reversible", actionId: id };
    const result = applyRecordedChanges(value, action.changes, "redo");
    if (!result.ok) return { ok: false, reason: "state-conflict", actionId: id };
    value = result.value;
  }
  return { ok: true, value, actionIds };
}
