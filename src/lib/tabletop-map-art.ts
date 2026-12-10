export const maxMapImageBytes = 768 * 1024;
export const maxMapStrokePoints = 96;
export const maxMapStrokes = 100;
export const mapPointerLifetime = 2500;
export const minMapPointerInterval = 600;
export type MapArtPoint = { x: number; y: number };
export type MapArtStroke = { id: string; points: MapArtPoint[] };
export type MapArtPointer = MapArtPoint & { expiresAt: number };
export type MapArtImage = { id: string; width: number; height: number };
export type MapArtCommand =
  | { type: "pointer"; point: MapArtPoint }
  | { type: "stroke"; stroke: MapArtStroke }
  | { type: "clear-drawing" }
  | { type: "remove-image" };

export function parseMapArtPoint(value: unknown): MapArtPoint | null {
  if (!value || typeof value !== "object") return null;
  const { x, y } = value as Partial<MapArtPoint>;
  if (typeof x !== "number" || typeof y !== "number" ||
      !Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 2048 || Math.abs(y) > 2048) return null;
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
}

export function parseMapArtCommand(value: unknown): MapArtCommand | null {
  if (!value || typeof value !== "object") return null;
  const command = value as Record<string, unknown>;
  if (command.type === "pointer") {
    const point = parseMapArtPoint(command.point);
    return point ? { type: "pointer", point } : null;
  }
  if (command.type === "stroke") {
    const stroke = command.stroke as Partial<MapArtStroke> | undefined;
    if (!stroke || typeof stroke.id !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(stroke.id) ||
        !Array.isArray(stroke.points) || stroke.points.length < 2 || stroke.points.length > maxMapStrokePoints) return null;
    const points = stroke.points.map(parseMapArtPoint);
    return points.every((point): point is MapArtPoint => point !== null)
      ? { type: "stroke", stroke: { id: stroke.id, points } } : null;
  }
  return command.type === "clear-drawing" || command.type === "remove-image" ? { type: command.type } : null;
}
