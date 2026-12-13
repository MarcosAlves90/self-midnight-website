export type CanvasIndicatorAnchor =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

export type CanvasIndicator = {
  id: string;
  anchor: CanvasIndicatorAnchor;
  priority: number;
};

export type CanvasIndicatorBounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

export type CanvasIndicatorPlacement = CanvasIndicatorBounds & {
  anchor: CanvasIndicatorAnchor;
  diameter: number;
  form: "glyph" | "compact";
  /** First ID is the visible cue; subsequent IDs are represented in the overflow. */
  ids: readonly string[];
  overflow: boolean;
};

const ANCHORS: readonly CanvasIndicatorAnchor[] = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];

const overlaps = (a: CanvasIndicatorBounds, b: CanvasIndicatorBounds) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/**
 * Place cues against the painted frame, in rendered CSS pixels. Nothing in
 * this policy changes an object's layout box, layer, or interactive surface.
 */
export function layoutCanvasIndicators({
  width,
  height,
  cues,
  obstacles = [],
}: {
  width: number;
  height: number;
  cues: readonly CanvasIndicator[];
  obstacles?: readonly CanvasIndicatorBounds[];
}): CanvasIndicatorPlacement[] {
  const edge = Math.min(width, height);
  if (
    !cues.length ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    edge <= 0
  )
    return [];
  const diameter = Math.min(20, edge * 0.42);
  // A sub-pixel glyph is neither visible nor useful. The caller's accessible
  // name carries all applicable cues even if there is no matching visual slot.
  if (diameter < 2) return [];
  const form = diameter >= 12 ? "glyph" : "compact";
  const step = diameter + Math.max(1, diameter * 0.18);
  const groups = new Map<CanvasIndicatorAnchor, string[]>();
  const seen = new Set<string>();
  const order = [...cues].sort(
    (a, b) =>
      a.priority - b.priority ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) ||
      ANCHORS.indexOf(a.anchor) - ANCHORS.indexOf(b.anchor),
  );
  for (const cue of order) {
    if (seen.has(cue.id)) continue;
    seen.add(cue.id);
    const group = groups.get(cue.anchor) ?? [];
    group.push(cue.id);
    groups.set(cue.anchor, group);
  }

  return ANCHORS.flatMap((anchor) => {
    const ids = groups.get(anchor);
    if (!ids?.length) return [];
    const bottom = anchor.startsWith("bottom");
    const leftSide = anchor.endsWith("left");
    const opponent =
      (bottom ? "bottom-" : "top-") + (leftSide ? "right" : "left");
    const sharedEdge = groups.has(opponent as CanvasIndicatorAnchor);
    // Mirror the historic ownership cue: at 20px its outer overhang is 4px.
    // Top cues remain inset, so they leave adjoining action controls alone.
    const overhang = bottom ? diameter * 0.2 : 0;
    const top = bottom ? height - diameter + overhang : 0;
    const usableWidth =
      (sharedEdge ? (width - (step - diameter)) / 2 : width) + overhang;
    const slots: CanvasIndicatorBounds[] = [];
    for (let i = 0; i < 8 && slots.length < Math.min(ids.length, 3); i++) {
      const offset = step * i;
      if (offset + diameter > usableWidth) break;
      const left = leftSide
        ? offset - overhang
        : width - diameter + overhang - offset;
      const box = { left, top, right: left + diameter, bottom: top + diameter };
      if (!obstacles.some((obstacle) => overlaps(box, obstacle))) {
        slots.push(box);
      } else {
        // An adjoining control can touch only the decorative overhang.
        // Pull that first badge flush to the same corner before retreating
        // by a full slot; never send a bottom cue to another edge.
        const flushLeft = Math.max(0, Math.min(left, width - diameter));
        if (flushLeft !== left) {
          const flush = {
            ...box,
            left: flushLeft,
            right: flushLeft + diameter,
          };
          if (!obstacles.some((obstacle) => overlaps(flush, obstacle)))
            slots.push(flush);
        }
      }
    }
    return slots.map((bounds, index) => {
      const last = index === slots.length - 1;
      const overflow = last && ids.length > slots.length;
      return {
        ...bounds,
        anchor,
        diameter,
        form,
        ids: overflow ? ids.slice(index) : ids.slice(index, index + 1),
        overflow,
      };
    });
  });
}
