import { imageFrame, parseMapArtCommand, strokeFrame, type MapArtCommand,
  type MapArtImage, type MapArtStroke, type MapArtText } from "@/lib/tabletop-map-art";
import type { DragProjection } from "@/lib/tabletop-drag";

export const tableId = "mesa-regression";
const image: MapArtImage = { id: "parchment", width: 200, height: 140, revision: 0,
  placement: { x: 0, y: 0, width: 4 } };
const stroke: MapArtStroke = { id: "ink", revision: 0, brush: { color: "#F2AD41", width: 5 },
  points: [{ x: 0, y: 2 }, { x: 4, y: 2 }, { x: 5, y: 3 }] };
const text: MapArtText = { id: "caption", text: "Synthetic caption", revision: 0, anchor: { x: 1, y: -1 } };

export type FixtureArtDelivery =
  | { channel: "image"; value: { images: MapArtImage[] } }
  | { channel: "drawing"; value: { strokes: MapArtStroke[] } }
  | { channel: "text"; value: { texts: MapArtText[] } };
type Channel = "pointer" | "image" | "drawing" | "text" | "drag";
const listeners = new Map<Channel, Set<(value: unknown) => void>>();
const snapshots = new Map<Channel, unknown>([
  ["image", { images: [image] }],
  ["drawing", { strokes: [stroke] }],
  ["text", { texts: [text] }],
]);

const stored = { image, stroke, text };
type PlacementCommand = Extract<MapArtCommand, { type: "place-object" }>;
let writePlacement: ((input: PlacementCommand) => Promise<Response>) | undefined;

export function observePlacement(handler: (input: PlacementCommand) => Promise<Response>) {
  writePlacement = handler;
}

export function artAnchor(kind: string, id: string) {
  if (kind === "image" && id === image.id) return { ...imageFrame(stored.image), revision: stored.image.revision ?? 0 };
  if (kind === "stroke" && id === stroke.id) return { ...strokeFrame(stored.stroke), revision: stored.stroke.revision ?? 0 };
  if (kind === "text" && id === text.id) return { ...stored.text.anchor, revision: stored.text.revision ?? 0 };
}

export function placeFixtureArt({ target, placement }: PlacementCommand): FixtureArtDelivery {
  const anchor = artAnchor(target.kind, target.id);
  if (!anchor || anchor.revision !== target.revision) throw Error("Fixture rejected stale artwork (409)");
  const revision = anchor.revision + 1;
  switch (target.kind) {
    case "image":
      stored.image = { ...stored.image, placement, revision };
      return { channel: "image", value: { images: [stored.image] } };
    case "stroke":
      stored.stroke = { ...stored.stroke, placement, revision };
      return { channel: "drawing", value: { strokes: [stored.stroke] } };
    case "text":
      stored.text = { ...stored.text, anchor: { x: placement.x, y: placement.y }, revision };
      return { channel: "text", value: { texts: [stored.text] } };
  }
}

export function publishFixtureArt({ channel, value }: FixtureArtDelivery) {
  snapshots.set(channel, value);
  for (const listen of listeners.get(channel) ?? []) listen(value);
}

export function restoreFixtureArt(update: FixtureArtDelivery) {
  if (update.channel === "image") stored.image = update.value.images[0];
  else if (update.channel === "drawing") stored.stroke = update.value.strokes[0];
  else stored.text = update.value.texts[0];
  publishFixtureArt(update);
}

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
  if (id !== tableId) throw new Error("Unexpected synthetic table");
  if (typeof input !== "string" && !(input instanceof File)) {
    const command = parseMapArtCommand(input);
    if (command?.type === "place-object" && writePlacement) return writePlacement(command);
  }
  if (input !== image.id) throw new Error("Unsupported synthetic art request");
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="140"><rect width="200" height="140" fill="#253848"/><path d="M0 0 200 140M0 140 200 0" stroke="#42738d" stroke-width="4"/></svg>';
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml" } });
}
