"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { MapArtTextManifest } from "@/lib/tabletop-map-art";
import { watchMapArt } from "@/lib/tabletop-map-art-client";

type Scope = { tableId: string; viewerId: string };
type State = {
  scope: Scope;
  data?: MapArtTextManifest;
  status: "loading" | "ready" | "stale" | "unavailable" | "denied";
};

const transientErrors = new Set(["unavailable", "deadline-exceeded", "aborted"]);
const firstSnapshotTimeoutMs = 12_000;

export function useTabletopTextManifest(tableId: string, viewerId: string, enabled: boolean) {
  const scope = useMemo(() => enabled && viewerId ? { tableId, viewerId } : undefined, [enabled, tableId, viewerId]);
  const [state, setState] = useState<State>();
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!scope) return;
    let live = true;
    let stop: (() => void) | undefined;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const accept = (data: MapArtTextManifest | undefined) => {
      if (!live) return;
      clearTimeout(deadline);
      setState({ scope, data: data ?? { texts: [] }, status: "ready" });
    };
    const fail = (error: unknown) => {
      if (!live) return;
      clearTimeout(deadline);
      const code = typeof error === "object" && error !== null && "code" in error
        ? String(error.code).replace(/^firestore\//, "") : "";
      const denied = code === "permission-denied" || code === "unauthenticated";
      setState((old) => {
        const data = old?.scope === scope && transientErrors.has(code) ? old.data : undefined;
        return { scope, data, status: denied ? "denied" : data ? "stale" : "unavailable" };
      });
    };
    const cacheOnly = () => {
      if (!live) return;
      setState((old) => old?.scope === scope && old.status === "ready" ? { ...old, status: "stale" } : old);
    };
    deadline = setTimeout(() => fail({ code: "deadline-exceeded" }), firstSnapshotTimeoutMs);
    void watchMapArt<MapArtTextManifest>(tableId, "text", accept, fail, cacheOnly).then((unsubscribe) => {
      if (live) stop = unsubscribe;
      else unsubscribe();
    }).catch(fail);
    return () => { live = false; clearTimeout(deadline); stop?.(); };
  }, [attempt, scope, tableId]);

  const current = state?.scope === scope ? state : undefined;
  return { data: current?.data, status: current?.status ?? "loading", retry };
}
