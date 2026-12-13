"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, LockKeyhole, LockKeyholeOpen, Move, Shield, Trash2 } from "lucide-react";
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { ActionMenuItems, CardActionsButton, CardActionsMenu, type CardAction } from "@/components/ui/custom/card-actions-menu";

export function CanvasPositionLockCue({ className = "" }: { className?: string }) {
  return <span role="img" aria-label="Posição travada" title="Posição travada"
    className={"pointer-events-none inline-grid size-5 shrink-0 place-items-center rounded-sm border border-border bg-background text-foreground " + className}>
    <LockKeyhole className="size-3" aria-hidden="true" />
  </span>;
}

export type CanvasObjectPosition = { x: number; y: number };
export type CanvasMoveAdapter = {
  position: CanvasObjectPosition;
  step: number;
  version: number;
  restoreFocus?: () => void;
  commit: (position: CanvasObjectPosition, version: number) => Promise<void>;
};
export type CanvasObjectActions = {
  remove?: () => void;
  busy?: boolean;
  positionLock?: { locked: boolean; toggle: () => void };
};

/** Use the token menu's presentation for all canvas management actions. */
export function canvasObjectActions(specific: CardAction[], { remove, busy, positionLock }: CanvasObjectActions = {}): CardAction[] {
  if (!remove && !positionLock) return specific.filter(({ id, submenu }) => id !== "gm-tools" || !!submenu?.length);
  const master = specific.find(({ id }) => id === "gm-tools");
  const management = [
    ...(positionLock ? [{ id: "toggle-position-lock", label: positionLock.locked ? "Destravar posição" : "Travar posição",
      badge: "Só GM", icon: positionLock.locked ? LockKeyholeOpen : LockKeyhole, disabled: busy, onSelect: positionLock.toggle }] : []),
    ...(remove ? [{ id: "remove-piece", label: "Remover da mesa", badge: "Só GM", icon: Trash2,
      destructive: true, separatorBefore: true, disabled: busy, onSelect: remove }] : []),
  ];
  return [
    ...specific.filter(({ id }) => id !== "gm-tools"),
    {
      id: "gm-tools", label: "Mestre", badge: "Só GM", icon: Shield, separatorBefore: true,
      ...master,
      submenu: [...management.filter(({ id }) => id !== "remove-piece"),
        ...(master?.submenu ?? []), ...management.filter(({ id }) => id === "remove-piece")],
    },
  ];
}

/** A cascading GM submenu cannot fit beside the root on a narrow viewport. */
export function compactCanvasObjectActions(actions: CardAction[]): CardAction[] {
  return actions.flatMap((group) => group.id === "gm-tools" && group.submenu?.length
    ? group.submenu.map((item, index) => ({
      ...item,
      badge: item.badge ?? group.badge,
      separatorBefore: item.separatorBefore || (index === 0 && group.separatorBefore),
    }))
    : [group]);
}

const COMPACT_CANVAS_MENU = "(max-width: 480px)";
const CanvasCompactMenu = createContext(false);
const CanvasObjectActionButtons = createContext(true);
export function useShowCanvasObjectActionButtons() { return useContext(CanvasObjectActionButtons); }
function subscribeToCompactCanvasMenu(listener: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const media = window.matchMedia(COMPACT_CANVAS_MENU);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
function isCompactCanvasMenu() {
  return typeof window.matchMedia === "function" && window.matchMedia(COMPACT_CANVAS_MENU).matches;
}
function useResponsiveCanvasActions(actions: CardAction[]) {
  const compact = useContext(CanvasCompactMenu);
  return useMemo(() => compact ? compactCanvasObjectActions(actions) : actions, [actions, compact]);
}
export function createCanvasMenuOwner() {
  let active: string | undefined;
  const listeners = new Set<() => void>();
  const update = (next: string | undefined) => {
    if (next === active) return;
    active = next;
    for (const notify of listeners) notify();
  };
  return {
    subscribe(notify: () => void) { listeners.add(notify); return () => { listeners.delete(notify); }; },
    get: () => active,
    open: (id: string) => update(id),
    close: (id: string) => { if (active === id) update(undefined); },
  };
}

const CanvasMenuOwner = createContext<ReturnType<typeof createCanvasMenuOwner> | undefined>(undefined);

export function CanvasObjectMenuScope({ children, tableId, showObjectActionButtons = true }: {
  children: ReactNode; tableId: string; showObjectActionButtons?: boolean;
}) {
  const owner = useMemo(() => ({ tableId, ...createCanvasMenuOwner() }), [tableId]);
  const compact = useSyncExternalStore(subscribeToCompactCanvasMenu, isCompactCanvasMenu, isClosed);
  return <CanvasMenuOwner.Provider value={owner}>
    <CanvasCompactMenu.Provider value={compact}>
      <CanvasObjectActionButtons.Provider value={showObjectActionButtons}>{children}</CanvasObjectActionButtons.Provider>
    </CanvasCompactMenu.Provider>
  </CanvasMenuOwner.Provider>;
}

const noSubscription = () => () => {};
const isClosed = () => false;
export function useCanvasObjectMenu() {
  const owner = useContext(CanvasMenuOwner);
  const id = useId();
  const [standaloneOpen, setStandaloneOpen] = useState(false);
  const active = useSyncExternalStore(owner?.subscribe ?? noSubscription, () => owner?.get() === id, isClosed);
  useEffect(() => () => owner?.close(id), [owner, id]);
  return {
    open: owner ? active : standaloneOpen,
    onOpenChange(open: boolean) {
      if (owner) { if (open) owner.open(id); else owner.close(id); }
      else setStandaloneOpen(open);
    },
    onCloseAutoFocus(event: Event) {
      const current = owner?.get();
      if (current && current !== id) event.preventDefault();
    },
  };
}

export function CanvasObjectMenu({ children, title, actions, onOpenChange, onCloseAutoFocus }: {
  children: ReactNode; title: string; actions: CardAction[]; onOpenChange?: (open: boolean) => void; onCloseAutoFocus?: (event: Event) => void;
}) {
  const menu = useCanvasObjectMenu();
  const responsiveActions = useResponsiveCanvasActions(actions);
  return <CardActionsMenu title={title} actions={responsiveActions} disabled={!responsiveActions.length} modal={false} {...menu}
    onOpenChange={(open) => { menu.onOpenChange(open); onOpenChange?.(open); }}
    onCloseAutoFocus={(event) => { menu.onCloseAutoFocus(event); onCloseAutoFocus?.(event); }}>{children}</CardActionsMenu>;
}

export function CanvasObjectActionsButton(props: ComponentProps<typeof CardActionsButton>) {
  const menu = useCanvasObjectMenu();
  const actions = useResponsiveCanvasActions(props.actions);
  return <CardActionsButton {...props} actions={actions} {...menu}
    onOpenChange={(open) => { menu.onOpenChange(open); props.onOpenChange?.(open); }}
    onCloseAutoFocus={(event) => { menu.onCloseAutoFocus(event); props.onCloseAutoFocus?.(event); }} />;
}

export function CanvasObjectMenuButton({ title, actions, onCloseAutoFocus }: { title: string; actions: CardAction[]; onCloseAutoFocus?: (event: Event) => void }) {
  return actions.length ? <CanvasObjectActionsButton menuTitle={title} ariaLabel={"Ações de " + title} actions={actions}
    className="size-11 opacity-100 sm:opacity-100" onCloseAutoFocus={onCloseAutoFocus} /> : null;
}

export function CanvasObjectMenuContents({ title, actions }: { title: string; actions: CardAction[] }) {
  return <ActionMenuItems title={title} actions={useResponsiveCanvasActions(actions)} kind="dropdown" />;
}

const moves = [
  { label: "Cima", icon: ArrowUp, dx: 0, dy: -1 },
  { label: "Esquerda", icon: ArrowLeft, dx: -1, dy: 0 },
  { label: "Baixo", icon: ArrowDown, dx: 0, dy: 1 },
  { label: "Direita", icon: ArrowRight, dx: 1, dy: 0 },
] as const;

export function CanvasObjectMoveDialog({ name, move, currentVersion, close, onRestoreFocus }: {
  name: string; move: CanvasMoveAdapter; currentVersion: number; close: () => void; onRestoreFocus?: () => void;
}) {
  const [offset, setOffset] = useState<CanvasObjectPosition>({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState<string>();
  const stale = move.version !== currentVersion;
  function nudge(dx: number, dy: number) {
    setOffset((old) => ({ x: old.x + dx, y: old.y + dy }));
  }
  async function save() {
    if (pending.current || stale || (!offset.x && !offset.y)) return;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await move.commit({ x: move.position.x + offset.x * move.step, y: move.position.y + offset.y * move.step }, move.version);
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível mover a peça.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) close(); }}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-auto" showCloseButton={!busy}
      onCloseAutoFocus={(event) => {
        const restore = onRestoreFocus ?? move.restoreFocus;
        if (restore) { event.preventDefault(); restore(); }
      }}
      onKeyDown={(event) => event.stopPropagation()}>
      <DialogTitle>Mover {name}</DialogTitle>
      <DialogDescription>Escolha a direção. A posição só muda ao confirmar.</DialogDescription>
      <div className="grid grid-cols-4 gap-1" role="group" aria-label="Direção">
        {moves.map(({ label, icon: Icon, dx, dy }) => <Button key={label} type="button"
          variant="outline" size="icon" className="size-11" aria-label={label} disabled={busy || stale}
          onClick={() => nudge(dx, dy)}><Icon aria-hidden="true" /></Button>)}
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {stale ? "A cena mudou. Abra o ajuste de posição novamente." : `Deslocamento proposto: ${offset.x} na horizontal, ${offset.y} na vertical.`}
      </p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancelar</Button>
        <Button type="button" disabled={busy || stale || (!offset.x && !offset.y)} onClick={() => void save()}>
          {busy ? "Movendo" : "Confirmar movimento"}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

export const CanvasPositionDockContext = createContext<HTMLElement | null>(null);

/** Non-drag movement belongs to the current selection, not its context menu. */
export function CanvasPositionControl({ name, move, useSelectionDock, disabled, className, style }: {
  name: string; move: CanvasMoveAdapter; useSelectionDock?: boolean; disabled?: boolean;
  className?: string; style?: ComponentProps<typeof Button>["style"];
}) {
  const dock = useContext(CanvasPositionDockContext);
  const press = useRef<HTMLButtonElement>(null);
  const [proposal, setProposal] = useState<CanvasMoveAdapter>();
  const inDock = useSelectionDock && dock;
  const button = <Button ref={press} type="button" variant="ghost" size="icon" data-map-control="true"
    data-canvas-position-trigger="" aria-haspopup="dialog" className={"size-11 shrink-0 " + (inDock ? "" : className ?? "")}
    style={inDock ? undefined : style} disabled={disabled} title="Ajustar posição" aria-label={"Ajustar posição de " + name}
    onClick={() => setProposal(move)}><Move aria-hidden="true" /></Button>;
  return <>
    {inDock ? createPortal(<div className="flex items-center border-l border-border/70 pl-1">{button}</div>, dock) : button}
    {proposal && <CanvasObjectMoveDialog name={name} move={proposal} currentVersion={move.version}
      close={() => setProposal(undefined)}
      onRestoreFocus={() => {
        if (press.current?.isConnected && !press.current.disabled) press.current.focus({ preventScroll: true });
        else proposal.restoreFocus?.();
      }} />}
  </>;
}

/** A captured pointer still reports its original button; use the actual release hit. */
export function isCanvasObjectDropSurface(viewport: HTMLElement, hit: Element | null | undefined): boolean {
  if (!hit || !viewport.contains(hit)) return false;
  if (hit === viewport) return true;
  // These are deliberate board surfaces, unlike their accompanying menu and resize buttons.
  if (hit.closest('[data-encounter-token="true"], [data-scene-marker-surface], [data-map-art-image-surface]')) return true;
  if (hit.closest('[data-map-control="true"], button, input, select, textarea, a, summary, [role="menu"], [role="dialog"]'))
    return false;
  return !!hit.closest('[data-map-grid="true"]');
}

export type CanvasMountedEntry = {
  kind: "participant" | "remote-vehicle" | "marker" | "image" | "stroke" | "text";
  id: string;
  label: string;
  element: HTMLElement;
};

/** Enumerate the objects already on this board, even if one covers another. */
export function canvasMountedEntries(viewport: HTMLElement): CanvasMountedEntry[] {
  const entries: CanvasMountedEntry[] = [];
  for (const element of viewport.querySelectorAll<HTMLElement>(
    "[data-encounter-participant-id], [data-remote-vehicle-id], [data-scene-marker-id], [data-map-art-object][data-map-art-id]",
  )) {
    const hidden = element.closest('[hidden], [aria-hidden="true"]');
    // The modal may aria-hide the whole board; that does not unmount its entries.
    if ((hidden && hidden !== viewport && viewport.contains(hidden)) ||
        viewport.ownerDocument.defaultView?.getComputedStyle(element).visibility === "hidden") continue;
    const data = element.dataset;
    const artKind = data.mapArtObject === "image" || data.mapArtObject === "stroke" || data.mapArtObject === "text" ? data.mapArtObject : undefined;
    const kind = data.encounterParticipantId ? "participant" : data.remoteVehicleId ? "remote-vehicle" : data.sceneMarkerId ? "marker" : artKind;
    const id = data.encounterParticipantId || data.remoteVehicleId || data.sceneMarkerId || data.mapArtId;
    const label = element.getAttribute("aria-label") ?? element.querySelector("button[aria-label]")?.getAttribute("aria-label");
    if (kind && id && label) entries.push({ kind, id, label, element });
  }
  return entries;
}

export type CanvasListedEntry = Omit<CanvasMountedEntry, "element"> & { location?: { column: number; row: number } };

export function CanvasObjectPicker({ entries, close, choose, restoreFocus }: {
  entries: CanvasListedEntry[];
  close: () => void;
  choose: (entry: CanvasListedEntry) => boolean;
  restoreFocus: () => void;
}) {
  const [missing, setMissing] = useState(false);
  return <Dialog open onOpenChange={(open) => { if (!open) close(); }}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-auto"
      onKeyDown={(event) => event.stopPropagation()}
      onCloseAutoFocus={(event) => { event.preventDefault(); restoreFocus(); }}>
      <DialogTitle>Selecionar peça no mapa</DialogTitle>
      <DialogDescription>Encontre peças cobertas ou fora da tela. Escolher uma peça não a move nem altera a ficha em uso.</DialogDescription>
      {missing && <p role="alert" className="text-sm text-destructive">A peça não está mais no mapa.</p>}
      {entries.length ? <ul className="space-y-1" aria-label="Peças da mesa">
        {entries.map((entry, index) => <li key={entry.kind + ":" + entry.id}>
          <Button type="button" variant="outline" className="h-auto min-h-11 w-full justify-start whitespace-normal text-left"
            onClick={() => { if (!choose(entry)) setMissing(true); }}>
            <span className="shrink-0 text-muted-foreground">{index + 1}.</span>
            {entry.label}
          </Button>
        </li>)}
      </ul> : <p className="text-sm text-muted-foreground">Não há peças colocadas nesta mesa.</p>}
    </DialogContent>
  </Dialog>;
}
