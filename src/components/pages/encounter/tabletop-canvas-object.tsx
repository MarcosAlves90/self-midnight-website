"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Ellipsis, LockKeyhole, LockKeyholeOpen, Move, Shield, Trash2 } from "lucide-react";
import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Slot } from "@radix-ui/react-slot";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { createCanvasMenuGesture, type MenuContact } from "./tabletop-menu-gesture";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { ActionMenuItems, CardActionsButton, CardActionsMenu, type CardAction } from "@/components/ui/custom/card-actions-menu";

import styles from "./encounter-tabletop.module.css";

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

export type CanvasMenuOpening = { kind: "context" | "keyboard" | "hold" | "button"; contact?: MenuContact };
const CanvasGestureContext = createContext<{
  gesture: ReturnType<typeof createCanvasMenuGesture>;
  disabled?: boolean;
  beforeOpen?: (opening: CanvasMenuOpening) => boolean;
} | undefined>(undefined);

function contact(event: globalThis.PointerEvent): MenuContact {
  return { id: event.pointerId, x: event.clientX, y: event.clientY, type: event.pointerType, primary: event.isPrimary, button: event.button };
}
export function CanvasObjectMenuScope({ children, tableId, showObjectActionButtons = true, beforeOpen, disabled }: {
  children: ReactNode; tableId: string; showObjectActionButtons?: boolean;
  beforeOpen?: (opening: CanvasMenuOpening) => boolean;
  disabled?: boolean;
}) {
  const { owner, gesture } = useMemo(() => ({ tableId, owner: createCanvasMenuOwner(), gesture: createCanvasMenuGesture() }), [tableId]);
  const compact = useSyncExternalStore(subscribeToCompactCanvasMenu, isCompactCanvasMenu, isClosed);
  useEffect(() => {
    const down = (event: globalThis.PointerEvent) => gesture.observeDown(contact(event));
    const move = (event: globalThis.PointerEvent) => gesture.move(contact(event));
    const end = (event: globalThis.PointerEvent) => gesture.end(event.pointerId);
    // An uncaptured touch may generate mousedown before its compatibility click:
    // the default focus transfer would dismiss the non-modal menu first.
    const mouseDown = (event: globalThis.MouseEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } }) => {
      if (gesture.suppressReleaseFocus({ x: event.clientX, y: event.clientY,
        firesTouchEvents: event.sourceCapabilities?.firesTouchEvents })) event.preventDefault();
    };
    const click = (event: globalThis.MouseEvent | globalThis.PointerEvent) => {
      if (!gesture.suppressReleaseClick({ x: event.clientX, y: event.clientY, detail: event.detail,
        id: "pointerId" in event ? event.pointerId : undefined })) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", end, true);
    window.addEventListener("pointercancel", end, true);
    window.addEventListener("lostpointercapture", end, true);
    window.addEventListener("mousedown", mouseDown, true);
    window.addEventListener("click", click, true);
    window.addEventListener("blur", gesture.reset);
    return () => {
      gesture.reset();
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", end, true);
      window.removeEventListener("pointercancel", end, true);
      window.removeEventListener("lostpointercapture", end, true);
      window.removeEventListener("mousedown", mouseDown, true);
      window.removeEventListener("click", click, true);
      window.removeEventListener("blur", gesture.reset);
    };
  }, [gesture]);
  useEffect(() => {
    if (!disabled) return;
    gesture.reset();
    const current = owner.get();
    if (current) owner.close(current);
  }, [disabled, gesture, owner]);

  return <CanvasMenuOwner.Provider value={owner}>
    <CanvasCompactMenu.Provider value={compact}>
      <CanvasGestureContext.Provider value={{ gesture, disabled, beforeOpen }}>
        <CanvasObjectActionButtons.Provider value={!disabled && showObjectActionButtons}>{children}</CanvasObjectActionButtons.Provider>
      </CanvasGestureContext.Provider>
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

type CanvasTargetMenuOptions = {
  title: string;
  actions: CardAction[];
  prepare?: (opening: CanvasMenuOpening) => boolean;
  onOpenChange?: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
  focusFallback?: () => HTMLElement | null | undefined;
};
const controlsSelector = "[data-canvas-menu-button], [data-canvas-position-trigger], [data-tabletop-zone], input, textarea, select, [contenteditable], [role=menu], [role=dialog], [role=alertdialog], [data-map-text-editor]";
const CanvasSelectedMenu = createContext<ReturnType<typeof useCanvasTargetMenu> | undefined>(undefined);

export function useCanvasTargetMenu({ title, actions, prepare, onOpenChange, onCloseAutoFocus, focusFallback }: CanvasTargetMenuOptions) {
  const shared = useContext(CanvasGestureContext);
  const owner = useCanvasObjectMenu();
  const responsiveActions = useResponsiveCanvasActions(actions);
  const [anchor, setAnchor] = useState<{ x: number; y: number; kind: CanvasMenuOpening["kind"] }>({
    x: 0, y: 0, kind: "context",
  });
  const returnTo = useRef<HTMLElement | null>(null);
  const enabled = !shared?.disabled && responsiveActions.length > 0;
  const menuId = useId();
  const shown = enabled && owner.open;
  const lastShown = useRef(false);
  useEffect(() => {
    // A live role/selection update can revoke the last action while open.
    if (!enabled && owner.open) owner.onOpenChange(false);
  }, [enabled, owner]);
  useEffect(() => {
    if (lastShown.current === shown) return;
    lastShown.current = shown;
    onOpenChange?.(shown);
  }, [onOpenChange, shown]);
  function surfaceFocus(target: EventTarget | null, surface: Element | null) {
    const eligible = target instanceof Element ? target.closest("button,[tabindex]") : null;
    if (eligible instanceof HTMLElement && surface?.contains(eligible)) return eligible;
    return surface instanceof HTMLElement && surface.tabIndex >= 0 ? surface : null;
  }
  function open(opening: CanvasMenuOpening, focus: HTMLElement | null, point?: { x: number; y: number }) {
    if (!enabled || shared?.beforeOpen?.(opening) === false || prepare?.(opening) === false) return false;
    returnTo.current = focus;
    const rect = (focus ?? focusFallback?.())?.getBoundingClientRect();
    setAnchor({ ...(point ?? { x: rect?.left ?? 16, y: rect?.bottom ?? 16 }), kind: opening.kind });
    owner.onOpenChange(true);
    return true;
  }
  function eligibleTarget(target: EventTarget | null, surface: Element) {
    if (!(target instanceof Element)) return true;
    const control = target.closest(controlsSelector);
    return !control || control === surface || !surface.contains(control);
  }
  function onContextMenu(event: MouseEvent<Element>) {
    if (!enabled || event.defaultPrevented || !eligibleTarget(event.target, event.currentTarget)) return;
    event.preventDefault();
    event.stopPropagation();
    const native = event.nativeEvent as globalThis.PointerEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } };
    if (shared?.gesture.suppressNativeContext({ x: event.clientX, y: event.clientY, type: native.pointerType,
      firesTouchEvents: native.sourceCapabilities?.firesTouchEvents })) return;
    const point = event.button === 2 || event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : undefined;
    open({ kind: point ? "context" : "keyboard" }, surfaceFocus(event.target, event.currentTarget), point);
  }
  function onKeyDown(event: KeyboardEvent<Element>) {
    if (!enabled || event.defaultPrevented || !eligibleTarget(event.target, event.currentTarget) ||
        (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10"))) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) open({ kind: "keyboard" }, surfaceFocus(event.target, event.currentTarget));
  }
  const latestOpen = useRef(open);
  useLayoutEffect(() => { latestOpen.current = open; });
  function onPointerDownCapture(event: PointerEvent<Element>) {
    if (!enabled || !shared || event.defaultPrevented || !eligibleTarget(event.target, event.currentTarget)) return;
    const focus = surfaceFocus(event.target, event.currentTarget);
    const surface = event.currentTarget;
    shared.gesture.begin(contact(event.nativeEvent), (touch) =>
      surface.isConnected && latestOpen.current({ kind: "hold", contact: touch }, focus, touch));
  }
  const content = <DropdownMenu modal={false} open={shown} onOpenChange={owner.onOpenChange}>
    {shown && typeof document !== "undefined" && createPortal(<DropdownMenuTrigger asChild>
      <button type="button" aria-hidden="true" tabIndex={-1} className="pointer-events-none fixed size-px opacity-0"
        style={{ left: anchor.x, top: anchor.y }} />
    </DropdownMenuTrigger>, document.body)}
    {shown && <DropdownMenuContent id={menuId} aria-label={title} aria-labelledby={undefined} align="start" collisionPadding={8} data-canvas-context-menu="true" data-canvas-menu-origin={anchor.kind} data-map-control="true"
      className="w-56 max-w-[calc(100vw-1rem)]"
      onCloseAutoFocus={(event) => {
        owner.onCloseAutoFocus(event);
        onCloseAutoFocus?.(event);
        const target = returnTo.current;
        returnTo.current = null;
        if (event.defaultPrevented) return;
        event.preventDefault();
        const doc = target?.ownerDocument ?? document;
        const active = doc.activeElement;
        // Radix can report dismissal after a newer control has received focus.
        // Do not take focus back from the next interaction.
        if (active && active !== doc.body && !active.closest("[data-canvas-context-menu]")) return;
        (target?.isConnected ? target : focusFallback?.())?.focus({ preventScroll: true });
      }}>
      <ActionMenuItems title={title} actions={responsiveActions} kind="dropdown" />
    </DropdownMenuContent>}
  </DropdownMenu>;
  return { content, menuId, open: shown, enabled, surface: { onContextMenu, onKeyDown, onPointerDownCapture },
    openFromButton: (button: HTMLButtonElement) => {
      if (owner.open) owner.onOpenChange(false);
      else open({ kind: "button" }, button);
    },
    close: () => owner.onOpenChange(false),
  };
}

export function CanvasObjectMenu({ children, ...options }: CanvasTargetMenuOptions & { children: ReactElement }) {
  const menu = useCanvasTargetMenu(options);
  return <CanvasSelectedMenu.Provider value={menu}>
    <Slot {...menu.surface}>{children}</Slot>
    {menu.content}
  </CanvasSelectedMenu.Provider>;
}

/** Matches the embedded control's size-11 geometry in CSS pixels. */
export const CANVAS_EMBEDDED_ACTION_SIZE = 44;

export function CanvasTargetActionButton({ menu, label, embedded = false, className = "", id, buttonRef, style, artOptions }: {
  menu: ReturnType<typeof useCanvasTargetMenu>;
  label: string;
  embedded?: boolean;
  className?: string;
  id?: string;
  buttonRef?: import("react").Ref<HTMLButtonElement>;
  style?: import("react").CSSProperties;
  artOptions?: boolean;
}) {
  if (!menu.enabled) return null;
  return <Button ref={buttonRef} type="button" variant={embedded ? "secondary" : "ghost"} data-canvas-menu-button={embedded ? "object" : "hud"}
    data-card-actions-trigger="true" data-map-art-action-key={id} data-map-art-options={artOptions ? "" : undefined} style={style}
    aria-label={label} aria-haspopup="menu" aria-expanded={menu.open} aria-controls={menu.open ? menu.menuId : undefined}
    className={"pointer-events-auto min-h-11 min-w-11 shrink-0 " + (embedded ? "size-11 " : "px-2 ") + className}
    onPointerDown={(event) => event.stopPropagation()}
    onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); }}
    onClick={(event) => { event.stopPropagation(); menu.openFromButton(event.currentTarget); }}>
    <Ellipsis className="size-4" aria-hidden="true" />{!embedded && <span>Ações</span>}
  </Button>;
}

export function CanvasSelectedActionButton(props: Omit<ComponentProps<typeof CanvasTargetActionButton>, "menu">) {
  const menu = useContext(CanvasSelectedMenu);
  return menu ? <CanvasTargetActionButton {...props} menu={menu} /> : null;
}

export function CanvasTrayMenu({ children, title, actions, onOpenChange }: Pick<CanvasTargetMenuOptions, "title" | "actions" | "onOpenChange"> & { children: ReactElement }) {
  const menu = useCanvasObjectMenu();
  const responsiveActions = useResponsiveCanvasActions(actions);
  return <CardActionsMenu title={title} actions={responsiveActions} disabled={!responsiveActions.length} modal={false} {...menu}
    onOpenChange={(open) => { menu.onOpenChange(open); onOpenChange?.(open); }}>{children}</CardActionsMenu>;
}

export function CanvasObjectActionsButton(props: ComponentProps<typeof CardActionsButton>) {
  const menu = useCanvasObjectMenu();
  const actions = useResponsiveCanvasActions(props.actions);
  return <CardActionsButton {...props} actions={actions} {...menu}
    onOpenChange={(open) => { menu.onOpenChange(open); props.onOpenChange?.(open); }}
    onCloseAutoFocus={(event) => { menu.onCloseAutoFocus(event); props.onCloseAutoFocus?.(event); }} />;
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

/**
 * The selected renderer owns one slot, while the shared dock owns its layout.
 * Put only applicable controls in this row; they must not portal themselves.
 */
export function CanvasSelectionToolbar({ name, move, positionName, disabled, children, editing }: {
  name: string; move?: CanvasMoveAdapter; positionName?: string; disabled?: boolean; children?: ReactNode; editing?: "object" | "new";
}) {
  const dock = useContext(CanvasPositionDockContext);
  const scope = useContext(CanvasGestureContext);
  // Active tools and inline editors temporarily own the canvas. Keep the
  // selection for Cursor mode, but do not expose inert or duplicate controls.
  if (!dock || (!editing && (scope?.disabled || (!move && !children)))) return null;
  return createPortal(<div role="group" aria-label={(editing === "new" ? "Rascunho: " : "Peça selecionada: ") + name}
    data-canvas-selection-toolbar="" data-canvas-editing-context={editing} className={styles.selectionToolbar}>
    <span title={name} className={styles.selectionToolbarLabel}>{name}</span>
    {!editing && move && <CanvasPositionControl name={positionName ?? name} move={move} disabled={disabled} />}
    {editing === "object" ? <span className={styles.selectionEditingHint} title="Salve ou cancele para usar as ações da peça.">
      <span aria-hidden="true">Editando</span>
      <span className="sr-only">Salve ou cancele para usar as ações da peça.</span>
    </span> : !editing && children}
  </div>, dock);
}

/** Non-drag movement belongs to the current selection, not its context menu. */
export function CanvasPositionControl({ name, move, disabled, className, style }: {
  name: string; move: CanvasMoveAdapter; disabled?: boolean;
  className?: string; style?: ComponentProps<typeof Button>["style"];
}) {
  const press = useRef<HTMLButtonElement>(null);
  const [proposal, setProposal] = useState<CanvasMoveAdapter>();
  return <>
    <Button ref={press} type="button" variant="ghost" size="icon" data-map-control="true"
      data-canvas-position-trigger="" aria-haspopup="dialog" className={"size-11 shrink-0 " + (className ?? "")}
      style={style} disabled={disabled} title="Ajustar posição" aria-label={"Ajustar posição de " + name}
      onClick={() => setProposal(move)}><Move aria-hidden="true" /></Button>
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
