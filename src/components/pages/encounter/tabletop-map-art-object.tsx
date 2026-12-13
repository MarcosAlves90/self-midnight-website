"use client";

import { Ellipsis, Maximize2, Move, Pencil } from "lucide-react";
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type DOMAttributes, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { requestMapArt } from "@/lib/tabletop-map-art-client";
import { minMapImageWidth, minMapStrokeWidth, parseMapArtPoint, type MapArtCommand, type MapArtFrame, type MapArtTarget } from "@/lib/tabletop-map-art";
import { canvasObjectActions, CanvasObjectMenuContents, useCanvasObjectMenu, useShowCanvasObjectActionButtons, CanvasPositionDockContext, CanvasPositionControl, CanvasPositionLockCue, isCanvasObjectDropSurface, type CanvasMoveAdapter } from "./tabletop-canvas-object";
import { createPortal } from "react-dom";
import { useTabletopLayer, withTabletopLayerAction } from "./tabletop-layer-scope";
import type { MapArtView } from "./tabletop-map-art-layer";
import { createDropFence, createTabletopDragPublisher, type TabletopDragPublisher } from "@/lib/tabletop-drag-client";
import { dragDropLifetimeMs, sameDragTarget } from "@/lib/tabletop-drag";
import { TabletopArtDragContext } from "./use-tabletop-drag-preview";
import { TabletopGroupArtContext } from "./use-tabletop-group-interaction";

export type MapArtPointerOwnership = {
  claim: (pointerId: number) => (() => void) | null;
  hasOwner: () => boolean;
};
type Operation = "move" | "resize";
type Surface = HTMLElement | SVGElement;
type Gesture = { id: number; clientX: number; clientY: number; operation: Operation; revision: number;
  view: MapArtView; capture: Surface; viewport?: HTMLElement; release?: () => void; publisher?: TabletopDragPublisher };
type Preview = { revision: number; frame: MapArtFrame };
type ArtContextEvent = { preventDefault(): void; stopPropagation(): void };
type ShowArtContextMenu = (event: ArtContextEvent) => void;
type ArtMoveHandlers = Pick<DOMAttributes<Surface>, "onClick" | "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel" | "onLostPointerCapture">;

export function EditableMapArt({ tableId, view, target, frame, paintedFrame, editing, selected, select, pointerOwnership, positionLocked, onEditText, children }: {
  tableId: string;
  view: MapArtView;
  target: MapArtTarget;
  frame: MapArtFrame;
  paintedFrame?: (placement: MapArtFrame) => MapArtFrame;
  editing: boolean;
  selected: boolean;
  select: () => void;
  pointerOwnership?: MapArtPointerOwnership;
  positionLocked?: boolean;
  onEditText?: (restoreFocus: () => void) => void;
  children: (frame: MapArtFrame, openMenu: ShowArtContextMenu, drag?: ArtMoveHandlers) => ReactNode;
}) {
  const layers = useTabletopLayer();
  const actionDock = useContext(CanvasPositionDockContext);
  const showLocalAction = useShowCanvasObjectActionButtons() || !actionDock;
  const rank = layers?.index(target);
  const [preview, setPreview] = useState<Preview>();
  const [ownGesture, setOwnGesture] = useState<string>();
  const sharedDrag = useContext(TabletopArtDragContext);
  const groupState = useContext(TabletopGroupArtContext);
  const memberKey = target.kind + ":" + target.id;
  const groupOffset = groupState?.offsets.get(memberKey);
  const grouped = groupState?.grouped.has(memberKey) === true;
  const canMoveIndividually = !positionLocked && !grouped && (groupState?.ready ?? true);
  const menu = useCanvasObjectMenu();
  const [removal, setRemoval] = useState<MapArtTarget>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const gesture = useRef<Gesture | undefined>(undefined);
  const pendingDrop = useRef<ReturnType<typeof createDropFence> | undefined>(undefined);
  const request = useRef(false);
  const resizeGrip = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const handingOffToEditor = useRef(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const [trayBox, setTrayBox] = useState<{ left: number; right: number; top: number; bottom: number }>();
  const staleRemoval = removal && (removal.id !== target.id || removal.kind !== target.kind || removal.revision !== target.revision);
  const isText = target.kind === "text";
  const isStroke = target.kind === "stroke";
  const label = isText ? "texto" : isStroke ? "desenho" : "imagem";
  useEffect(() => {
    if (!preview || busy || preview.revision !== target.revision || gesture.current) return;
    // The transaction succeeded but a disconnected snapshot can lag. Do not lock editing forever.
    const timeout = setTimeout(() => setPreview(undefined), dragDropLifetimeMs);
    return () => clearTimeout(timeout);
  }, [busy, preview, target.revision]);
  const sharedPosition = positionLocked ? undefined : sharedDrag?.previews
    .find((live) => live.gesture !== ownGesture && sameDragTarget(live.target, target))?.position;
  const display = !positionLocked && groupOffset?.revision === target.revision
    ? { ...frame, x: frame.x + groupOffset.offset.columns, y: frame.y + groupOffset.offset.rows }
    : preview?.revision === target.revision ? preview.frame : sharedPosition ? { ...frame, ...sharedPosition } : frame;
  const visibleFrame = paintedFrame?.(display) ?? display;
  const left = view.originX + visibleFrame.x * view.cellSize;
  const top = view.originY + visibleFrame.y * view.cellSize;
  const width = visibleFrame.width * view.cellSize;
  const height = visibleFrame.height * view.cellSize;
  const active = editing && selected;
  const minWidth = target.kind === "image" ? minMapImageWidth : minMapStrokeWidth;
  const onScreen = !view.viewport || (left < view.viewport.width && top < view.viewport.height && left + width > 0 && top + height > 0);
  const clampAnchor = (coord: number, extent?: number) => extent === undefined ? coord : Math.max(22, Math.min(extent - 22, coord));
  const xAt = (coord: number) => clampAnchor(coord, view.viewport?.width) - left - 22;
  const yAt = (coord: number) => clampAnchor(coord, view.viewport?.height) - top - 22;
  // Text stays readable while selected: put both handles next to each other
  // outside the label, and keep them clear of the edge tool rails.
  const sideInset = (view.viewport?.width ?? 0) >= 280 ? 78 : 22;
  const textToolsX = view.viewport
    ? Math.max(sideInset, Math.min(view.viewport.width - sideInset - 48, left + 22))
    : left + 22;
  const textToolsY = top >= 48 ? top - 26 : top + height + 26;
  useEffect(() => {
    if (!active) return;
    const viewport = frameRef.current?.closest("[data-map-viewport]");
    const tray = (viewport?.closest("main") ?? document).querySelector('[data-tabletop-zone="pieces"]');
    if (!viewport || !tray) return;
    const update = () => {
      const board = viewport.getBoundingClientRect();
      const measured = tray.getBoundingClientRect();
      setTrayBox(measured.width && measured.height ? {
        left: measured.left - board.left, right: measured.right - board.left,
        top: measured.top - board.top, bottom: measured.bottom - board.top,
      } : undefined);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(tray);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [active]);
  const resizerX = clampAnchor(left + width, view.viewport?.width);
  const resizerY = clampAnchor(top + height, view.viewport?.height);
  const overlapsTray = trayBox && resizerX + 22 >= trayBox.left && resizerX - 22 <= trayBox.right &&
    resizerY + 22 >= trayBox.top && resizerY - 22 <= trayBox.bottom;
  const safeResizerY = overlapsTray ? trayBox.top - 23 : resizerY;
  // Keep the 44 px controls outside the ink, even when several handles would
  // otherwise cover an entire thin or half-size stroke.
  const strokeToolsX = view.viewport
    ? Math.max(sideInset, Math.min(view.viewport.width - sideInset - 96, left + 22))
    : left + 22;
  const strokePreferredY = top >= 52 ? top - 26 : top + height + 26;
  const strokeOverlapsTray = trayBox && strokeToolsX + 118 >= trayBox.left && strokeToolsX - 22 <= trayBox.right &&
    strokePreferredY + 22 >= trayBox.top && strokePreferredY - 22 <= trayBox.bottom;
  const strokeToolsY = strokeOverlapsTray ? top - 26 : strokePreferredY;

  const cancel = useCallback((id?: number) => {
    const current = gesture.current;
    if (!current || (id !== undefined && current.id !== id)) return;
    gesture.current = undefined;
    current.publisher?.cancel();
    current.release?.();
    if (current.capture.hasPointerCapture?.(current.id)) current.capture.releasePointerCapture(current.id);
    setPreview(undefined);
  }, []);
  const abortBeforeCommit = useCallback(() => {
    const hadGesture = !!gesture.current;
    const canceledDrop = pendingDrop.current?.cancel() === true;
    cancel();
    if (canceledDrop) setPreview(undefined);
    return hadGesture || canceledDrop;
  }, [cancel]);

  // A pointer still in motion is bound to the view used at capture. A
  // released drop is not: selection, zoom or pan can change while its preview
  // is being acknowledged without changing the authoritative move request.
  useLayoutEffect(() => () => cancel(), [cancel, onScreen, view.cellSize, view.originX, view.originY,
    view.viewport?.width, view.viewport?.height]);
  useLayoutEffect(() => { if (!selected) cancel(); }, [cancel, selected]);

  useLayoutEffect(() => () => { abortBeforeCommit(); },
    [abortBeforeCommit, editing, tableId, target.id, target.kind, target.revision]);

  useLayoutEffect(() => {
    if (canMoveIndividually) return;
    // Losing membership readiness also removes the surface handlers. Release
    // the pointer owner ourselves; a later lost-capture event has no handler.
    if (gesture.current?.operation === "move") cancel();
    if (pendingDrop.current?.cancel()) setPreview(undefined);
  }, [canMoveIndividually, cancel]);

  useLayoutEffect(() => {
    if (!editing || (!selected && !busy)) return;
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented ||
          (event.target instanceof Element && event.target.closest('[role="menu"],[role="dialog"],[role="alertdialog"]'))) return;
      if (!abortBeforeCommit()) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const multiTouch = (event: globalThis.PointerEvent) => {
      if (event.pointerType === "touch" && event.isPrimary === false) cancel();
    };
    window.addEventListener("pointerdown", multiTouch, true);
    window.addEventListener("blur", abortBeforeCommit);
    window.addEventListener("offline", abortBeforeCommit);
    window.addEventListener("keydown", escape, true);
    return () => {
      window.removeEventListener("pointerdown", multiTouch, true);
      window.removeEventListener("blur", abortBeforeCommit);
      window.removeEventListener("offline", abortBeforeCommit);
      window.removeEventListener("keydown", escape, true);
    };
  }, [abortBeforeCommit, busy, cancel, editing, selected]);


  async function save(command: MapArtCommand, publisher?: TabletopDragPublisher) {
    if (request.current) return;
    request.current = true;
    const focusAfterDelete = frameRef.current?.closest<HTMLElement>("[data-map-viewport]");
    setBusy(true);
    setError(undefined);
    const fence = publisher && command.type === "place-object" ? createDropFence(publisher, command.placement) : undefined;
    pendingDrop.current = fence;
    try {
      if (fence) {
        if (!await fence.commit(() => requestMapArt(tableId, command))) return;
      } else await requestMapArt(tableId, command);
      if (command.type === "delete-object") focusAfterDelete?.focus({ preventScroll: true });
      setRemoval(undefined);
    } catch (cause) {
      setPreview(undefined);
      setRemoval(undefined);
      setError(cause instanceof Error ? cause.message : "Não foi possível alterar o elemento.");
    } finally {
      pendingDrop.current = undefined;
      request.current = false;
      setBusy(false);
    }
  }

  function begin(event: PointerEvent<Surface>, operation: Operation, direct = false) {
    if ((operation === "move" && !canMoveIndividually) || event.isPrimary === false || event.button !== 0 || request.current || preview?.revision === target.revision || gesture.current) return;
    const release = pointerOwnership?.claim(event.pointerId);
    if (release === null) return;
    event.stopPropagation();
    if (direct) event.preventDefault();
    select();
    const publisher = sharedDrag?.enabled && operation === "move" ? createTabletopDragPublisher(tableId, target) : undefined;
    if (publisher) setOwnGesture(publisher.gesture);
    gesture.current = { id: event.pointerId, clientX: event.clientX, clientY: event.clientY, operation, revision: target.revision, view, capture: event.currentTarget, release, publisher,
      viewport: direct ? event.currentTarget.closest<HTMLElement>("[data-map-viewport]") ?? undefined : undefined };
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // The pointer can disappear before capture (e.g. a synthetic event or an interrupted touch).
      cancel(event.pointerId);
    }
  }

  function canonicalPreview(placement: MapArtFrame) {
    if (target.kind !== "stroke") return placement;
    const anchor = parseMapArtPoint(placement);
    if (!anchor) return;
    const width = Math.round(placement.width * 1e4) / 1e4;
    if (anchor.x === frame.x && anchor.y === frame.y && width === frame.width) return frame;
    return { ...anchor, width, height: frame.height * width / frame.width };
  }

  function next(event: PointerEvent<Surface>) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId || start.revision !== target.revision ||
        start.view.cellSize !== view.cellSize || start.view.originX !== view.originX || start.view.originY !== view.originY) return;
    const dx = (event.clientX - start.clientX) / start.view.cellSize;
    const dy = (event.clientY - start.clientY) / start.view.cellSize;
    if (Math.hypot(dx, dy) * start.view.cellSize < 3) return frame;
    if (start.operation === "move") {
      return canonicalPreview({ ...frame, x: frame.x + dx, y: frame.y + dy });
    }
    // Projection onto the diagonal keeps the original proportions and works for near-vertical strokes.
    const scale = Math.max(minWidth / frame.width, Math.min(4096 / frame.width,
      1 + (dx * frame.width + dy * frame.height) / (frame.width ** 2 + frame.height ** 2)));
    return canonicalPreview({ ...frame, width: frame.width * scale, height: frame.height * scale });
  }

  function move(event: PointerEvent<Surface>) {
    const updated = next(event);
    if (updated) {
      if (updated !== frame) gesture.current?.publisher?.move({ x: updated.x, y: updated.y });
      setPreview({ revision: target.revision, frame: updated });
    }
  }

  function finish(event: PointerEvent<Surface>) {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    const hit = current.viewport?.ownerDocument.elementFromPoint?.(event.clientX, event.clientY);
    const dropAllowed = !current.viewport || isCanvasObjectDropSurface(current.viewport, hit);
    const updated = dropAllowed ? next(event) : undefined;
    gesture.current = undefined;
    current.release?.();
    if (current.capture.hasPointerCapture?.(current.id)) current.capture.releasePointerCapture(current.id);
    if (updated && updated !== frame) {
      setPreview({ revision: target.revision, frame: updated });
      void save({ type: "place-object", target, placement: updated }, current.publisher);
    } else {
      current.publisher?.cancel();
      setPreview(undefined);
    }
  }

  function keyboardAdjust(event: KeyboardEvent<HTMLButtonElement>, operation: Operation) {
    const dx = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const dy = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if ((!dx && !dy) || (operation === "move" && !canMoveIndividually)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat || pointerOwnership?.hasOwner() || gesture.current || request.current || preview?.revision === target.revision) return;
    select();
    const step = event.shiftKey ? 1 : 0.25;
    const direction = dx || dy;
    const strokeStep = event.shiftKey ? 2 : 1.125;
    const desiredWidth = target.kind === "stroke" ? frame.width * Math.pow(strokeStep, direction) : frame.width + step * direction;
    const width = Math.min(4096, Math.max(minWidth, desiredWidth));
    const updated = canonicalPreview(operation === "move" ? { ...frame, x: frame.x + dx * step, y: frame.y + dy * step }
      : { ...frame, width, height: width * frame.height / frame.width });
    if (!updated || (frame.x === updated.x && frame.y === updated.y && frame.width === updated.width)) return;
    setPreview({ revision: target.revision, frame: updated });
    void save({ type: "place-object", target, placement: updated });
  }
  function showMenu(event: ArtContextEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (pointerOwnership?.hasOwner()) return;
    select();
    menu.onOpenChange(true);
  }

  function selectWhenIdle() {
    if (!pointerOwnership?.hasOwner()) select();
  }

  const menuTitle = isText ? "Texto no mapa" : target.kind === "image" ? "Imagem no mapa" : "Desenho no mapa";
  const layerAction = layers?.actions(target);
  const actions = withTabletopLayerAction(editing ? canvasObjectActions(onEditText ? [{
    id: "edit-map-text", label: "Editar texto", icon: Pencil, disabled: busy,
    onSelect: () => {
      handingOffToEditor.current = true;
      const viewport = frameRef.current?.closest<HTMLElement>("[data-map-viewport]");
      menu.onOpenChange(false);
      onEditText(() => (trigger.current?.isConnected ? trigger.current : viewport)
        ?.focus({ preventScroll: true }));
    },
  }] : [], {
    busy,
    positionLock: editing ? { locked: positionLocked === true, toggle: () => void save({ type: "set-object-position-lock", target, locked: !positionLocked }) } : undefined,
    remove: () => setRemoval(target),
  }) : [], layerAction);

  const positionMove: CanvasMoveAdapter | undefined = active && canMoveIndividually && !busy && !preview ? {
    position: frame, step: 1, version: target.revision,
    restoreFocus: () => (trigger.current?.isConnected ? trigger.current : frameRef.current?.closest<HTMLElement>("[data-map-viewport]"))
      ?.focus({ preventScroll: true }),
    commit: async (position, revision) => {
      await requestMapArt(tableId, { type: "place-object", target: { ...target, revision }, placement: { ...position, width: frame.width } });
    },
  } : undefined;

  const cancelPointer = (event: PointerEvent<Surface>) => cancel(event.pointerId);
  const movementButtons = { onPointerMove: move, onPointerUp: finish, onLostPointerCapture: cancelPointer, onPointerCancel: cancelPointer };
  const bodyDrag: ArtMoveHandlers | undefined = editing ? {
    onClick: selectWhenIdle,
    ...(canMoveIndividually ? { onPointerDown: (event: PointerEvent<Surface>) => begin(event, "move", true), ...movementButtons } : {}),
  } : undefined;
  const visual = <>
    {children(display, showMenu, bodyDrag)}
    {positionLocked && onScreen && !active && <span className="pointer-events-none absolute z-[18]" style={{ left, top }}>
      <CanvasPositionLockCue />
    </span>}
    {(editing || rank !== undefined) && onScreen && target.kind === "image" && <div
      aria-hidden="true" data-map-art-image-surface="true" data-art-select-key={"image:" + target.id}
      className={"pointer-events-auto absolute z-[1] " + (bodyDrag?.onPointerDown ? "cursor-grab touch-none" : "cursor-pointer")}
      {...bodyDrag} style={rank !== undefined ? { left, top, width, height } : { left: left + Math.min(0, width - 44) / 2, top: top + Math.min(0, height - 44) / 2,
        width: Math.max(44, width), height: Math.max(44, height) }} onContextMenu={editing || layerAction ? showMenu : undefined} />}
  </>;
  const dockedAction = !showLocalAction && active && actionDock;
  const menuTrigger = <DropdownMenuTrigger asChild>
    <Button ref={trigger} data-map-art-options="" data-map-art-action-key={memberKey} size="icon" variant="secondary"
      style={active && showLocalAction ? {
        left: xAt(isStroke ? strokeToolsX + 96 : isText ? textToolsX + 48 : left + width),
        top: yAt(isStroke ? strokeToolsY : isText ? textToolsY : top - 22),
      } : undefined}
      className={dockedAction ? "pointer-events-auto size-11 shrink-0" : "absolute size-11 " +
        (active && showLocalAction ? "pointer-events-auto" : showLocalAction ? "sr-only focus:not-sr-only" : "sr-only")}
      tabIndex={showLocalAction || dockedAction ? undefined : -1}
      aria-label={isText ? "Opções do texto" : "Opções da " + (target.kind === "stroke" ? "marcação" : "imagem")}
      disabled={busy} onPointerDown={(event) => event.stopPropagation()}>
      <Ellipsis aria-hidden />
    </Button>
  </DropdownMenuTrigger>;
  const controls = <>
    {(editing || layerAction) && onScreen && <div ref={frameRef} data-map-control="true" data-map-art-object={target.kind} data-map-art-id={target.id}
      aria-label={menuTitle}
      className={"pointer-events-none absolute z-[19] " + (active && !isText ? "border border-primary bg-primary/5" : "")}
      style={{ left, top, width, height }}
      onContextMenu={showMenu}>
      {editing && <button type="button" data-map-art-select-control="" aria-label={(!canMoveIndividually ? "Selecionar " : "Selecionar e mover ") + label} disabled={busy}
        className={active ? "pointer-events-auto absolute size-11 touch-none rounded-md border border-primary bg-background/85 focus-visible:outline-2 focus-visible:outline-primary" : "sr-only"}
        style={active ? { left: xAt(isStroke ? strokeToolsX : isText ? textToolsX : left + 22), top: yAt(isStroke ? strokeToolsY : isText ? textToolsY : top + 22) } : undefined}
        onFocus={selectWhenIdle}
        title={positionLocked ? "Posição travada" : grouped ? "Esta peça se move com o grupo" : !canMoveIndividually
          ? "Aguarde os grupos da mesa carregarem" : target.kind === "image" ? "Mover imagem. Clique com o botão direito para opções." : "Arraste ou use as setas para mover"}
        aria-keyshortcuts="Shift+F10 ContextMenu"
        onKeyDown={(event) => {
          if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
            if (actions.length && !busy) showMenu(event);
            return;
          }
          if (canMoveIndividually) keyboardAdjust(event, "move");
        }} onPointerDown={(event) => begin(event, "move")} {...movementButtons} onClick={selectWhenIdle}>
        {positionLocked ? <CanvasPositionLockCue /> : <Move className="mx-auto size-4" aria-hidden="true" />}
      </button>}
      {active && !isText && <button ref={resizeGrip} type="button" aria-label={"Redimensionar " + label} disabled={busy}
        className="pointer-events-auto absolute flex size-11 touch-none cursor-nwse-resize items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-primary"
        style={{ left: xAt(isStroke ? strokeToolsX + 48 : left + width), top: yAt(isStroke ? strokeToolsY : safeResizerY) }}
        title="Arraste ou use as setas para redimensionar"
        onKeyDown={(event) => keyboardAdjust(event, "resize")} onPointerDown={(event) => begin(event, "resize")} {...movementButtons}>
        <span className="size-3 rounded-sm border-2 border-primary bg-background" />
      </button>}
      <DropdownMenu modal={false} open={menu.open} onOpenChange={(open) => {
        if (open && pointerOwnership?.hasOwner()) return;
        if (open) select();
        menu.onOpenChange(open);
      }}>
        {dockedAction ? createPortal(menuTrigger, dockedAction) : menuTrigger}
        {menu.open && <DropdownMenuContent onCloseAutoFocus={(event) => {
          if (handingOffToEditor.current) {
            handingOffToEditor.current = false;
            event.preventDefault();
          } else menu.onCloseAutoFocus(event);
        }} collisionPadding={8} data-map-control="true">
          <CanvasObjectMenuContents title={menuTitle} actions={actions} />
        </DropdownMenuContent>}
      </DropdownMenu>
      {positionMove && <CanvasPositionControl name={menuTitle.toLowerCase()} move={positionMove} useSelectionDock
        className="pointer-events-auto absolute"
        style={{ left: xAt(isText ? textToolsX + 96 : left + 70), top: yAt(isText ? textToolsY : top + 22) }} />}
      <AlertDialog open={Boolean(removal)} onOpenChange={(open) => { if (!open && !busy) setRemoval(undefined); }}>
        <AlertDialogContent data-map-control="true" onCloseAutoFocus={(event) => {
          event.preventDefault();
          const fallback = frameRef.current?.closest<HTMLElement>("[data-map-viewport]");
          const focusTarget = trigger.current?.isConnected && !trigger.current.disabled ? trigger.current : fallback;
          focusTarget?.focus({ preventScroll: true });
        }}>
          <AlertDialogTitle>Remover {label}?</AlertDialogTitle>
          <AlertDialogDescription>Este elemento deixará de aparecer para todos na mesa.</AlertDialogDescription>
          {staleRemoval && <p role="status" className="text-sm text-muted-foreground">O elemento mudou. Feche este aviso e selecione-o novamente.</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <Button variant="destructive" disabled={busy || !!staleRemoval} onClick={() => { if (removal && !staleRemoval) void save({ type: "delete-object", target: removal }); }}>{busy ? "Removendo…" : "Confirmar remoção"}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {error && <p role="alert" className="absolute top-full z-40 w-40 rounded-md border bg-background p-2 text-xs">{error}</p>}
    </div>}
  </>;
  return <>
    {rank === undefined ? visual : <div className="pointer-events-none absolute inset-0" style={{ zIndex: rank }}>
      {visual}
    </div>}
    {layers?.overlay ? createPortal(controls, layers.overlay) : controls}
  </>;
}
