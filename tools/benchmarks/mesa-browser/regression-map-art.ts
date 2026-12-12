import type { MapArtCommand, MapArtImage, MapArtStroke, MapArtText } from "@/lib/tabletop-map-art";
import type { DragProjection } from "@/lib/tabletop-drag";

export const tableId = "mesa-regression";
const image: MapArtImage = { id: "parchment", width: 200, height: 140, revision: 0,
  placement: { x: 0, y: 0, width: 4 } };
const stroke: MapArtStroke = { id: "ink", revision: 0, brush: { color: "#F2AD41", width: 5 },
  points: [{ x: 0, y: 2 }, { x: 4, y: 2 }, { x: 5, y: 3 }] };
const text: MapArtText = { id: "caption", text: "Synthetic caption", revision: 0, anchor: { x: 1, y: -1 } };

type Channel = "pointer" | "image" | "drawing" | "text" | "drag";
const listeners = new Map<Channel, Set<(value: unknown) => void>>();
const snapshots = new Map<Channel, unknown>([
  ["image", { images: [image] }],
  ["drawing", { strokes: [stroke] }],
  ["text", { texts: [text] }],
]);

export function publishDrag(value: DragProjection) {
  snapshots.set("drag", value);
  for (const listen of listeners.get("drag") ?? []) listen(value);
}

export async function watchMapArt<T>(id: string, channel: Channel, update: (value: T | undefined) => void) {
  if (id !== tableId) throw new Error("Unexpected fixture table");
  const subscribers = listeners.get(channel) ?? new Set();
  listeners.set(channel, subscribers);
  const listen = (value: unknown) => update(value as T | undefined);
  subscribers.add(listen);
  listen(snapshots.get(channel));
  return () => { subscribers.delete(listen); };
}

export async function requestMapArt(id: string, input: File | MapArtCommand | string) {
  if (id !== tableId || input !== image.id) throw new Error("Unsupported synthetic art request");
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="140"><rect width="200" height="140" fill="#253848"/><path d="M0 0 200 140M0 140 200 0" stroke="#42738d" stroke-width="4"/></svg>';
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml" } });
}
