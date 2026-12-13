import {
  defaultMapArtBrush, parseMapArtBrush, rawStrokeFrame,
  type MapArtFrame, type MapArtStroke,
} from "./tabletop-map-art";

export type StrokeSource = { raw: MapArtFrame; spanX: number; spanY: number };
export const MIN_DRAWN_INK_PX = 0.5;
export const MAX_DRAWN_INK_PX = 64;

export function describeStrokeSource(stroke: MapArtStroke): StrokeSource {
  const raw = rawStrokeFrame(stroke);
  let maxX = raw.x;
  let maxY = raw.y;
  for (const point of stroke.points) {
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  return { raw, spanX: maxX - raw.x, spanY: maxY - raw.y };
}

/** The saved width scales the centerline and the round pen together. The
 * camera scales world coordinates only: the selected brush is a pixel width. */
export function strokePaintGeometry(
  stroke: MapArtStroke,
  placed: MapArtFrame,
  cellSize: number,
  source = describeStrokeSource(stroke),
) {
  const zoom = cellSize > 0 && Number.isFinite(cellSize) ? cellSize : 1;
  const scale = placed.width / source.raw.width;
  const brush = parseMapArtBrush(stroke.brush) ?? defaultMapArtBrush;
  const ink = Math.min(MAX_DRAWN_INK_PX, Math.max(MIN_DRAWN_INK_PX, brush.width * scale));
  const radius = ink / 2;
  const pad = radius / zoom;
  const frame = {
    x: placed.x - pad, y: placed.y - pad,
    width: source.spanX * scale + 2 * pad, height: source.spanY * scale + 2 * pad,
  };
  return { brush, frame, ink, radius, scale, dot: source.spanX === 0 && source.spanY === 0,
    transform: `translate(${radius} ${radius}) scale(${scale * zoom}) translate(${-source.raw.x} ${-source.raw.y})`,
  };
}
