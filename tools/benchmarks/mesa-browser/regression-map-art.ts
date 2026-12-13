import { equalTabletopLabelStyle } from "@/lib/tabletop-text-style";
import { imageFrame, parseMapArtCommand, strokeFrame, type MapArtCommand,
  type MapArtImage, type MapArtStroke, type MapArtText } from "@/lib/tabletop-map-art";
import type { DragProjection } from "@/lib/tabletop-drag";

export const tableId = new URLSearchParams(location.search).get("prefsTable") === "alternate"
  ? "mesa-regression-alternate" : "mesa-regression";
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
const cacheListeners = new Set<() => void>();
const snapshots = new Map<Channel, unknown>([
  ["image", { images: [image] }],
  ["drawing", { strokes: [stroke] }],
  ["text", { texts: [text] }],
]);

const stored = { image };
let strokes = [stroke];
let texts = [text];
type StrokeCommand = Extract<MapArtCommand, { type: "stroke" }>;
let writeStroke: ((input: StrokeCommand, signal?: AbortSignal) => Promise<Response>) | undefined;

export function setResizeFixtureStroke(shape: string, width: number) {
  const geometry = {
    horizontal: [[0, 0], [1, 0], [2, 0]],
    vertical: [[0, 0], [0, 1], [0, 2]],
    diagonal: [[0, 0], [1, 0.7], [2, 1.4]],
    closed: [[0, 0], [2, 0], [2, 1.4], [0, 1.4], [0, 0]],
    oversized: [[-8, -8], [2, 2], [15, 15]],
    point: [[0, 0], [0, 0]],
  } as const;
  const points = Object.hasOwn(geometry, shape) ? geometry[shape as keyof typeof geometry] : undefined;
  if (!points || ![1, 12].includes(width)) throw Error("Invalid synthetic stroke specimen");
  strokes = [{ id: "ink", points: points.map(([x, y]) => ({ x: x - 1.5, y: y - 1.5 })),
    brush: { width, color: "#fbbf24" }, revision: 0 }];
  publishFixtureArt({ channel: "drawing", value: { strokes } });
}

export function observeStroke(handler: (input: StrokeCommand, signal?: AbortSignal) => Promise<Response>) {
  writeStroke = handler;
}

export function addFixtureStroke({ stroke }: StrokeCommand): FixtureArtDelivery {
  if (!strokes.some(({ id }) => id === stroke.id)) strokes = [...strokes, { ...stroke, revision: 0 }];
  return { channel: "drawing", value: { strokes } };
}

type TextCommand = Extract<MapArtCommand, { type: "create-text" | "edit-text" }>;
let writeText: ((input: TextCommand) => Promise<Response>) | undefined;

export function observeText(handler: (input: TextCommand) => Promise<Response>) {
  writeText = handler;
}

export function changeFixtureText(input: TextCommand): FixtureArtDelivery {
  if (input.type === "create-text") {
    const existing = texts.find(({ id }) => id === input.id);
    if (existing && (existing.text !== input.text || existing.anchor.x !== input.anchor.x ||
      existing.anchor.y !== input.anchor.y || !equalTabletopLabelStyle(existing.style, input.style))) {
      throw Error("O texto já foi salvo com outro conteúdo. Copie seu rascunho e edite o texto no mapa.");
    }
    if (!existing) texts = [...texts, { id: input.id, text: input.text, anchor: input.anchor, revision: 0, ...(input.style ? { style: input.style } : {}), ...(input.presentation ? { presentation: input.presentation } : {}) }];
  } else {
    const target = texts.find(({ id }) => id === input.target.id);
    if (!target || (target.revision ?? 0) !== input.target.revision) throw Error("O texto mudou (409).");
    texts = texts.map((entry) => entry === target ? { ...target, text: input.text, revision: input.target.revision + 1, ...(input.style ? { style: input.style } : {}) } : entry);
  }
  return { channel: "text", value: { texts } };
}
type PlacementCommand = Extract<MapArtCommand, { type: "place-object" }>;
let writePlacement: ((input: PlacementCommand) => Promise<Response>) | undefined;

export function observePlacement(handler: (input: PlacementCommand) => Promise<Response>) {
  writePlacement = handler;
}

export function artAnchor(kind: string, id: string) {
  if (kind === "image" && id === image.id) return { ...imageFrame(stored.image), revision: stored.image.revision ?? 0 };
  const line = kind === "stroke" ? strokes.find((candidate) => candidate.id === id) : undefined;
  if (line) return { ...strokeFrame(line), revision: line.revision ?? 0 };
  const entry = kind === "text" ? texts.find((candidate) => candidate.id === id) : undefined;
  if (entry) return { ...entry.anchor, revision: entry.revision ?? 0 };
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
      strokes = strokes.map((entry) => entry.id === target.id ? { ...entry, placement, revision } : entry);
      return { channel: "drawing", value: { strokes } };
    case "text":
      texts = texts.map((entry) => entry.id === target.id ? { ...entry, anchor: { x: placement.x, y: placement.y }, revision } : entry);
      return { channel: "text", value: { texts } };
  }
}

export function publishFixtureArt({ channel, value }: FixtureArtDelivery) {
  snapshots.set(channel, value);
  for (const listen of listeners.get(channel) ?? []) listen(value);
}

export function restoreFixtureArt(update: FixtureArtDelivery) {
  if (update.channel === "image") stored.image = update.value.images[0];
  else if (update.channel === "drawing") strokes = update.value.strokes;
  else texts = update.value.texts;
  publishFixtureArt(update);
}

export function publishDrag(value: DragProjection) {
  snapshots.set("drag", value);
  for (const listen of listeners.get("drag") ?? []) listen(value);
}

export function disconnectFixtureText() {
  for (const listen of cacheListeners) listen();
}

const textFailures = new Set<(error: unknown) => void>();

export function rejectFixtureText() {
  for (const fail of textFailures) fail({ code: "permission-denied" });
}

export function reconnectFixtureText() {
  for (const listen of listeners.get("text") ?? []) listen(snapshots.get("text"));
}

export async function watchMapArt<T>(id: string, channel: Channel, update: (value: T | undefined) => void,
  fail?: (error: unknown) => void, cacheOnly?: () => void) {
  if (id !== tableId) throw new Error("Unexpected fixture table");
  const subscribers = listeners.get(channel) ?? new Set();
  listeners.set(channel, subscribers);
  const listen = (value: unknown) => update(value as T | undefined);
  subscribers.add(listen);
  if (channel === "text" && cacheOnly) cacheListeners.add(cacheOnly);
  if (channel === "text" && fail) textFailures.add(fail);
  listen(snapshots.get(channel));
  return () => { subscribers.delete(listen); if (cacheOnly) cacheListeners.delete(cacheOnly); if (fail) textFailures.delete(fail); };
}

export async function requestMapArt(id: string, input: File | MapArtCommand | string, signal?: AbortSignal) {
  if (id !== tableId) throw new Error("Unexpected synthetic table");
  if (typeof input !== "string" && !(input instanceof File)) {
    const command = parseMapArtCommand(input);
    if (command?.type === "place-object" && writePlacement) return writePlacement(command);
    if (command?.type === "stroke" && writeStroke) return writeStroke(command, signal);
    if ((command?.type === "create-text" || command?.type === "edit-text") && writeText) return writeText(command);
  }
  if (input !== image.id) throw new Error("Unsupported synthetic art request");
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="140"><rect width="200" height="140" fill="#253848"/><path d="M0 0 200 140M0 140 200 0" stroke="#42738d" stroke-width="4"/></svg>';
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml" } });
}
