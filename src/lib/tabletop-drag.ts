import { parseMapArtPoint, type MapArtPoint } from "./tabletop-map-art";
import type { TabletopLayerObject } from "@/modules/encounter-state/domain/tabletop-layer-order";

export const dragPublishIntervalMs = 160;
export const dragHeartbeatIntervalMs = 1000;
export const dragPreviewLifetimeMs = 3000;
export const dragDropLifetimeMs = 12_000;

export type DragTarget = TabletopLayerObject & { revision: number };
type DragIdentity = { gesture: string; sequence: number; target: DragTarget };
export type DragMessage = DragIdentity & (
  | { type: "move" | "drop"; position: MapArtPoint }
  | { type: "cancel" }
  | { type: "confirm" }
);
export type DragPreview = DragIdentity & {
  position: MapArtPoint;
  expiresAt: number;
  phase: "move" | "drop";
};
export type DragLease = DragIdentity & {
  owner: string;
  phase: "move" | "drop" | "cancel" | "confirm";
  expiresAt: number;
  publishedAt: number;
};
export type ConfirmedDrag = DragPreview & { phase: "drop"; confirmedRevision: number };
export type DragProjection = { version: number; head?: DragPreview; settling: readonly ConfirmedDrag[] };
export type DragLeaseChange =
  | { status: "publish"; lease: DragLease; preview: DragPreview }
  | { status: "clear"; lease: DragLease }
  | { status: "confirm"; lease: DragLease }
  | { status: "conflict" }
  | { status: "throttled" };

export function isCanvasArtTarget(target: Pick<DragTarget, "kind">): boolean {
  return target.kind === "image" || target.kind === "stroke" || target.kind === "text";
}

function validSequence(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value < Number.MAX_SAFE_INTEGER;
}

function parseTarget(value: unknown): DragTarget | null {
  if (!value || typeof value !== "object") return null;
  const { kind, id, revision } = value as Partial<DragTarget>;
  if (kind !== "participant" && kind !== "remote-vehicle" && kind !== "marker" &&
      kind !== "image" && kind !== "stroke" && kind !== "text") return null;
  if (typeof id !== "string" || id.length < 1 || id.length > 256 || id.trim() !== id ||
      Array.from(id).some((character) => character.charCodeAt(0) < 32) || !validSequence(revision)) return null;
  return { kind, id, revision };
}

function parsePosition(value: unknown, target: DragTarget): MapArtPoint | null {
  if (isCanvasArtTarget(target)) return parseMapArtPoint(value);
  if (!value || typeof value !== "object") return null;
  const { x, y } = value as Partial<MapArtPoint>;
  return typeof x === "number" && Number.isSafeInteger(x) && typeof y === "number" && Number.isSafeInteger(y)
    ? { x, y } : null;
}

export function parseDragMessage(value: unknown): DragMessage | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const { gesture, sequence, type } = raw;
  const target = parseTarget(raw.target);
  if (typeof gesture !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(gesture) ||
      !validSequence(sequence) || !target) return null;
  if (type === "cancel" || type === "confirm") return { type, gesture, sequence, target };
  if (type !== "move" && type !== "drop") return null;
  const position = parsePosition(raw.position, target);
  return position ? { type, gesture, sequence, target, position } : null;
}

export function sameDragTarget(a: DragTarget, b: DragTarget): boolean {
  return a.kind === b.kind && a.id === b.id && a.revision === b.revision;
}

/** Never paint a preview over a different object revision, even when delivered late. */
export function liveDragPosition(preview: DragPreview | undefined, target: DragTarget, now: number): MapArtPoint | undefined {
  return preview && preview.expiresAt > now && sameDragTarget(preview.target, target) ? preview.position : undefined;
}

/** Only an explicit confirmation can outlive the active head. */
export function updateDragProjection(previous: DragProjection, incoming: DragProjection | undefined, now: number): DragProjection {
  const latest = incoming && incoming.version >= previous.version ? incoming : previous;
  const head = incoming ? latest.head : undefined;
  return {
    version: latest.version,
    head: head && head.expiresAt > now ? head : undefined,
    settling: latest.settling.filter((entry) => entry.expiresAt > now && entry.confirmedRevision > entry.target.revision),
  };
}

/** A single live lease bounds write pressure and prevents concurrent projections of the same board. */
export function changeDragLease(
  existing: DragLease | undefined,
  input: DragMessage,
  owner: string,
  now: number,
): DragLeaseChange {
  const active = existing && existing.expiresAt > now ? existing : undefined;
  const terminal = active?.phase === "cancel" || active?.phase === "confirm";
  const matches = active && active.owner === owner && active.gesture === input.gesture &&
    sameDragTarget(active.target, input.target);
  if (active && !terminal && !matches) return { status: "conflict" };
  if (matches && (input.sequence <= active.sequence || terminal ||
      (active.phase === "drop" && input.type !== "cancel" && input.type !== "confirm"))) return { status: "conflict" };
  if (input.type === "confirm" && (!matches || active.phase !== "drop")) return { status: "conflict" };
  if (!matches && (input.type === "cancel" || input.sequence !== 0)) return { status: "conflict" };
  if (matches && input.type === "move" && now - active.publishedAt < dragPublishIntervalMs - 20) return { status: "throttled" };
  const identity = { gesture: input.gesture, sequence: input.sequence, target: input.target };
  const expiresAt = now + (input.type === "drop" ? dragDropLifetimeMs : dragPreviewLifetimeMs);
  const lease = { ...identity, owner, phase: input.type, expiresAt, publishedAt: now };
  if (input.type === "cancel") return { status: "clear", lease };
  if (input.type === "confirm") return { status: "confirm", lease };
  return { status: "publish", lease, preview: { ...identity, position: input.position, phase: input.type, expiresAt } };
}
