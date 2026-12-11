"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Layers2, MoveDown, MoveUp, Shield } from "lucide-react";
import { getAuth } from "firebase/auth";
import type { CardAction } from "@/components/ui/custom/card-actions-menu";
import { getTabletopLayerCommands, normalizeTabletopLayerOrder, type TabletopLayerCommand, type TabletopLayerObject } from "@/modules/encounter-state/domain/tabletop-layer-order";

type LayerSnapshot = { version: number; order: readonly TabletopLayerObject[]; expected?: string };
type Layers = {
  index: (target: TabletopLayerObject) => number | undefined;
  actions: (target: TabletopLayerObject) => CardAction | undefined;
  overlay: HTMLDivElement | null;
  gridRank: number;
};
const LayerContext = createContext<Layers | undefined>(undefined);
const identity = ({ kind, id }: TabletopLayerObject) => kind + ":" + id;
const options = {
  forward: { label: "Subir uma camada", icon: ArrowUp },
  backward: { label: "Descer uma camada", icon: ArrowDown },
  "to-front": { label: "Trazer para frente", icon: MoveUp },
  "to-back": { label: "Enviar para trás", icon: MoveDown },
} satisfies Record<TabletopLayerCommand, Pick<CardAction, "label" | "icon">>;

async function readLayerSnapshot(tableId: string, mutation?: { target: TabletopLayerObject; command: TabletopLayerCommand; expected: string }, signal?: AbortSignal): Promise<LayerSnapshot> {
  const token = await getAuth().currentUser?.getIdToken();
  if (!token) throw new Error("Sessão inválida.");
  const response = await fetch("/api/encounters/" + encodeURIComponent(tableId) + "/layer-order", {
    method: mutation ? "POST" : "GET", signal, cache: "no-store",
    headers: { Authorization: "Bearer " + token, ...(mutation ? { "Content-Type": "application/json" } : {}) },
    body: mutation ? JSON.stringify(mutation) : undefined,
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message ?? "Não foi possível obter a ordem da mesa.");
  }
  return response.json();
}

export function TabletopLayerScope({ children, tableId, version, inventory, isGm, overlay }: {
  children: ReactNode; tableId: string; version: number; inventory: readonly TabletopLayerObject[];
  isGm: boolean; overlay: HTMLDivElement | null;
}) {
  const [snapshot, setSnapshot] = useState<{ tableId: string; data: LayerSnapshot }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const accept = useCallback((data: LayerSnapshot) => {
    setSnapshot((previous) => previous?.tableId === tableId && previous.data.version > data.version
      ? previous : { tableId, data });
  }, [tableId]);
  useEffect(() => {
    const abort = new AbortController();
    void readLayerSnapshot(tableId, undefined, abort.signal).then(
      (data) => { if (!abort.signal.aborted) accept(data); },
      () => { /* Preserve compatible fallback or last good order on a transient read failure. */ },
    );
    return () => abort.abort();
  }, [tableId, version, retry, inventory, accept]);

  const current = snapshot?.tableId === tableId ? snapshot.data : undefined;
  const order = useMemo(() => normalizeTabletopLayerOrder(inventory, current?.order), [inventory, current]);
  const ranks = useMemo(() => new Map(order.map((entry, index) => [identity(entry), (index + 1) * 2])), [order]);
  const firstForeground = order.findIndex(({ kind }) => kind !== "image");
  const gridRank = 1 + 2 * (firstForeground < 0 ? order.length : firstForeground);
  const move = useCallback(async (target: TabletopLayerObject, command: TabletopLayerCommand) => {
    if (!isGm || busy || !current?.expected) return;
    setBusy(true);
    setError("");
    try { accept(await readLayerSnapshot(tableId, { target, command, expected: current.expected })); }
    catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível mudar a ordem.");
      setRetry((value) => value + 1);
    } finally { setBusy(false); }
  }, [accept, busy, current, isGm, tableId]);

  const value = useMemo(() => ({
    index: (target: TabletopLayerObject) => ranks.get(identity(target)),
    actions(target: TabletopLayerObject): CardAction | undefined {
      if (!isGm || !current?.expected) return;
      const commands = getTabletopLayerCommands(order, target);
      if (!commands.length) return;
      return {
        id: "layer-order", label: "Camadas", badge: "Só GM", icon: Layers2, separatorBefore: true,
        submenu: commands.map((command) => ({ id: "layer-" + command, ...options[command], disabled: busy,
          onSelect: () => void move(target, command) })),
      };
    },
    overlay, gridRank,
  }), [busy, current, gridRank, isGm, move, order, overlay, ranks]);

  return <LayerContext.Provider value={value}>
    {children}
    {error && <p role="alert" className="pointer-events-none absolute bottom-24 left-3 z-40 max-w-[70%] rounded-md border bg-background p-2 text-xs">{error}</p>}
  </LayerContext.Provider>;
}

export function useTabletopLayer() { return useContext(LayerContext); }


export function withTabletopLayerAction(actions: CardAction[], layer: CardAction | undefined): CardAction[] {
  if (!layer) return actions;
  if (actions.some(({ id }) => id === "gm-tools"))
    return actions.map((action) => action.id === "gm-tools"
      ? { ...action, submenu: [...(action.submenu ?? []), layer] } : action);
  return [...actions, { id: "gm-tools", label: "Mestre", badge: "Só GM", icon: Shield, submenu: [layer] }];
}


export function TabletopLayerPlane({ target, style, ...props }: ComponentProps<"div"> & { target: TabletopLayerObject }) {
  const rank = useTabletopLayer()?.index(target);
  return <div {...props} style={rank === undefined ? style : { ...style, zIndex: rank }} />;
}


/** The grid sits over backdrops but is neither a selectable layer nor an input surface. */
export function TabletopLayerGrid({ style }: { style: ComponentProps<"div">["style"] }) {
  const gridRank = useTabletopLayer()?.gridRank;
  return gridRank === undefined ? null : <div aria-hidden="true" data-map-grid-lines="true"
    className="pointer-events-none absolute inset-0" style={{ ...style, zIndex: gridRank }} />;
}
