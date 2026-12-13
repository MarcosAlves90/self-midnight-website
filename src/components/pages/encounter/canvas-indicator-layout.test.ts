import { describe, expect, it } from "vitest";
import {
  layoutCanvasIndicators,
  markerLockClearance,
  type CanvasIndicator,
  type CanvasIndicatorBounds,
} from "./canvas-indicator-layout";

const ownership = {
  id: "ownership",
  anchor: "bottom-left",
  priority: 0,
} as const;
const perspective = {
  id: "perspective",
  anchor: "bottom-right",
  priority: 0,
} as const;
const lock = { id: "positionLock", anchor: "top-right", priority: 0 } as const;
const named = (result: ReturnType<typeof layoutCanvasIndicators>, id: string) =>
  result.find((slot) => slot.ids.includes(id))!;
const intersects = (a: CanvasIndicatorBounds, b: CanvasIndicatorBounds) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

describe("canvas indicator layout", () => {
  it("mirrors the historic owned corner and does not move either primary when the other disappears", () => {
    const frame = { width: 60, height: 60 };
    const result = layoutCanvasIndicators({
      ...frame,
      cues: [perspective, ownership, lock],
    });
    const left = named(result, ownership.id),
      right = named(result, perspective.id);
    expect(left).toMatchObject({
      left: -4,
      top: 44,
      diameter: 20,
      form: "glyph",
    });
    expect(right).toMatchObject({
      right: 64,
      top: 44,
      diameter: 20,
      form: "glyph",
    });
    expect(named(result, lock.id)).toMatchObject({ right: 60, top: 0 });
    expect(layoutCanvasIndicators({ ...frame, cues: [ownership] })).toEqual([
      left,
    ]);
    expect(layoutCanvasIndicators({ ...frame, cues: [perspective] })).toEqual([
      right,
    ]);
  });

  it("scales from the shorter rendered edge and caps high zoom", () => {
    const widths = [12, 20, 36, 58, 200];
    const result = widths.map(
      (width) =>
        layoutCanvasIndicators({ width, height: 100, cues: [ownership] })[0],
    );
    expect(result.map((slot) => slot.form)).toEqual([
      "compact",
      "compact",
      "glyph",
      "glyph",
      "glyph",
    ]);
    expect(result.map((slot) => slot.diameter)).toEqual([
      5.04, 8.4, 15.12, 20, 20,
    ]);
    expect(
      layoutCanvasIndicators({ width: 140, height: 20, cues: [lock] })[0]
        .diameter,
    ).toBe(8.4);
  });

  it("keeps stable priority, deduplicates IDs and bounds overflow for opposing clusters", () => {
    const more = Array.from(
      { length: 40 },
      (_, i): CanvasIndicator => ({
        id: "cue-" + String(i).padStart(2, "0"),
        anchor: i % 2 ? "bottom-right" : "bottom-left",
        priority: 10 + (i % 3),
      }),
    );
    const frame = { width: 156, height: 50 };
    const cues = [...more, lock, perspective, ownership, ownership];
    const result = layoutCanvasIndicators({ ...frame, cues });
    expect(result).toEqual(
      layoutCanvasIndicators({ ...frame, cues: cues.slice().reverse() }),
    );
    expect(result).toHaveLength(7);
    expect(result.filter((slot) => slot.overflow)).toHaveLength(2);
    expect(result.flatMap((slot) => slot.ids)).toHaveLength(43);
    expect(named(result, "ownership").left).toBe(-4);
    expect(named(result, "perspective").right).toBe(160);
    expect(
      result.some((slot, i) =>
        result.slice(i + 1).some((b) => intersects(slot, b)),
      ),
    ).toBe(false);
  });

  it("keeps one compact primary per corner and avoids a reserved control without jumping corners", () => {
    const more = {
      id: "context",
      anchor: "bottom-left",
      priority: 10,
    } as const;
    const tiny = layoutCanvasIndicators({
      width: 10,
      height: 10,
      cues: [more, ownership, perspective, lock],
    });
    expect(tiny).toHaveLength(3);
    expect(named(tiny, ownership.id)).toMatchObject({
      ids: ["ownership", "context"],
      overflow: true,
      form: "compact",
    });
    expect(
      tiny.some((slot, i) =>
        tiny.slice(i + 1).some((b) => intersects(slot, b)),
      ),
    ).toBe(false);
    const obstacle = { left: 60, right: 90, top: 0, bottom: 22 };
    const free = layoutCanvasIndicators({
      width: 90,
      height: 52,
      cues: [lock],
      obstacles: [obstacle],
    });
    expect(free[0].anchor).toBe("top-right");
    expect(free[0].right).toBeLessThanOrEqual(obstacle.left);
    expect(intersects(free[0], obstacle)).toBe(false);
  });

  it("tucks the badge flush when only the overhang collides with an adjacent action", () => {
    const width = 32,
      height = 32;
    const obstacle = { left: width, top: 0, right: width + 44, bottom: 44 };
    const placed = layoutCanvasIndicators({
      width,
      height,
      cues: [ownership, perspective, lock],
      obstacles: [obstacle],
    });
    const right = named(placed, "perspective");
    expect(right.right).toBe(width);
    expect(right.anchor).toBe("bottom-right");
    expect(right.top).toBe(named(placed, "ownership").top);
    expect(placed.some((box) => intersects(box, obstacle))).toBe(false);
  });

  it.each([false, true])(
    "keeps full spacing when an outer slot tucks (opposing cluster: %s)",
    (opposing) => {
      const width = 80,
        height = 40;
      const more: CanvasIndicator[] = [
        { id: "left-context", anchor: "bottom-left", priority: 10 },
        { id: "right-context", anchor: "bottom-right", priority: 10 },
      ];
      const leftObstacle = { left: -44, right: 0, top: 0, bottom: 44 };
      const rightObstacle = {
        left: width,
        right: width + 44,
        top: 0,
        bottom: 44,
      };
      for (const [anchor, primary, obstacle] of [
        ["bottom-left", ownership, leftObstacle],
        ["bottom-right", perspective, rightObstacle],
      ] as const) {
        const cues = opposing
          ? [ownership, perspective, ...more]
          : [primary, ...more.filter((cue) => cue.anchor === anchor)];
        const layout = layoutCanvasIndicators({
          width,
          height,
          cues,
          obstacles: [obstacle],
        });
        const slots = layout.filter((slot) => slot.anchor === anchor);
        expect(slots).toHaveLength(2);
        expect(anchor === "bottom-left" ? slots[0].left : slots[0].right).toBe(
          anchor === "bottom-left" ? 0 : width,
        );
        const gap =
          anchor === "bottom-left"
            ? slots[1].left - slots[0].right
            : slots[0].left - slots[1].right;
        expect(gap).toBeCloseTo(slots[0].diameter * 0.18);
        expect(
          layout.some(
            (a, i) =>
              intersects(a, obstacle) ||
              layout.slice(i + 1).some((b) => intersects(a, b)),
          ),
        ).toBe(false);
      }
    },
  );

  it("reserves the lock's text lane and retreats down the same edge only when needed", () => {
    const frame = { width: 96, height: 96 };
    const obstacle = { left: 64, right: 108, top: -32, bottom: 12 };
    expect(
      markerLockClearance(96, 96, { ...obstacle, right: 60, left: 16 }),
    ).toEqual({ topInset: 0, reservedWidth: 22 });
    const clearance = markerLockClearance(96, 96, obstacle);
    expect(clearance).toEqual({ topInset: 14, reservedWidth: 22 });
    expect(
      layoutCanvasIndicators({
        ...frame,
        cues: [lock],
        topInset: clearance.topInset,
      })[0],
    ).toMatchObject({ anchor: "top-right", top: 14, right: 96 });
    const blocked = markerLockClearance(18, 18, {
      left: 6,
      right: 50,
      top: 0,
      bottom: 44,
    });
    expect(blocked.reservedWidth).toBe(0);
    expect(
      layoutCanvasIndicators({
        width: 18,
        height: 18,
        cues: [lock],
        topInset: blocked.topInset,
      }),
    ).toEqual([]);
  });

  it("does not allocate meaningless visual slots for absent cues or unusable geometry", () => {
    expect(layoutCanvasIndicators({ width: 60, height: 60, cues: [] })).toEqual(
      [],
    );
    expect(
      layoutCanvasIndicators({ width: 140, height: 2, cues: [lock] }),
    ).toEqual([]);
    expect(
      layoutCanvasIndicators({ width: Infinity, height: 60, cues: [lock] }),
    ).toEqual([]);
  });
});
