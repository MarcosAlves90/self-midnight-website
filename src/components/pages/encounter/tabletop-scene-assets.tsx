"use client";

import { useCallback, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type DragEvent, type FormEvent, type PointerEvent } from "react";
import { Box, NotebookPen, Pencil, Plus, Bike } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { NOTE_COLORS, sceneObjectParticipantId, type NoteColor, type SceneAssetDraft, type SceneMarker, type TabletopSceneAssets } from "@/modules/encounter-state/domain/tabletop-scene-assets";
import { useTabletopLayer, withTabletopLayerAction } from "./tabletop-layer-scope";
import { canvasObjectActions, CanvasObjectMenu, CanvasSelectedActionButton, CanvasPositionControl, CanvasSelectionToolbar, CanvasPositionDockContext, useShowCanvasObjectActionButtons, type CanvasObjectPosition } from "./tabletop-canvas-object";
import { CanvasMapIndicators } from "./canvas-map-indicators";
import { markerLockClearance, type CanvasIndicatorBounds } from "./canvas-indicator-layout";
import { tabletopTextPresentation } from "@/lib/tabletop-text-style";
import type { TablePiece } from "./table-piece-tray";

const MATERIAL_LABELS = {
  paper: "Papel", soil: "Terra", glass: "Vidro", ice: "Gelo", rope: "Corda", wood: "Madeira",
  stone: "Pedra", iron: "Ferro", "reinforced-concrete": "Concreto armado", steel: "Aço", titanium: "Titânio",
} satisfies Record<Extract<SceneAssetDraft, { kind: "object" }>["material"], string>;

// Post-it colors stay legible against the dark and light MidNight themes.
export const NOTE_PRESENTATION: Record<NoteColor, { name: string; style: CSSProperties }> = {
  yellow: { name: "Amarelo", style: { borderColor: "#fbbf24", backgroundColor: "#fef3c7", color: "#78350f" } },
  pink: { name: "Rosa", style: { borderColor: "#f472b6", backgroundColor: "#fce7f3", color: "#831843" } },
  blue: { name: "Azul", style: { borderColor: "#38bdf8", backgroundColor: "#e0f2fe", color: "#0c4a6e" } },
  green: { name: "Verde", style: { borderColor: "#34d399", backgroundColor: "#d1fae5", color: "#064e3b" } },
};

export const SCENE_MARKER_WIDTH_PX = 112;
export const SCENE_MARKER_HEIGHT_PX = 44;

export type SceneTrayActions = {
  pick: (piece: TablePiece) => void;
  drag: (event: DragEvent<HTMLElement>, piece: TablePiece) => void;
};

function useSceneSubmit() {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível atualizar a mesa."); }
    finally { pending.current = false; setBusy(false); }
  }
  return { busy, error, run, clearError: () => setError("") };
}

function SceneAssetDialog({ kind, create }: {
  kind: SceneAssetDraft["kind"];
  create(draft: SceneAssetDraft): Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [material, setMaterial] = useState<keyof typeof MATERIAL_LABELS>("wood");
  const { busy, error, run, clearError } = useSceneSubmit();
  const isObject = kind === "object";
  const title = isObject ? "Criar objeto" : "Criar montaria simples";
  function submit(event: FormEvent) {
    event.preventDefault();
    const label = name.trim();
    if (!label) return;
    void run(async () => {
      await create(isObject ? { kind, label, material } : { kind, label });
      setOpen(false);
      setName("");
    });
  }
  return <Dialog open={open} onOpenChange={(next) => {
    if (!busy) { setOpen(next); clearError(); if (next) { setName(""); setMaterial("wood"); } }
  }}>
    <DialogTrigger asChild>
      <Button type="button" variant="outline" className="min-h-11"><Plus aria-hidden="true" />{title}</Button>
    </DialogTrigger>
    <DialogContent showCloseButton={!busy} className="max-h-[calc(100dvh-2rem)] overflow-auto">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{isObject
          ? "O objeto fica guardado nesta mesa e pode ser colocado no mapa quando quiser."
          : "Uma peça visual para a cena, sem estatísticas, turno ou Pontos de Equipamento."}</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="grid gap-3">
        <label className="grid gap-1 text-sm font-medium">Nome<Input value={name} maxLength={80} required
          disabled={busy} onChange={(event) => setName(event.currentTarget.value)} /></label>
        {isObject && <label className="grid gap-1 text-sm font-medium">Material
          <NativeSelect value={material} disabled={busy}
            onChange={(event) => setMaterial(event.currentTarget.value as keyof typeof MATERIAL_LABELS)}>
            {Object.entries(MATERIAL_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </NativeSelect>
        </label>}
        {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancelar</Button>
          <Button type="submit" disabled={busy || !name.trim()}>{busy ? "Guardando…" : "Guardar na mesa"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

export function SceneAssetTray({ category, assets, actions, create, piecePositioned }: {
  category: "objects" | "mounts" | "notes";
  assets?: TabletopSceneAssets;
  actions: SceneTrayActions;
  create(draft: SceneAssetDraft): Promise<void>;
  piecePositioned(id: string): boolean;
}) {
  if (category === "notes") return <div className="grid gap-2">
    <p className="text-muted-foreground text-sm">Escolha a cor e posicione no mapa para escrever. A anotação só é criada ao salvar.</p>
    <div className="flex flex-wrap gap-1">
      {NOTE_COLORS.map((color) => {
        const { name, style } = NOTE_PRESENTATION[color];
        const piece = { id: "note:" + color, label: "Anotação · " + name };
        return <Button key={color} type="button" variant="ghost" className="min-h-11 min-w-11 gap-1.5 px-1.5 text-xs"
          aria-label={name} draggable onClick={() => actions.pick(piece)} onDragStart={(event) => actions.drag(event, piece)}>
          <span aria-hidden="true" className="size-6 shrink-0 rounded-sm border shadow-sm" style={style} />
          {name}
        </Button>;
      })}
    </div>
  </div>;

  const kind = category === "objects" ? "object" : "mount";
  const Icon = kind === "object" ? Box : Bike;
  const placedMountIds = new Set(assets?.markers.flatMap((marker) => marker.kind === "mount" ? [marker.assetId] : []));
  const rows = (assets?.library ?? []).filter((asset) => asset.kind === kind);
  return <section aria-label={kind === "object" ? "Objetos desta mesa" : "Montarias simples desta mesa"} className="grid gap-1.5">
    <div><SceneAssetDialog kind={kind} create={create} /></div>
    {rows.length ? <ul className="flex flex-wrap gap-2">{rows.map((asset) => {
      const piece = { id: "asset:" + asset.kind + ":" + asset.id, label: asset.label };
      const placed = asset.kind === "object" ? piecePositioned(sceneObjectParticipantId(asset.id)) :
        placedMountIds.has(asset.id);
      return <li key={asset.id} className="min-w-0 max-w-full"><Button type="button" variant="outline"
        className="min-h-11 max-w-full justify-start" disabled={placed} draggable={!placed} onDragStart={(event) => { if (!placed) actions.drag(event, piece); }}
        onClick={() => actions.pick(piece)}><Icon aria-hidden="true" /><span className="truncate">{piece.label}</span>{placed && <span className="text-muted-foreground">No mapa</span>}</Button></li>;
    })}</ul> : <p className="text-muted-foreground text-sm">Nenhuma peça desta categoria foi guardada aqui.</p>}
  </section>;
}

export function SceneMarkerControl({ marker, mountLabel, version, onEdit, noteFrame, adjoiningAction, inlineEditing = false, move, remove, setPositionLock, onRemoved, select, selected, readOnly = false, onPointerDown }: {
  marker: SceneMarker;
  mountLabel?: string;
  version: number;
  onEdit?: () => void;
  noteFrame?: { size: number; fontSize: number };
  adjoiningAction?: CanvasIndicatorBounds;
  inlineEditing?: boolean;
  move?: (position: CanvasObjectPosition, version: number) => Promise<void>;
  remove?: (version: number) => Promise<void>;
  setPositionLock?: (locked: boolean, version: number) => Promise<void>;
  onRemoved?: () => void;
  select?: () => void;
  selected?: boolean;
  readOnly?: boolean;
  onPointerDown?: (event: PointerEvent<HTMLButtonElement>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [removalVersion, setRemovalVersion] = useState<number>();
  const notePress = useRef<{ id: number; x: number; y: number } | undefined>(undefined);
  const lastNoteDrag = useRef(-Infinity);
  const markerSurface = useRef<HTMLButtonElement>(null);
  const actionDock = useContext(CanvasPositionDockContext);
  const showLocalAction = useShowCanvasObjectActionButtons() || !actionDock;
  const markerViewport = useRef<HTMLElement | null>(null);
  const setMarkerSurface = useCallback((node: HTMLButtonElement | null) => {
    markerSurface.current = node;
    if (node) markerViewport.current = node.closest<HTMLElement>("[data-map-viewport]");
  }, []);
  const restoreMarkerFocus = useCallback(() => {
    const target = markerSurface.current;
    const fallback = markerViewport.current;
    (target?.isConnected ? target : fallback?.isConnected ? fallback : null)?.focus({ preventScroll: true });
  }, []);
  const confirmRemove = removalVersion !== undefined;
  const { busy, error, run, clearError } = useSceneSubmit();
  const note = marker.kind === "note" ? marker : undefined;
  const [textClipped, setTextClipped] = useState(false);
  const [measuredFrame, setMeasuredFrame] = useState<{ width: number; height: number }>();
  useLayoutEffect(() => {
    const surface = markerSurface.current;
    if ((!marker.positionLocked && !note) || !surface) return;
    const measure = () => {
      if (note) setTextClipped(surface.scrollHeight > surface.clientHeight + 1);
      if (!marker.positionLocked) return;
      const { width, height } = surface.getBoundingClientRect();
      if (width > 0 && height > 0) {
        setMeasuredFrame((frame) => frame?.width === width && frame.height === height ? frame : { width, height });
      }
    };
    measure();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : undefined;
    observer?.observe(surface, { box: "border-box" });
    return () => observer?.disconnect();
  }, [marker.positionLocked, note, noteFrame?.size, noteFrame?.fontSize]);
  const noteSize = noteFrame?.size ?? 96;
  const indicatorFrame = measuredFrame ?? (note ? { width: noteSize, height: noteSize }
    : { width: SCENE_MARKER_WIDTH_PX, height: SCENE_MARKER_HEIGHT_PX });
  const lock = marker.positionLocked
    ? markerLockClearance(indicatorFrame.width, indicatorFrame.height, adjoiningAction)
    : undefined;
  const label = note ? (note.text ? "Anotação: " + note.text : "Anotação vazia") : (mountLabel ?? "Montaria");
  const color = note ? NOTE_PRESENTATION[note.color] : undefined;
  function openDetails() {
    setRemovalVersion(undefined);
    clearError();
    setOpen(true);
  }
  const layer = useTabletopLayer()?.actions({ kind: "marker", id: marker.id });
  function closeMenuFocus(event: Event) {
    if (document.activeElement?.closest("[data-map-text-editor]")) event.preventDefault();
  }
  const editNote = note && !readOnly && !marker.positionLocked && !inlineEditing ? onEdit : undefined;
  const actions = withTabletopLayerAction(canvasObjectActions([
    ...(editNote ? [{ id: "edit-scene-marker", label: "Editar anotação", icon: Pencil, onSelect: editNote }] : []),
    ...(!note || textClipped ? [{ id: "view-scene-marker", label: note ? "Ver anotação completa" : "Ver montaria",
      icon: note ? NotebookPen : Bike, onSelect: openDetails }] : []),
  ], {
    busy,
    positionLock: setPositionLock ? { locked: marker.positionLocked === true, toggle: () => void run(() => setPositionLock(!marker.positionLocked, version)) } : undefined,
    remove: remove ? () => {
      setRemovalVersion(version);
      setOpen(true);
    } : undefined,
  }), layer);

  return <><Dialog modal={!note || confirmRemove} open={open} onOpenChange={(next) => {
    if (busy) return;
    setOpen(next);
    setRemovalVersion(undefined);
    clearError();
  }}>
    <CanvasObjectMenu title={label} actions={actions} onCloseAutoFocus={closeMenuFocus}
      prepare={() => { select?.(); return true; }} focusFallback={() => markerSurface.current}>
    <div className="flex w-max items-center gap-1" data-map-control="true" data-scene-marker-id={marker.id}>
    <div className={"relative inline-flex" + (inlineEditing ? " invisible" : "")} aria-hidden={inlineEditing || undefined}>
    <DialogTrigger asChild>
      <Button ref={setMarkerSurface} type="button" data-map-control="true" data-scene-marker-surface="" variant="outline" aria-label={label + (marker.positionLocked ? ", posição travada" : "")}
        aria-keyshortcuts={editNote ? "Shift+F10 ContextMenu F2" : "Shift+F10 ContextMenu"} aria-pressed={select ? Boolean(selected) : undefined}
        onPointerDown={marker.positionLocked || inlineEditing ? undefined : (event) => {
          if (note && event.button === 0) notePress.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          onPointerDown?.(event);
        }}
        onPointerUp={note ? (event) => {
          const press = notePress.current;
          notePress.current = undefined;
          if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) >= 4)
            lastNoteDrag.current = performance.now();
        } : undefined}
        onPointerCancel={note ? () => { notePress.current = undefined; } : undefined}
        onDoubleClick={editNote ? (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (performance.now() - lastNoteDrag.current >= 500) editNote();
        } : undefined}
        onKeyDown={editNote ? (event) => {
          if (event.key !== "F2") return;
          event.preventDefault();
          event.stopPropagation();
          editNote();
        } : undefined}
        onClick={note || select ? (event) => {
          // Notes are readable in place. Only offer the nonmodal full-content
          // surface when the note actually clips, and never on a first click.
          if (note || !readOnly || !selected) event.preventDefault();
          select?.();
        } : undefined}
        className={(note ? "h-auto items-start justify-start overflow-hidden whitespace-pre-wrap break-words rounded-sm p-2 text-left font-medium leading-snug [overflow-wrap:anywhere]"
          : "h-auto justify-start px-2 text-xs") + " relative shadow-md" +
          (onPointerDown && !marker.positionLocked ? " cursor-grab touch-none" : "") + (selected ? " ring-2 ring-primary" : "")}
        data-sticky-note={note ? marker.id : undefined}
        style={note ? { width: noteSize, height: noteSize,
          fontSize: noteFrame?.fontSize,
          paddingRight: lock?.reservedWidth ? Math.max(8, lock.reservedWidth) : undefined,
          ...color?.style, ...tabletopTextPresentation(note.style) } : { maxWidth: SCENE_MARKER_WIDTH_PX, minHeight: SCENE_MARKER_HEIGHT_PX,
          paddingRight: lock?.reservedWidth ? Math.max(8, lock.reservedWidth) : undefined }}>
        {!note && <Bike aria-hidden="true" />}<span className={note ? "w-full min-w-0" : "truncate"}>{note ? note.text || "Anotação" : label}</span>
      </Button>
    </DialogTrigger>
    {lock && <CanvasMapIndicators {...indicatorFrame} topInset={lock.topInset} cues={["positionLock"]} ownerNamesCues />}
    </div>
    {selected && !inlineEditing && <CanvasSelectionToolbar name={label} move={move && !marker.positionLocked && !busy ?
      { position: marker.position, step: 5, version, commit: move, restoreFocus: restoreMarkerFocus } : undefined}>
      {actions.length > 0 && <CanvasSelectedActionButton id={"marker:" + marker.id} label={"Abrir ações: " + label} />}
    </CanvasSelectionToolbar>}
    {selected && !inlineEditing && showLocalAction && <CanvasSelectedActionButton embedded label={"Mais ações: " + label} />}
    {selected && !inlineEditing && !actionDock && move && !marker.positionLocked && !busy && <CanvasPositionControl name={label}
      move={{ position: marker.position, step: 5, version, commit: move, restoreFocus: restoreMarkerFocus }} />}
    </div>
    </CanvasObjectMenu>
    {!open && error && <p role="alert" className="rounded-md bg-background px-2 py-1 text-xs text-destructive">{error}</p>}
    <DialogContent data-map-control="true" showCloseButton={!busy} className={(note && !confirmRemove ? "sm:max-w-sm " : "") + "max-h-[calc(100dvh-2rem)] overflow-auto"}
      onCloseAutoFocus={(event) => { event.preventDefault(); restoreMarkerFocus(); }}
      onKeyDown={(event) => event.stopPropagation()}>
      <DialogHeader>
        <DialogTitle>{note ? "Anotação" : label}</DialogTitle>
        <DialogDescription>{note ? `Anotação ${color?.name.toLowerCase()} visível para a mesa.` : "Montaria visual, sem ficha própria."}</DialogDescription>
      </DialogHeader>
      {note && <p className="whitespace-pre-wrap break-words">{note.text || "Sem texto."}</p>}
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      {confirmRemove && <p role="status">{version !== removalVersion ? "A cena mudou. Abra novamente o menu da peça." : "Remover " + label + " da mesa?"}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={() => confirmRemove ? setRemovalVersion(undefined) : setOpen(false)}>
          {confirmRemove ? "Cancelar" : "Fechar"}
        </Button>
        {remove && <Button type="button" variant="destructive" disabled={busy || (confirmRemove && version !== removalVersion)}
          onClick={() => removalVersion !== undefined ? void run(async () => {
            await remove(removalVersion); setOpen(false); setRemovalVersion(undefined); onRemoved?.();
          }) : setRemovalVersion(version)}>
          {confirmRemove ? "Confirmar remoção" : "Remover do mapa"}
        </Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog></>;
}
