"use client";
import { getAuth } from "firebase/auth";
import {
  dragHeartbeatIntervalMs, dragPublishIntervalMs,
  type DragMessage, type DragTarget,
} from "./tabletop-drag";
import type { MapArtPoint } from "./tabletop-map-art";

async function publish(tableId: string, message: DragMessage): Promise<boolean> {
  const token = await getAuth().currentUser?.getIdToken();
  if (!token) return false;
  const response = await fetch("/api/encounters/" + encodeURIComponent(tableId) + "/drag-preview", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(1200),
  });
  return response.ok;
}

export interface TabletopDragPublisher {
  gesture: string;
  move(position: MapArtPoint): void;
  drop(position: MapArtPoint): Promise<void>;
  cancel(): void;
}

/** Each gesture serializes its own requests and sends only the most recent position. */
export function createTabletopDragPublisher(
  tableId: string,
  target: DragTarget,
  transmit = publish,
): TabletopDragPublisher {
  const gesture = crypto.randomUUID();
  let sequence = 0;
  let latest: MapArtPoint | undefined;
  let last: MapArtPoint | undefined;
  let sentAt = 0;
  let busy: Promise<void> = Promise.resolve();
  let running = false;
  let failed = false;
  let dropped = false;
  let canceled = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  const stop = () => {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
  };

  function send(type: "move" | "drop", position: MapArtPoint) {
    if (failed || canceled) return Promise.resolve();
    const msg: DragMessage = { type, gesture, target, sequence: sequence++, position };
    sentAt = Date.now();
    last = position;
    running = true;
    busy = transmit(tableId, msg).then((ok) => { if (!ok) failed = true; })
      .catch(() => { failed = true; })
      .finally(() => { running = false; if (failed) stop(); });
    return busy;
  }

  function tick() {
    if (!latest || failed || running || dropped || canceled) return;
    const elapsed = Date.now() - sentAt;
    const same = last?.x === latest.x && last.y === latest.y;
    if (last && elapsed < (same ? dragHeartbeatIntervalMs : dragPublishIntervalMs)) return;
    void send("move", latest);
  }

  return {
    gesture,
    move(position) {
      if (dropped || canceled || failed) return;
      latest = position;
      timer ??= setInterval(tick, dragPublishIntervalMs);
      tick();
    },
    async drop(position) {
      if (dropped || canceled) return;
      dropped = true;
      stop();
      await busy;
      await send("drop", position);
    },
    cancel() {
      if (canceled) return;
      canceled = true;
      stop();
      if (sequence === 0) return;
      void busy.then(() => transmit(tableId, { type: "cancel", gesture, target, sequence: sequence++ }))
        .catch(() => { /* The public preview expires independently if cancel cannot be delivered. */ });
    },
  };
}
