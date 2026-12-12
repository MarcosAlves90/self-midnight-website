import { describe, expect, it } from "vitest";
import { describeChanges } from "./changes";
import { planRedo, planUndo } from "./reversal";

describe("tabletop audit undo plan", () => {
  const start = { tokens: { alpha: 0, beta: 0 } };
  const one = { tokens: { alpha: 1, beta: 0 } };
  const two = { tokens: { alpha: 1, beta: 1 } };
  const three = { tokens: { alpha: 2, beta: 1 } };
  const history = [describeChanges(start, one), describeChanges(one, two), describeChanges(two, three)]
    .map((changes, index) => ({ id: String(index), sequence: index, changes, active: true, reversible: true }));

  it("rejects a dependent newer move rather than reverting it silently", () => {
    expect(planUndo(three, history, { mode: "selected", actionIds: ["0"] }))
      .toEqual({ ok: false, reason: "dependent-action", actionId: "2" });
  });

  it("undoes two selected moves while leaving another token unchanged", () => {
    expect(planUndo(three, history, { mode: "selected", actionIds: ["0", "2"] }))
      .toEqual({ ok: true, value: { tokens: { alpha: 0, beta: 1 } }, actionIds: ["2", "0"] });
  });

  it("walks the active sequence backward through the requested action", () => {
    expect(planUndo(three, history, { mode: "through", actionId: "1" }))
      .toEqual({ ok: true, value: one, actionIds: ["2", "1"] });
    expect(planUndo(three, history, { mode: "through", actionId: "0" }))
      .toEqual({ ok: true, value: start, actionIds: ["2", "1", "0"] });
  });

  it("returns no partial result when the current projection has changed outside the plan", () => {
    const different = { tokens: { alpha: 2, beta: 8 } };
    expect(planUndo(different, history, { mode: "through", actionId: "1" }))
      .toEqual({ ok: false, reason: "state-conflict", actionId: "1" });
    expect(different.tokens.alpha).toBe(2);
  });
});

it("restores a recorded outcome in original order and rejects redo after divergence", () => {
  const initial = { target: { resistance: 8 } };
  const afterFirstRoll = { target: { resistance: 4 } };
  const afterSecondRoll = { target: { resistance: 1 } };
  const undone = [
    { id: "first", sequence: 1, changes: describeChanges(initial, afterFirstRoll), active: false, reversible: true },
    { id: "second", sequence: 2, changes: describeChanges(afterFirstRoll, afterSecondRoll), active: false, reversible: true },
  ];
  const reversal = { id: "undo-two", lineage: 7, actionIds: ["second", "first"] };
  expect(planRedo(initial, undone, reversal, 7)).toEqual({
    ok: true, value: afterSecondRoll, actionIds: ["first", "second"],
  });
  expect(planRedo(initial, undone, reversal, 8)).toEqual({ ok: false, reason: "invalid-selection" });
});
