"use client";
import { createContext, useEffect, useState } from "react";
import { watchMapArt } from "@/lib/tabletop-map-art-client";
import { dragDropLifetimeMs, updateDragProjection, type DragPreview, type DragProjection } from "@/lib/tabletop-drag";

const empty: readonly DragPreview[] = [];
export const TabletopArtDragContext = createContext<{ enabled: boolean; previews: readonly DragPreview[] } | undefined>(undefined);

export function useTabletopDragPreview(tableId: string, enabled: boolean): readonly DragPreview[] {
  const [current, setCurrent] = useState<{ tableId: string; values: readonly DragPreview[] }>();
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let stop: (() => void) | undefined;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    let projection: DragProjection = { version: 0, settling: [] };
    const accept = (value?: DragProjection) => {
      if (!active) return;
      clearTimeout(expiry);
      const now = Date.now();
      projection = updateDragProjection(projection, value, now);
      const values = projection.head ? [projection.head, ...projection.settling] : projection.settling;
      setCurrent({ tableId, values });
      if (values.length) {
        const delay = Math.min(dragDropLifetimeMs, ...values.map((entry) => entry.expiresAt - now));
        expiry = setTimeout(() => accept(projection), delay);
      }
    };
    const fail = () => {
      projection = { version: 0, settling: [] };
      accept(undefined);
    };
    void watchMapArt<DragProjection>(tableId, "drag", accept, fail)
      .then((unsubscribe) => { if (active) stop = unsubscribe; else unsubscribe(); })
      .catch(fail);
    return () => { active = false; clearTimeout(expiry); stop?.(); };
  }, [tableId, enabled]);
  return enabled && current?.tableId === tableId ? current.values : empty;
}
