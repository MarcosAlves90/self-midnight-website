import { useContext, useLayoutEffect, useRef, useState } from "react";
import type { MapArtPoint } from "@/lib/tabletop-map-art";
import type { MapArtView } from "./tabletop-map-art-layer";
import {
  placeWorkspaceRect,
  placeWorkspaceRectStrict,
  TabletopWorkspaceLayout,
  type WorkspaceBox,
} from "./tabletop-workspace-layout";

const GAP = 8;
type Frame = {
  left: number;
  top: number;
  width: number;
  height: number;
  toolbarLeft: number;
  toolbarTop: number;
  toolbarWidth: number;
  toolbarMaxHeight: number;
  fitted: boolean;
};
const clamp = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), Math.max(low, high));

/**
 * Find a real dock-free rectangle; never use the permissive HUD fallback for
 * a scrollable editing toolbar. Max height describes usable viewport space,
 * not the toolbar's potentially taller scroll content.
 */
export function fitTabletopTextToolbar(
  viewport: { width: number; height: number },
  obstacles: readonly WorkspaceBox[],
  field: WorkspaceBox,
  contentHeight: number,
) {
  const maxWidth = Math.max(0, Math.min(324, viewport.width - GAP * 2));
  const maxHeight = Math.max(
    0,
    Math.min(contentHeight, viewport.height - GAP * 2),
  );
  const widths = [
    ...new Set(
      [maxWidth, 288, 244, 200, 156, 104, 52].filter(
        (w) => w >= 52 && w <= maxWidth,
      ),
    ),
  ];
  const heights = [
    ...new Set(
      [maxHeight, 220, 168, 120, 80, 54].filter(
        (h) => h >= 54 && h <= maxHeight,
      ),
    ),
  ];
  function search(occupied: readonly WorkspaceBox[]) {
    let best:
      | { x: number; y: number; width: number; height: number }
      | undefined;
    let priority = -Infinity;
    for (const width of widths)
      for (const height of heights) {
        const preferred = {
          x: (field.left + field.right - width) / 2,
          y: field.top - height - GAP,
        };
        const point = placeWorkspaceRectStrict(
          { width, height },
          viewport,
          occupied,
          preferred,
        );
        if (!point) continue;
        // Make both fixed actions visible side by side whenever there is room.
        const score =
          (width >= 104 ? 1e6 : 0) +
          width * height -
          Math.hypot(point.x - preferred.x, point.y - preferred.y);
        if (score > priority) {
          priority = score;
          best = { ...point, width, height };
        }
      }
    return best;
  }
  return search([...obstacles, field]) ?? search(obstacles);
}

/** Keep the normal field on the painted object; only the transient toolbar and
 * out-of-view fallback are constrained by the viewport and existing docks. */
export function useTabletopDirectEditorPosition(
  anchor: MapArtPoint,
  view: MapArtView,
  active: boolean,
  size: { width: number; height: number },
  mapPlane?: HTMLElement | null,
  docked = false,
  toolbarHost?: HTMLElement | null,
) {
  const editor = useRef<HTMLFormElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const obstacles = useContext(TabletopWorkspaceLayout);
  const [frame, setFrame] = useState<Frame>();
  const { originX, originY, cellSize, viewport } = view;
  const { width, height } = size;
  useLayoutEffect(() => {
    const form = editor.current;
    const toolbar = controls.current;
    const plane = form?.offsetParent ?? form?.parentElement;
    const map = mapPlane ?? plane;
    const win = form?.ownerDocument.defaultView;
    if (!active || !form || !toolbar || !plane || !map || !win) return;
    const visual = win.visualViewport;
    const update = () => {
      const parent = plane.getBoundingClientRect();
      const bounds = map.getBoundingClientRect();
      const mapWidth = viewport?.width || bounds.width || 480;
      const mapHeight = viewport?.height || bounds.height || 600;
      const clip = !!visual && !!bounds.width && !!bounds.height;
      const x0 = clip ? Math.max(0, visual.offsetLeft - bounds.left) : 0;
      const y0 = clip ? Math.max(0, visual.offsetTop - bounds.top) : 0;
      const x1 = clip
        ? Math.min(mapWidth, visual.offsetLeft + visual.width - bounds.left)
        : mapWidth;
      const y1 = clip
        ? Math.min(mapHeight, visual.offsetTop + visual.height - bounds.top)
        : mapHeight;
      if (x1 <= x0 || y1 <= y0) return;
      const wantedX = originX + anchor.x * cellSize;
      const wantedY = originY + anchor.y * cellSize;
      let fieldWidth = Math.min(Math.max(44, width), x1 - x0);
      let fieldHeight = Math.min(Math.max(38, height), y1 - y0);
      let x = clamp(wantedX, x0, x1 - fieldWidth);
      let y = clamp(wantedY, y0, y1 - fieldHeight);
      const shift = ({
        left,
        top,
        right,
        bottom,
      }: (typeof obstacles)[number]) => ({
        left: left - x0,
        top: top - y0,
        right: right - x0,
        bottom: bottom - y0,
      });
      const occupied = obstacles.map(shift);
      const available = { width: x1 - x0, height: y1 - y0 };
      const blocked = (left: number, top: number, w: number, h: number) =>
        occupied.some(
          (box) =>
            left < box.right &&
            left + w > box.left &&
            top < box.bottom &&
            top + h > box.top,
        );
      if (blocked(x - x0, y - y0, fieldWidth, fieldHeight)) {
        const preferred = { x: x - x0, y: y - y0 };
        for (const scale of [1, 0.85, 0.7, 0.55, 0.4, 0.25, 0]) {
          const w = Math.min(fieldWidth, Math.max(44, fieldWidth * scale));
          const h = Math.min(fieldHeight, Math.max(38, fieldHeight * scale));
          const placement = placeWorkspaceRect(
            { width: w, height: h },
            available,
            occupied,
            preferred,
          );
          if (blocked(placement.x, placement.y, w, h)) continue;
          x = placement.x + x0;
          y = placement.y + y0;
          fieldWidth = w;
          fieldHeight = h;
          break;
        }
      }
      const fieldBox = () =>
        shift({
          left: x,
          top: y,
          right: x + fieldWidth,
          bottom: y + fieldHeight,
        });
      const toolbarContentHeight = Math.max(54, toolbar.scrollHeight + 2);
      const placement = docked ? undefined : fitTabletopTextToolbar(
        available,
        occupied,
        fieldBox(),
        toolbarContentHeight,
      );
      if (placement) {
        // If no adjacent slot exists, give the toolbar priority and fit the
        // field into the remaining safe space rather than putting both atop
        // the same interactive docks.
        const toolbarBox = {
          left: placement.x,
          top: placement.y,
          right: placement.x + placement.width,
          bottom: placement.y + placement.height,
        };
        const previous = fieldBox();
        if (
          previous.left < toolbarBox.right &&
          previous.right > toolbarBox.left &&
          previous.top < toolbarBox.bottom &&
          previous.bottom > toolbarBox.top
        ) {
          const preferred = { x: previous.left, y: previous.top };
          for (const scale of [1, 0.85, 0.7, 0.55, 0.4, 0.25, 0]) {
            const w = Math.min(fieldWidth, Math.max(44, fieldWidth * scale));
            const h = Math.min(fieldHeight, Math.max(38, fieldHeight * scale));
            const candidate = placeWorkspaceRectStrict(
              { width: w, height: h },
              available,
              [...occupied, toolbarBox],
              preferred,
            );
            if (!candidate) continue;
            x = candidate.x + x0;
            y = candidate.y + y0;
            fieldWidth = w;
            fieldHeight = h;
            break;
          }
        }
      }
      const fitted =
        Math.abs(x - wantedX) > 4 ||
        Math.abs(y - wantedY) > 4 ||
        Math.abs(fieldWidth - width) > 4 ||
        Math.abs(fieldHeight - height) > 4;
      const next = {
        left: bounds.left - parent.left + x,
        top: bounds.top - parent.top + y,
        width: fieldWidth,
        height: fieldHeight,
        toolbarWidth: placement?.width ?? 0,
        toolbarMaxHeight: placement?.height ?? 0,
        toolbarLeft: placement ? placement.x + x0 - x : 0,
        toolbarTop: placement ? placement.y + y0 - y : 0,
        fitted,
      };
      setFrame((old) =>
        old &&
        Object.keys(next).every(
          (key) => old[key as keyof Frame] === next[key as keyof Frame],
        )
          ? old
          : next,
      );
    };
    update();
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(update)
        : undefined;
    observer?.observe(toolbar);
    const toolbarBody = toolbar.querySelector("[data-map-text-toolbar-body]");
    if (toolbarBody) observer?.observe(toolbarBody);
    observer?.observe(map);
    if (map !== plane) observer?.observe(plane);
    visual?.addEventListener("resize", update);
    visual?.addEventListener("scroll", update);
    return () => {
      observer?.disconnect();
      visual?.removeEventListener("resize", update);
      visual?.removeEventListener("scroll", update);
    };
  }, [
    active,
    anchor.x,
    anchor.y,
    originX,
    originY,
    cellSize,
    viewport?.width,
    viewport?.height,
    width,
    height,
    mapPlane,
    docked,
    toolbarHost,
    obstacles,
  ]);
  return { editor, controls, frame };
}
