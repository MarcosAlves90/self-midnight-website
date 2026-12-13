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

export const canvasIndicatorDiameter = (width: number, height: number) =>
  Math.min(20, Math.min(width, height) * 0.42);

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
  topInset = 0,
}: {
  width: number;
  height: number;
  cues: readonly CanvasIndicator[];
  obstacles?: readonly CanvasIndicatorBounds[];
  topInset?: number;
}): CanvasIndicatorPlacement[] {
  const edge = Math.min(width, height);
  if (
    !cues.length ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    edge <= 0
  )
    return [];
  const diameter = canvasIndicatorDiameter(width, height);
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
    const top = bottom ? height - diameter + overhang : topInset;
    // An inset must not cross the opposing edge or leave the frame.
    if (
      !bottom &&
      (top < 0 ||
        top + diameter >
          (groups.has("bottom-left") || groups.has("bottom-right")
            ? height - diameter * 0.8
            : height))
    )
      return [];
    const usableWidth = sharedEdge ? (width - (step - diameter)) / 2 : width;
    const slots: CanvasIndicatorBounds[] = [];
    const boxAt = (offset: number) => {
      const left = leftSide ? offset : width - diameter - offset;
      return { left, top, right: left + diameter, bottom: top + diameter };
    };
    const isBlocked = (box: CanvasIndicatorBounds) =>
      obstacles.some((obstacle) => overlaps(box, obstacle));
    // If the control only occupies the outward overhang, tuck the entire
    // cluster. Keeping its slot origin consistent preserves the intended gap.
    const origin =
      overhang && isBlocked(boxAt(-overhang)) && !isBlocked(boxAt(0))
        ? 0
        : -overhang;
    for (let i = 0; i < 8 && slots.length < Math.min(ids.length, 3); i++) {
      const offset = origin + step * i;
      if (offset + diameter > usableWidth) break;
      const box = boxAt(offset);
      if (!isBlocked(box)) slots.push(box);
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

/** A marker label owns its text column. Keep its lock in the adjacent status
 * lane, sliding down that same edge only to clear a selected embedded action.
 * If the action covers the entire lane, the button name still names the lock.
 */
export function markerLockClearance(
  width: number,
  height: number,
  action?: CanvasIndicatorBounds,
) {
  const diameter = canvasIndicatorDiameter(width, height);
  const gap = 2;
  const topInset =
    action &&
    overlaps(
      {
        left: width - diameter - gap,
        top: -gap,
        right: width + gap,
        bottom: diameter + gap,
      },
      action,
    )
      ? action.bottom + gap
      : 0;
  return {
    topInset,
    reservedWidth:
      diameter >= 2 && topInset + diameter <= height ? diameter + gap : 0,
  };
}
