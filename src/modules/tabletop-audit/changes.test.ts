import { describe, expect, it } from "vitest";
import { applyRecordedChanges, describeChanges } from "./changes";

describe("tabletop audit deltas", () => {
  it("reverses only the recorded token change and preserves an independent action", () => {
    const before = { tokens: { alpha: { x: 2, y: 3 }, beta: { x: 5, y: 6 } } };
    const after = { tokens: { ...before.tokens, alpha: { x: 9, y: 3 } } };
    const later = { tokens: { ...after.tokens, beta: { x: 4, y: 6 } } };
    const changes = describeChanges(before, after);

    expect(changes).toHaveLength(1);
    expect(changes[0]?.path).toEqual(["tokens", "alpha", "x"]);
    const undone = applyRecordedChanges(later, changes, "undo");
    expect(undone).toEqual({ ok: true, value: { tokens: { alpha: before.tokens.alpha, beta: later.tokens.beta } } });
    if (undone.ok) expect(applyRecordedChanges(undone.value, changes, "redo")).toEqual({ ok: true, value: later });
    expect(later.tokens.alpha.x).toBe(9);
  });
});
