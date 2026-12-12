import { expect, it } from "vitest";
import { changeDragLease, liveDragPosition, parseDragMessage, updateDragProjection, type DragMessage, type DragPreview } from "./tabletop-drag";

const gesture = "aabbccdd-1234-4567-8901-112233445566";
const target = { kind: "participant", id: "placed-piece", revision: 7 } as const;
const position = { x: -10, y: 25 };
const move = { type: "move", gesture, target, sequence: 1, position };

it("validates ordered grid updates, canonical artwork points, and cancellation", () => {
  expect(parseDragMessage({ ...move, arbitrary: "discard" })).toEqual(move);
  expect(parseDragMessage({ ...move, position: { x: 1.1, y: 2 } })).toBeNull();
  const textTarget = { kind: "text", id: "label", revision: 0 };
  expect(parseDragMessage({ ...move, target: textTarget, position: { x: 1.127, y: -2.514 } })).toEqual({
    ...move, target: textTarget, position: { x: 1.13, y: -2.51 },
  });
  expect(parseDragMessage({ ...move, type: "cancel" })).toEqual({ type: "cancel", gesture, sequence: 1, target });
  for (const invalid of [{ gesture: "unknown" }, { sequence: -1 }, { sequence: Infinity },
    { target: { ...target, kind: "pan" } }, { target: { ...target, revision: "7" } }, { position: { x: NaN, y: 0 } }]) {
    expect(parseDragMessage({ ...move, ...invalid })).toBeNull();
  }
});

it("never renders an expired, stale, or same-ID different-kind preview", () => {
  const preview: DragPreview = { gesture, sequence: 1, target, phase: "drop", position, expiresAt: 1000 };
  expect(liveDragPosition(preview, target, 999)).toEqual(position);
  expect(liveDragPosition(preview, target, 1000)).toBeUndefined();
  expect(liveDragPosition(preview, { ...target, revision: 8 }, 999)).toBeUndefined();
  expect(liveDragPosition(preview, { ...target, kind: "text" }, 999)).toBeUndefined();
});

it("coalesces traffic, fences competing and stale samples, and never leaves a publishable canceled lease", () => {
  const first: DragMessage = { ...move, type: "move", sequence: 0 };
  const initial = changeDragLease(undefined, first, "owner", 1000);
  expect(initial.status).toBe("publish");
  if (initial.status !== "publish") throw new Error("expected publish");
  expect(initial.preview).not.toHaveProperty("owner");
  expect(changeDragLease(initial.lease, first, "other", 1100).status).toBe("conflict");
  expect(changeDragLease(initial.lease, { ...first, sequence: 1 }, "owner", 1010).status).toBe("throttled");
  expect(changeDragLease(initial.lease, { ...first, sequence: 0 }, "owner", 1300).status).toBe("conflict");
  const finished = changeDragLease(initial.lease, { ...first, type: "drop", sequence: 2 }, "owner", 1310);
  if (finished.status !== "publish") throw new Error("expected drop");
  expect(finished.preview.phase).toBe("drop");
  expect(changeDragLease(finished.lease, { ...first, sequence: 3 }, "owner", 1400).status).toBe("conflict");
  const canceled = changeDragLease(finished.lease, { ...first, type: "cancel", sequence: 4 }, "owner", 1430);
  if (canceled.status !== "clear") throw new Error("expected clear");
  expect(changeDragLease(canceled.lease, { ...first, sequence: 5 }, "owner", 1600).status).toBe("conflict");
  expect(changeDragLease(canceled.lease, { ...first, gesture: "next-gesture" }, "other", 1610).status).toBe("publish");
  expect(changeDragLease(initial.lease, { ...first, gesture: "next-gesture" }, "other", 4001).status).toBe("publish");
});

it("distinguishes coalesced confirmation and cancellation, without inferring acceptance from a replacement", () => {
  const drop: DragPreview = { gesture, sequence: 1, target, phase: "drop", position, expiresAt: 1000 };
  const next: DragPreview = { ...drop, gesture: "next", phase: "move", target: { ...target, id: "other" }, expiresAt: 500 };
  const pending = { version: 1, head: drop, settling: [] };
  const receipt = { ...drop, phase: "drop" as const, confirmedRevision: 8 };
  expect(updateDragProjection(pending, { version: 2, head: next, settling: [] }, 200).settling).toEqual([]);
  // A commits, B starts and cancels, listener coalesces directly to B's cancellation.
  const coalesced = updateDragProjection(pending, { version: 4, settling: [receipt] }, 200);
  expect(coalesced).toEqual({ version: 4, head: undefined, settling: [receipt] });
  expect(updateDragProjection(coalesced, { version: 3, head: next, settling: [] }, 250)).toEqual(coalesced);
  expect(updateDragProjection(coalesced, undefined, 300).settling).toEqual([receipt]);
  expect(updateDragProjection(coalesced, undefined, 1100).settling).toEqual([]);
  expect(liveDragPosition(receipt, { ...target, revision: 8 }, 300)).toBeUndefined();
});
