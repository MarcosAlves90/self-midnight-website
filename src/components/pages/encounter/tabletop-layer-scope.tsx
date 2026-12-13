"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Layers2, MoveDown, MoveUp, Shield } from "lucide-react";
import { getAuth } from "firebase/auth";
import type { CardAction } from "@/components/ui/custom/card-actions-menu";
import { getTabletopLayerCommands, normalizeTabletopLayerOrder, reorderTabletopLayer, type TabletopLayerCommand, type TabletopLayerObject, type TabletopLayerOrder } from "@/modules/encounter-state/domain/tabletop-layer-order";

import styles from "./encounter-tabletop.module.css";

type LayerSnapshot = { version: number; order: readonly TabletopLayerObject[]; expected?: string };
type PendingLayerMove = {
  tableId: string;
  baseVersion: number;
  expected: string;
  requestId: number;
  abort: AbortController;
  order: TabletopLayerOrder;
};
type Layers = {
  /** Back-to-front viewer projection shared by the canvas and any layer list. */
  order: TabletopLayerOrder;
  listStatus: "loading" | "ready" | "stale" | "unavailable";
  refresh: () => void;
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
  const [snapshot, setSnapshot] = useState<{ tableId: string; data: LayerSnapshot; requestId: number }>();
  const [pending, setPending] = useState<PendingLayerMove>();
  const [error, setError] = useState<{ tableId: string; message: string }>();
  const [retry, setRetry] = useState(0);
  const [fence, setFence] = useState<{ tableId: string; requestId: number }>();
  const [readFailure, setReadFailure] = useState<{ tableId: string; requestId: number }>();
  const refresh = useCallback(() => {
    setReadFailure(undefined);
    setRetry((value) => value + 1);
  }, []);
  const sequence = useRef(0);
  const submission = useRef<PendingLayerMove | undefined>(undefined);
  const accept = useCallback((data: LayerSnapshot, requestId: number) => {
    setSnapshot((previous) => {
      if (previous?.tableId === tableId && (previous.data.version > data.version ||
          (previous.data.version === data.version && previous.requestId > requestId))) return previous;
      return { tableId, data, requestId };
    });
  }, [tableId]);
  useEffect(() => {
    const abort = new AbortController();
    const requestId = ++sequence.current;
    void readLayerSnapshot(tableId, undefined, abort.signal).then(
      (data) => { if (!abort.signal.aborted) accept(data, requestId); },
      () => { if (!abort.signal.aborted) setReadFailure({ tableId, requestId }); },
    );
    return () => abort.abort();
  }, [tableId, version, retry, inventory, isGm, accept]);

  useEffect(() => {
    const abandon = () => {
      const active = submission.current;
      if (active?.tableId !== tableId) return;
      submission.current = undefined;
      active.abort.abort();
      setPending(undefined);
      setFence({ tableId, requestId: sequence.current + 1 });
      setError({ tableId, message: "Conexão interrompida. A ordem será atualizada ao reconectar." });
    };
    window.addEventListener("online", refresh);
    window.addEventListener("offline", abandon);
    return () => {
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", abandon);
      const active = submission.current;
      if (active?.tableId === tableId) {
        submission.current = undefined;
        active.abort.abort();
      }
    };
  }, [refresh, tableId]);

  const current = snapshot?.tableId === tableId ? snapshot.data : undefined;
  const committed = useMemo(() => normalizeTabletopLayerOrder(inventory, current?.order), [inventory, current]);
  const busy = pending?.tableId === tableId;
  // Never replay a relative reorder on a newer snapshot: a competing GM may
  // already have moved the same piece. Normalize against live inventory so a
  // deletion is visible even when the write is still outstanding.
  const optimistic = busy && isGm && current?.version === pending.baseVersion && current.expected === pending.expected
    ? pending.order : undefined;
  const order = useMemo(() => optimistic ? normalizeTabletopLayerOrder(inventory, optimistic) : committed,
    [inventory, optimistic, committed]);
  const ranks = useMemo(() => new Map(order.map((entry, index) => [identity(entry), (index + 1) * 2])), [order]);
  const firstForeground = order.findIndex(({ kind }) => kind !== "image");
  const gridRank = 1 + 2 * (firstForeground < 0 ? order.length : firstForeground);
  // After an ambiguous result, do not submit another write with the old
  // expected token while the recovery read is still fetching.
  const fresh = fence?.tableId !== tableId || (snapshot?.tableId === tableId && snapshot.requestId >= fence.requestId);
  const expected = fresh && current && current.version >= version ? current.expected : undefined;
  const canRetry = readFailure?.tableId === tableId && (!current || !fresh || current.version < version) &&
    (snapshot?.tableId !== tableId || snapshot.requestId < readFailure.requestId);
  const listStatus = canRetry ? (current ? "stale" : "unavailable") : (current ? "ready" : "loading");
  const notice = canRetry ? "Não foi possível consultar a ordem atual." : error?.tableId === tableId ? error.message : undefined;
  const move = useCallback(async (target: TabletopLayerObject, command: TabletopLayerCommand) => {
    if (!isGm || submission.current || !current || !expected) return;
    const result = reorderTabletopLayer(committed, target, command);
    if (result.status !== "changed") return;
    const active: PendingLayerMove = { tableId, baseVersion: current.version, expected, requestId: ++sequence.current,
      abort: new AbortController(), order: result.order };
    // A state update does not guard two clicks in the same browser turn.
    submission.current = active;
    setPending(active);
    setError(undefined);
    try {
      const data = await readLayerSnapshot(tableId, { target, command, expected }, active.abort.signal);
      if (submission.current === active) accept(data, active.requestId);
    } catch (cause) {
      if (submission.current !== active) return;
      setFence({ tableId, requestId: sequence.current + 1 });
      const message = cause instanceof TypeError ? "Não foi possível confirmar a ordem. Verifique a conexão."
        : cause instanceof Error ? cause.message : "Não foi possível mudar a ordem.";
      setError({ tableId, message });
      refresh();
    } finally {
      if (submission.current === active) {
        submission.current = undefined;
        setPending(undefined);
      }
    }
  }, [accept, committed, current, expected, isGm, refresh, tableId]);

  const value = useMemo<Layers>(() => ({
    order, listStatus, refresh,
    index: (target: TabletopLayerObject) => ranks.get(identity(target)),
    actions(target: TabletopLayerObject): CardAction | undefined {
      if (!isGm || !expected) return;
      const commands = getTabletopLayerCommands(order, target);
      if (!commands.length) return;
      return {
        id: "layer-order", label: "Camadas", badge: "Só GM", icon: Layers2, separatorBefore: true,
        submenu: commands.map((command) => ({ id: "layer-" + command, ...options[command], disabled: busy,
          onSelect: () => void move(target, command) })),
      };
    },
    overlay, gridRank,
  }), [busy, expected, gridRank, isGm, listStatus, move, order, overlay, ranks, refresh]);

  return <LayerContext.Provider value={value}>
    {children}
    {busy && <span hidden data-tabletop-write-pending="" />}
    {notice && <div className={styles.sceneNotice + " pointer-events-none z-40 rounded-md border bg-background p-2 text-xs"}>
      <p role="alert">{notice}</p>
      {canRetry && <button type="button" data-map-control="true" onClick={refresh}
        className="pointer-events-auto mt-1 min-h-11 rounded-md px-2 font-semibold underline focus-visible:outline-2 focus-visible:outline-primary">
        Tentar novamente
      </button>}
    </div>}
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
