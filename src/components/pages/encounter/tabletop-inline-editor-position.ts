import { useLayoutEffect, useRef, useState } from "react";
import type { MapArtPoint } from "@/lib/tabletop-map-art";
import type { MapArtView } from "./tabletop-map-art-layer";

const PAD = 8;
const WIDTH = 250;
type Frame = { left: number; top: number; width: number; maxHeight: number };
const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));

/** Project a draft's map anchor without changing it when its editor must fit the screen. */
export function useTabletopInlineEditorPosition(
  anchor: MapArtPoint, view: MapArtView, active: boolean, mapPlane?: HTMLElement | null, requestedWidth = WIDTH,
) {
  const ref = useRef<HTMLFormElement>(null);
  const { originX, originY, cellSize } = view;
  const width = view.viewport?.width;
  const height = view.viewport?.height;
  const [frame, setFrame] = useState<Frame>();
  useLayoutEffect(() => {
    const form = ref.current;
    const plane = form?.offsetParent ?? form?.parentElement;
    const map = mapPlane ?? plane;
    const win = form?.ownerDocument.defaultView;
    if (!active || !form || !plane || !map || !win) return;
    const visual = win.visualViewport;
    const update = () => {
      const parent = plane.getBoundingClientRect();
      const bounds = map.getBoundingClientRect();
      const right = width || bounds.width || 480;
      const bottom = height || bounds.height || 600;
      const clips = !!visual && !!bounds.width && !!bounds.height;
      const x0 = clips ? Math.max(0, visual.offsetLeft - bounds.left) : 0;
      const y0 = clips ? Math.max(0, visual.offsetTop - bounds.top) : 0;
      const x1 = clips ? Math.min(right, visual.offsetLeft + visual.width - bounds.left) : right;
      const y1 = clips ? Math.min(bottom, visual.offsetTop + visual.height - bounds.top) : bottom;
      const panelWidth = Math.min(requestedWidth, Math.max(1, x1 - x0 - PAD * 2));
      const maxHeight = Math.max(1, y1 - y0 - PAD * 2);
      const panelHeight = Math.min(maxHeight, form.scrollHeight > 0 ? form.scrollHeight + 2 : 156);
      const next = {
        left: bounds.left - parent.left + clamp(originX + anchor.x * cellSize, x0 + PAD, x1 - PAD - panelWidth),
        top: bounds.top - parent.top + clamp(originY + anchor.y * cellSize, y0 + PAD, y1 - PAD - panelHeight),
        width: panelWidth,
        maxHeight,
      };
      setFrame((old) => old && old.left === next.left && old.top === next.top &&
        old.width === next.width && old.maxHeight === next.maxHeight ? old : next);
    };
    update();
    const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : undefined;
    resize?.observe(form);
    resize?.observe(plane);
    if (map !== plane) resize?.observe(map);
    visual?.addEventListener("resize", update);
    visual?.addEventListener("scroll", update);
    return () => {
      resize?.disconnect();
      visual?.removeEventListener("resize", update);
      visual?.removeEventListener("scroll", update);
    };
  }, [active, anchor.x, anchor.y, originX, originY, cellSize, width, height, mapPlane, requestedWidth]);
  return { ref, frame };
}
