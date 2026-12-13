import { parseTabletopLabelStyle, parseTabletopPlainText, type TabletopLabelStyle } from "./tabletop-text-style";

export const maxMapImageBytes = 768 * 1024;
export const maxMapStrokePoints = 96;
export const maxMapStrokes = 100;
export const maxMapImages = 8;
export const maxMapTexts = 80;
export const maxMapTextLength = 240;
export const mapTextCreateLifetimeMs = 10 * 60_000;
export const mapTextCreateFutureSkewMs = 2 * 60_000;
export const mapArtTextWidth = 4;
export const minMapImageWidth = 0.01;
export const minMapStrokeWidth = 0.01;
export const mapPointerLifetime = 2500;
export const minMapPointerInterval = 600;
export type MapArtPoint = { x: number; y: number };
export type MapArtFrame = MapArtPoint & { width: number; height: number };
export type MapArtPlacement = MapArtPoint & { width: number };
export const defaultMapArtBrushWidth = 4;
export const minMapArtBrushWidth = 1;
export const maxMapArtBrushWidth = 16;
export type MapArtBrush = { color?: string; width: number };
export const defaultMapArtBrush: MapArtBrush = { width: defaultMapArtBrushWidth };
export type MapArtStroke = { brush?: MapArtBrush; id: string; points: MapArtPoint[]; placement?: MapArtPlacement; revision?: number; positionLocked?: true };
export type MapArtText = { id: string; text: string; anchor: MapArtPoint; revision?: number; positionLocked?: true; style?: TabletopLabelStyle; presentation?: "plain" };
export type MapArtTextManifest = { texts: MapArtText[] };
export type MapArtTarget = { kind: "stroke" | "image" | "text"; id: string; revision: number };
export type MapArtPointer = MapArtPoint & { expiresAt: number };
export type MapArtImage = { id: string; width: number; height: number; placement?: MapArtPlacement; revision?: number; positionLocked?: true };
export type MapArtImageManifest = { images: MapArtImage[] };
export function artImages(data?: MapArtImage | MapArtImageManifest): MapArtImage[] {
  if (!data) return [];
  return "images" in data ? data.images : [data];
}
export function imageFrame(image: MapArtImage): MapArtFrame {
  const placement = image.placement ?? { x: 0, y: 0, width: 24 };
  return { ...placement, height: placement.width * image.height / image.width };
}
export function rawStrokeFrame(stroke: MapArtStroke): MapArtFrame {
  const x = Math.min(...stroke.points.map((p) => p.x));
  const y = Math.min(...stroke.points.map((p) => p.y));
  return {
    x, y,
    width: Math.max(0.25, Math.max(...stroke.points.map((p) => p.x)) - x),
    height: Math.max(0.25, Math.max(...stroke.points.map((p) => p.y)) - y),
  };
}
export function strokeFrame(stroke: MapArtStroke): MapArtFrame {
  const raw = rawStrokeFrame(stroke);
  if (!stroke.placement) return raw;
  return { ...stroke.placement, height: stroke.placement.width * raw.height / raw.width };
}
// Compare only the canonical anchor: width changes at the same anchor are not movement.
export function canPlaceMapArt(
  object: MapArtStroke | MapArtImage | MapArtText,
  placement: MapArtPoint,
): boolean {
  if (object.positionLocked !== true) return true;
  const anchor = "anchor" in object ? object.anchor : "points" in object ? strokeFrame(object) : imageFrame(object);
  return anchor.x === placement.x && anchor.y === placement.y;
}

export function setMapArtPositionLock<T extends MapArtStroke | MapArtImage | MapArtText>(object: T, locked: boolean): T {
  if ((object.positionLocked === true) === locked) return object;
  const next = { ...object, revision: (object.revision ?? 0) + 1 };
  if (locked) next.positionLocked = true;
  else delete next.positionLocked;
  return next;
}

export function placeStroke(stroke: MapArtStroke, placement: MapArtPlacement): MapArtStroke | null {
  const old = rawStrokeFrame(stroke);
  const ratio = placement.width / old.width;
  const points = stroke.points.map(({ x, y }) => parseMapArtPoint({
    x: placement.x + (x - old.x) * ratio,
    y: placement.y + (y - old.y) * ratio,
  }));
  return points.every((point): point is MapArtPoint => point !== null)
    ? { ...stroke, revision: (stroke.revision ?? 0) + 1, placement } : null;
}
export type MapArtCommand =
  | { type: "pointer"; point: MapArtPoint }
  | { type: "stroke"; stroke: MapArtStroke }
  | { type: "create-text"; id: string; anchor: MapArtPoint; text: string; style?: TabletopLabelStyle; presentation?: "plain"; issuedAt?: number }
  | { type: "edit-text"; target: MapArtTarget & { kind: "text" }; text: string; style?: TabletopLabelStyle }
  | { type: "place-object"; target: MapArtTarget; placement: MapArtPlacement }
  | { type: "delete-object"; target: MapArtTarget }
  | { type: "set-object-position-lock"; target: MapArtTarget; locked: boolean }
  | { type: "clear-drawing" }
  | { type: "remove-image" };

export function parseMapArtPoint(value: unknown): MapArtPoint | null {
  if (!value || typeof value !== "object") return null;
  const { x, y } = value as Partial<MapArtPoint>;
  if (typeof x !== "number" || typeof y !== "number" ||
      !Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 2048 || Math.abs(y) > 2048) return null;
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
}

export function parseMapArtBrush(value: unknown): MapArtBrush | null {
  if (!value || typeof value !== "object") return null;
  const { color, width } = value as Partial<MapArtBrush>;
  if (typeof width !== "number" || !Number.isInteger(width) || width < minMapArtBrushWidth || width > maxMapArtBrushWidth) return null;
  if (color === undefined) return { width };
  if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color)) return null;
  return { color: color.toLowerCase(), width };
}

function validArtId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(value);
}

export function parseMapArtText(value: unknown): string | null {
  return parseTabletopPlainText(value, maxMapTextLength);
}

function parseTarget(value: unknown): MapArtTarget | null {
  if (!value || typeof value !== "object") return null;
  const { kind, id, revision } = value as Partial<MapArtTarget>;
  return (kind === "stroke" || kind === "image" || kind === "text") && validArtId(id) &&
    typeof revision === "number" && Number.isSafeInteger(revision) && revision >= 0 && revision < Number.MAX_SAFE_INTEGER
    ? { kind, id, revision } : null;
}

export function parseMapArtCommand(value: unknown): MapArtCommand | null {
  if (!value || typeof value !== "object") return null;
  const command = value as Record<string, unknown>;
  if (command.type === "create-text") {
    const anchor = parseMapArtPoint(command.anchor);
    const text = parseMapArtText(command.text);
    const style = command.style === undefined ? undefined : parseTabletopLabelStyle(command.style);
    const { presentation, issuedAt } = command;
    return validArtId(command.id) && anchor && text && style !== null && (presentation === undefined || presentation === "plain")
      && (issuedAt === undefined || (typeof issuedAt === "number" && Number.isSafeInteger(issuedAt) && issuedAt > 0))
      ? { type: command.type, id: command.id, anchor, text, ...(style ? { style } : {}),
        ...(presentation ? { presentation } : {}), ...(typeof issuedAt === "number" ? { issuedAt } : {}) } : null;
  }
  if (command.type === "edit-text") {
    const target = parseTarget(command.target);
    const text = parseMapArtText(command.text);
    const style = command.style === undefined ? undefined : parseTabletopLabelStyle(command.style);
    return target?.kind === "text" && text && style !== null
      ? { type: command.type, target: { ...target, kind: "text" }, text, ...(style ? { style } : {}) } : null;
  }
  if (command.type === "pointer") {
    const point = parseMapArtPoint(command.point);
    return point ? { type: "pointer", point } : null;
  }
  if (command.type === "stroke") {
    const stroke = command.stroke as Partial<MapArtStroke> | undefined;
    if (!stroke || !validArtId(stroke.id) ||
        !Array.isArray(stroke.points) || stroke.points.length < 2 || stroke.points.length > maxMapStrokePoints) return null;
    const brush = stroke.brush === undefined ? undefined : parseMapArtBrush(stroke.brush);
    if (brush === null) return null;
    const points = stroke.points.map(parseMapArtPoint);
    return points.every((point): point is MapArtPoint => point !== null)
      ? { type: "stroke", stroke: { id: stroke.id, points, ...(brush ? { brush } : {}) } } : null;
  }
  if (command.type === "set-object-position-lock") {
    const target = parseTarget(command.target);
    return target && typeof command.locked === "boolean" ? { type: command.type, target, locked: command.locked } : null;
  }
  if (command.type === "delete-object" || command.type === "place-object") {
    const target = parseTarget(command.target);
    if (!target) return null;
    if (command.type === "delete-object") return { type: command.type, target };
    const point = parseMapArtPoint(command.placement);
    if (point && target.kind === "text") return { type: command.type, target, placement: { ...point, width: mapArtTextWidth } };
    const width = (command.placement as Partial<MapArtPlacement> | null)?.width;
    if (!point || typeof width !== "number" || !Number.isFinite(width) || width < (target.kind === "image" ? minMapImageWidth : minMapStrokeWidth) || width > 4096) return null;
    return { type: command.type, target, placement: { ...point, width: Math.round(width * 10000) / 10000 } };
  }
  return command.type === "clear-drawing" || command.type === "remove-image" ? { type: command.type } : null;
}
