import { describe, expect, it } from "vitest";
import { fitTabletopTextToolbar } from "./tabletop-direct-editor-position";

const intersects = (
  a: { left: number; top: number; right: number; bottom: number },
  b: typeof a,
) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

describe("direct text toolbar placement", () => {
  it("prefers a complete toolbar above the ordinary frame", () => {
    const position = fitTabletopTextToolbar(
      { width: 700, height: 600 },
      [],
      { left: 300, top: 290, right: 492, bottom: 482 },
      54,
    );
    expect(position).toEqual({ x: 234, y: 228, width: 324, height: 54 });
  });

  it("limits expanded scroll content inside the visible workspace and clear of other controls", () => {
    const viewport = { width: 320, height: 226 };
    const occupied = [
      { left: 0, top: 0, right: 55, bottom: 217 },
      { left: 272, top: 6, right: 320, bottom: 218 },
      { left: 91, top: 166, right: 250, bottom: 226 },
      { left: 105, top: 5, right: 220, bottom: 49 },
    ];
    const field = { left: 116, top: 117, right: 197, bottom: 159 };
    const fit = fitTabletopTextToolbar(viewport, occupied, field, 295);
    expect(fit).toBeDefined();
    const { x, y, width, height } = fit!;
    expect(width).toBeGreaterThanOrEqual(104);
    expect(height).toBeLessThan(295);
    expect(x + width).toBeLessThanOrEqual(viewport.width);
    expect(y + height).toBeLessThanOrEqual(viewport.height);
    expect(
      [...occupied, field].some((box) =>
        intersects(box, {
          left: x,
          top: y,
          right: x + width,
          bottom: y + height,
        }),
      ),
    ).toBe(false);
  });

  it("does not return a colliding fallback when the docks fill the visible area", () => {
    const viewport = { width: 154, height: 104 };
    expect(
      fitTabletopTextToolbar(
        viewport,
        [{ left: 0, top: 0, right: 154, bottom: 104 }],
        { left: 60, top: 15, right: 104, bottom: 65 },
        220,
      ),
    ).toBeUndefined();
  });
});
