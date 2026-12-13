"use client";

import { Pencil } from "lucide-react";
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type DOMAttributes, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { requestMapArt } from "@/lib/tabletop-map-art-client";
import { minMapImageWidth, minMapStrokeWidth, parseMapArtPoint, type MapArtCommand, type MapArtFrame, type MapArtTarget } from "@/lib/tabletop-map-art";
import { canvasObjectActions, CanvasTargetActionButton, useCanvasTargetMenu, useShowCanvasObjectActionButtons, CanvasPositionDockContext, CanvasPositionControl, CanvasSelectionToolbar, isCanvasObjectDropSurface, type CanvasMoveAdapter } from "./tabletop-canvas-object";
import { CanvasMapIndicators } from "./canvas-map-indicators";
import { createPortal } from "react-dom";
import { useTabletopLayer, withTabletopLayerAction } from "./tabletop-layer-scope";
import type { MapArtView } from "./tabletop-map-art-layer";
import { createDropFence, createTabletopDragPublisher, type TabletopDragPublisher } from "@/lib/tabletop-drag-client";
import { dragDropLifetimeMs, sameDragTarget } from "@/lib/tabletop-drag";
import { TabletopArtDragContext } from "./use-tabletop-drag-preview";
import { placeWorkspaceRect, TabletopWorkspaceLayout } from "./tabletop-workspace-layout";
import { isTabletopGroupTouch, TabletopGroupArtContext } from "./use-tabletop-group-interaction";

export type MapArtPointerOwnership = {
  claim: (pointerId: number) => (() => void) | null;
  hasOwner: () => boolean;
};
type Operation = "move" | "resize";
type Surface = HTMLElement | SVGElement;
type Gesture = { id: number; clientX: number; clientY: number; operation: Operation; revision: number;
  view: MapArtView; capture: Surface; viewport?: HTMLElement; release?: () => void; publisher?: TabletopDragPublisher };
type Preview = { revision: number; frame: MapArtFrame };
type ArtMenuHandlers = ReturnType<typeof useCanvasTargetMenu>["surface"];
type ArtMoveHandlers = Pick<DOMAttributes<Surface>, "onClick" | "onDoubleClick" | "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel" | "onLostPointerCapture">;

export function EditableMapArt({ tableId, view, target, selectionName, frame, paintedFrame, editing, selected, select, pointerOwnership, positionLocked, onEditText, children }: {
  tableId: string;
  view: MapArtView;
  target: MapArtTarget;
  selectionName?: string;
  frame: MapArtFrame;
  paintedFrame?: (placement: MapArtFrame) => MapArtFrame;
  editing: boolean;
  selected: boolean;
  select: () => void;
  pointerOwnership?: MapArtPointerOwnership;
  positionLocked?: boolean;
  onEditText?: (restoreFocus: () => void) => void;
  children: (frame: MapArtFrame, menuHandlers: ArtMenuHandlers, drag?: ArtMoveHandlers) => ReactNode;
}) {
  const layers = useTabletopLayer();
  const actionDock = useContext(CanvasPositionDockContext);
  const workspaceControls = useContext(TabletopWorkspaceLayout);
  const showLocalAction = useShowCanvasObjectActionButtons();
  const rank = layers?.index(target);
  const [preview, setPreview] = useState<Preview>();
  const [ownGesture, setOwnGesture] = useState<string>();
  const sharedDrag = useContext(TabletopArtDragContext);
  const groupState = useContext(TabletopGroupArtContext);
  const memberKey = target.kind + ":" + target.id;
  const groupOffset = groupState?.offsets.get(memberKey);
  const grouped = groupState?.grouped.has(memberKey) === true;
  const canMoveIndividually = !positionLocked && !grouped && (groupState?.ready ?? true);
  const [removal, setRemoval] = useState<MapArtTarget>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const gesture = useRef<Gesture | undefined>(undefined);
  const pendingDrop = useRef<ReturnType<typeof createDropFence> | undefined>(undefined);
  const request = useRef(false);
  const lastReleasedDrag = useRef(-Infinity);
  const resizeGrip = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const selectControl = useRef<HTMLButtonElement>(null);
  const handingOffToEditor = useRef(false);
  const frameRef = useRef<HTMLDivElement>(null);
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
  const placedControls = selected ? [...workspaceControls] : [];
  function controlAt(x: number, y: number, avoidInk = false) {
    const origin = { x: x - 22, y: y - 22 };
    const ink = { left, top, right: left + width, bottom: top + height };
    const point = view.viewport ? placeWorkspaceRect({ width: 44, height: 44 }, view.viewport,
      placedControls, origin, avoidInk ? [ink] : undefined) : origin;
    placedControls.push({ left: point.x, top: point.y, right: point.x + 44, bottom: point.y + 44 });
    return { left: point.x - left, top: point.y - top };
  }
  // Keep note/ink handles outside the painted part when there is room.
  const inkAnchorY = top >= 56 ? top - 28 : top + height + 28;
  const inkControls = isStroke || isText;
  const resizeStyle = active && !isText ? controlAt(isStroke ? left + 72 : left + width,
    isStroke ? inkAnchorY : top + height, isStroke) : undefined;
  const actionsStyle = selected && showLocalAction ? controlAt(inkControls ? left + (isStroke ? 122 : 22) : left + width,
    inkControls ? inkAnchorY : top - 22, inkControls) : undefined;
  const positionStyle = active && !actionDock ? controlAt(left + (isStroke ? 172 : 72), inkControls ? inkAnchorY : top + 22, inkControls) : undefined;
  // Keep a keyboard focus ring inside the visible portion of an oversized
  // object. It must never intercept a pointer or take up a control slot.
  const focusInsetX = Math.max(0, -left), focusInsetY = Math.max(0, -top);
  // A selected image/drawing has a one-pixel border on the frame.
  const border = active && !isText ? 1 : 0;
  const focusWidth = Math.max(1, Math.min(width - focusInsetX - 2 * border,
    view.viewport ? view.viewport.width - Math.max(0, left) - border : width));
  const focusHeight = Math.max(1, Math.min(height - focusInsetY - 2 * border,
    view.viewport ? view.viewport.height - Math.max(0, top) - border : height));
  const indicatorObstacles = placedControls.slice(workspaceControls.length).map((box) => ({
    left: box.left - left, top: box.top - top, right: box.right - left, bottom: box.bottom - top,
  }));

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

  function begin(event: PointerEvent<Surface>, operation: Operation) {
    const direct = operation === "move";
    if (isTabletopGroupTouch(event.nativeEvent) || (operation === "move" && !canMoveIndividually) || event.isPrimary === false || event.button !== 0 || request.current || preview?.revision === target.revision || gesture.current) return;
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
    if (Math.hypot(event.clientX - current.clientX, event.clientY - current.clientY) >= 3)
      lastReleasedDrag.current = performance.now();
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
  function selectWhenIdle() {
    if (!pointerOwnership?.hasOwner()) select();
  }

  const canOpenTextEditor = (direct = false) =>
    editing && isText && onEditText && !positionLocked && !gesture.current && !pendingDrop.current &&
    !request.current && preview?.revision !== target.revision && !sharedPosition &&
    groupOffset?.revision !== target.revision && !pointerOwnership?.hasOwner() &&
    (!direct || performance.now() - lastReleasedDrag.current >= 500);

  function openTextEditor(fromMenu: boolean) {
    if (!onEditText || !canOpenTextEditor(!fromMenu)) return;
    const viewport = frameRef.current?.closest<HTMLElement>("[data-map-viewport]");
    if (fromMenu) {
      handingOffToEditor.current = true;
      menu.close();
    }
    onEditText(() => (trigger.current?.isConnected ? trigger.current : selectControl.current ?? viewport)
      ?.focus({ preventScroll: true }));
  }

  const menuTitle = isText ? "Texto no mapa" : target.kind === "image" ? "Imagem no mapa" : "Desenho no mapa";
  const layerAction = layers?.actions(target);
  const actions = withTabletopLayerAction(editing ? canvasObjectActions(onEditText && !positionLocked ? [{
    id: "edit-map-text", label: "Editar texto", icon: Pencil, disabled: busy || preview?.revision === target.revision,
    onSelect: () => openTextEditor(true),
  }] : [], {
    busy,
    positionLock: editing ? { locked: positionLocked === true, toggle: () => void save({ type: "set-object-position-lock", target, locked: !positionLocked }) } : undefined,
    remove: () => setRemoval(target),
  }) : [], layerAction);

  const menu = useCanvasTargetMenu({ title: menuTitle, actions: busy ? [] : actions,
    prepare: ({ kind, contact }) => {
      if (kind === "hold" && contact) cancel(contact.id);
      if (pointerOwnership?.hasOwner() || request.current) return false;
      select();
      return true;
    },
    focusFallback: () => selectControl.current ?? trigger.current ?? frameRef.current?.closest<HTMLElement>("[data-map-viewport]"),
    onCloseAutoFocus: (event) => {
      if (handingOffToEditor.current) {
        handingOffToEditor.current = false;
        event.preventDefault();
      }
    },
  });
  const optionsLabel = isText ? "Opções do texto" : "Opções da " + (isStroke ? "marcação" : "imagem");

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
    ...(isText && onEditText && !positionLocked ? { onDoubleClick: (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      openTextEditor(false);
    } } : {}),
    ...(canMoveIndividually ? { onPointerDown: (event: PointerEvent<Surface>) => begin(event, "move"), ...movementButtons } : {}),
  } : undefined;
  const visual = <>
    {children(display, menu.surface, bodyDrag)}
    {positionLocked && onScreen && <span data-canvas-art-indicator={target.kind}
      className="pointer-events-none absolute z-[18]" style={{ left, top, width, height }}>
      <CanvasMapIndicators width={width} height={height} cues={["positionLock"]} obstacles={indicatorObstacles} />
    </span>}
    {(editing || rank !== undefined) && onScreen && target.kind === "image" && <div
      aria-hidden="true" data-map-art-image-surface="true" data-art-select-key={"image:" + target.id}
      className={"pointer-events-auto absolute z-[1] " + (bodyDrag?.onPointerDown ? "cursor-grab touch-none active:cursor-grabbing" : "cursor-pointer")}
      {...bodyDrag} style={rank !== undefined ? { left, top, width, height } : { left: left + Math.min(0, width - 44) / 2, top: top + Math.min(0, height - 44) / 2,
        width: Math.max(44, width), height: Math.max(44, height) }} {...menu.surface} />}
  </>;
  const controls = <>
    {(editing || layerAction) && onScreen && <div ref={frameRef} data-map-control="true" data-map-art-object={target.kind} data-map-art-id={target.id}
      aria-label={menuTitle}
      className={"pointer-events-none absolute z-[19] " + (active && !isText ? "border border-primary bg-primary/5" : "")}
      style={{ left, top, width, height }}>
      {editing && <button ref={selectControl} type="button" data-map-art-select-control="" aria-label={(!canMoveIndividually ? "Selecionar " : "Selecionar e mover ") + label} aria-disabled={busy || undefined}
        className={active ? "pointer-events-none absolute rounded-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary" : "pointer-events-none sr-only"}
        style={active ? { left: focusInsetX, top: focusInsetY, width: focusWidth, height: focusHeight } : undefined}
        onFocus={selectWhenIdle}
        title={positionLocked ? "Posição travada" : grouped ? "Esta peça se move com o grupo" : !canMoveIndividually
          ? "Aguarde os grupos da mesa carregarem" : target.kind === "image" ? "Mover imagem. Clique com o botão direito para opções." : "Arraste ou use as setas para mover"}
        aria-keyshortcuts="Shift+F10 ContextMenu"
        {...menu.surface}
        onKeyDown={(event) => {
          menu.surface.onKeyDown(event);
          if (!event.defaultPrevented && canMoveIndividually) keyboardAdjust(event, "move");
        }} onClick={() => { if (!busy) selectWhenIdle(); }} />}
      {active && !isText && <button ref={resizeGrip} type="button" aria-label={"Redimensionar " + label} disabled={busy}
        className="pointer-events-auto absolute flex size-11 touch-none cursor-nwse-resize items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-primary"
        style={resizeStyle}
        title="Arraste ou use as setas para redimensionar"
        onKeyDown={(event) => keyboardAdjust(event, "resize")} onPointerDown={(event) => begin(event, "resize")} {...movementButtons}>
        <span className="size-3 rounded-sm border-2 border-primary bg-background" />
      </button>}
      {selected && <CanvasSelectionToolbar name={selectionName || menuTitle} move={positionMove} positionName={menuTitle.toLowerCase()}>
        {menu.enabled && <CanvasTargetActionButton menu={menu} label={optionsLabel}
          id={memberKey} buttonRef={trigger} artOptions />}
      </CanvasSelectionToolbar>}
      {selected && showLocalAction && <CanvasTargetActionButton menu={menu} embedded label={actionDock ? "Mais ações: " + label : optionsLabel}
        id={actionDock ? undefined : memberKey} buttonRef={actionDock ? undefined : trigger} artOptions={!actionDock}
        className="absolute" style={actionsStyle} />}
      {menu.content}
      {positionMove && !actionDock && <CanvasPositionControl name={menuTitle.toLowerCase()} move={positionMove}
        className="pointer-events-auto absolute"
        style={positionStyle} />}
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
    {busy && <span hidden data-tabletop-write-pending="" />}
    {rank === undefined ? visual : <div className="pointer-events-none absolute inset-0" style={{ zIndex: rank }}>
      {visual}
    </div>}
    {layers?.overlay ? createPortal(controls, layers.overlay) : controls}
  </>;
}
