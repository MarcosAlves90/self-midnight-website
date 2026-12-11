"use client";

import { useCallback, useRef, useState, type CSSProperties, type DragEvent, type FormEvent, type PointerEvent } from "react";
import { Box, NotebookPen, Plus, Bike } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { NOTE_COLORS, sceneObjectParticipantId, type NoteColor, type SceneAssetDraft, type SceneMarker, type TabletopSceneAssets } from "@/modules/encounter-state/domain/tabletop-scene-assets";
import { useTabletopLayer, withTabletopLayerAction } from "./tabletop-layer-scope";
import { canvasObjectActions, CanvasObjectMenu, CanvasObjectMenuButton, CanvasObjectMoveDialog, CanvasPositionLockCue, type CanvasMoveAdapter, type CanvasObjectPosition } from "./tabletop-canvas-object";
import type { TablePiece } from "./table-piece-tray";

const MATERIAL_LABELS = {
  paper: "Papel", soil: "Terra", glass: "Vidro", ice: "Gelo", rope: "Corda", wood: "Madeira",
  stone: "Pedra", iron: "Ferro", "reinforced-concrete": "Concreto armado", steel: "Aço", titanium: "Titânio",
} satisfies Record<Extract<SceneAssetDraft, { kind: "object" }>["material"], string>;

// Post-it colors stay legible against the dark and light MidNight themes.
const NOTE_PRESENTATION: Record<NoteColor, { name: string; style: CSSProperties }> = {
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
    <p className="text-muted-foreground text-sm">Escolha uma cor, posicione no mapa e clique na anotação para escrever.</p>
    <div className="flex flex-wrap gap-2">
      {NOTE_COLORS.map((color) => {
        const { name, style } = NOTE_PRESENTATION[color];
        const piece = { id: "note:" + color, label: "Anotação · " + name };
        return <Button key={color} type="button" variant="outline" className="min-h-11" style={style}
          draggable onClick={() => actions.pick(piece)} onDragStart={(event) => actions.drag(event, piece)}>
          <NotebookPen aria-hidden="true" />{name}
        </Button>;
      })}
    </div>
  </div>;

  const kind = category === "objects" ? "object" : "mount";
  const Icon = kind === "object" ? Box : Bike;
  const placedMountIds = new Set(assets?.markers.flatMap((marker) => marker.kind === "mount" ? [marker.assetId] : []));
  const rows = (assets?.library ?? []).filter((asset) => asset.kind === kind);
  return <section aria-label={kind === "object" ? "Objetos desta mesa" : "Montarias simples desta mesa"} className="grid gap-2">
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

export function SceneMarkerControl({ marker, mountLabel, version, save, move, remove, setPositionLock, onRemoved, select, selected, onPointerDown }: {
  marker: SceneMarker;
  mountLabel?: string;
  version: number;
  save?: (text: string, version: number) => Promise<void>;
  move?: (position: CanvasObjectPosition, version: number) => Promise<void>;
  remove?: (version: number) => Promise<void>;
  setPositionLock?: (locked: boolean, version: number) => Promise<void>;
  onRemoved?: () => void;
  select?: () => void;
  selected?: boolean;
  onPointerDown?: (event: PointerEvent<HTMLButtonElement>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [loadedText, setLoadedText] = useState("");
  const [removalVersion, setRemovalVersion] = useState<number>();
  const [moveRequest, setMoveRequest] = useState<CanvasMoveAdapter>();
  const markerSurface = useRef<HTMLButtonElement>(null);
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
  const label = note ? (note.text ? "Anotação: " + note.text : "Anotação vazia") : (mountLabel ?? "Montaria");
  const changed = !!note && loadedText !== note.text;
  const color = note ? NOTE_PRESENTATION[note.color] : undefined;
  const Icon = note ? NotebookPen : Bike;
  function openDetails() {
    setValue(note?.text ?? "");
    setLoadedText(note?.text ?? "");
    setRemovalVersion(undefined);
    clearError();
    setOpen(true);
  }
  const layer = useTabletopLayer()?.actions({ kind: "marker", id: marker.id });
  const actions = withTabletopLayerAction(canvasObjectActions([{
    id: "view-scene-marker", label: note ? save ? "Editar anotação" : "Ler anotação" : "Ver montaria",
    icon: Icon, onSelect: openDetails,
  }], {
    busy,
    positionLock: setPositionLock ? { locked: marker.positionLocked === true, toggle: () => void run(() => setPositionLock(!marker.positionLocked, version)) } : undefined,
    move: move && !marker.positionLocked ? () => setMoveRequest({ position: marker.position, step: 5, version, commit: move }) : undefined,
    remove: remove ? () => {
      setValue(note?.text ?? "");
      setLoadedText(note?.text ?? "");
      setRemovalVersion(version);
      setOpen(true);
    } : undefined,
  }), layer);

  return <><Dialog open={open} onOpenChange={(next) => {
    if (busy) return;
    setOpen(next);
    setRemovalVersion(undefined);
    clearError();
    if (next) { setValue(note?.text ?? ""); setLoadedText(note?.text ?? ""); }
  }}>
    <CanvasObjectMenu title={label} actions={actions}>
    <div className="flex w-max items-center gap-1" data-map-control="true" data-scene-marker-id={marker.id}>
    <DialogTrigger asChild>
      <Button ref={setMarkerSurface} type="button" data-map-control="true" data-scene-marker-surface="" variant="outline" aria-label={label + (marker.positionLocked ? ", posição travada" : "")}
        aria-pressed={select ? Boolean(selected) : undefined}
        onPointerDown={marker.positionLocked ? undefined : onPointerDown}
        onClick={select ? (event) => { event.preventDefault(); select(); } : undefined}
        className={"h-auto justify-start px-2 text-xs shadow-md" + (onPointerDown && !marker.positionLocked ? " cursor-grab touch-none" : "") + (selected ? " ring-2 ring-primary" : "")}
        style={{ maxWidth: SCENE_MARKER_WIDTH_PX, minHeight: SCENE_MARKER_HEIGHT_PX, ...color?.style }}>
        <Icon aria-hidden="true" /><span className="truncate">{note ? note.text || "Anotação" : label}</span>
        {marker.positionLocked && <CanvasPositionLockCue />}
      </Button>
    </DialogTrigger>
    {(select || move || save || remove || setPositionLock) && <CanvasObjectMenuButton title={label} actions={actions} />}
    </div>
    </CanvasObjectMenu>
    {!open && error && <p role="alert" className="rounded-md bg-background px-2 py-1 text-xs text-destructive">{error}</p>}
    <DialogContent showCloseButton={!busy} className="max-h-[calc(100dvh-2rem)] overflow-auto"
      onKeyDown={(event) => event.stopPropagation()}>
      <DialogHeader>
        <DialogTitle>{note ? "Anotação" : label}</DialogTitle>
        <DialogDescription>{note ? `Anotação ${color?.name.toLowerCase()} visível para a mesa.` : "Montaria visual, sem ficha própria."}</DialogDescription>
      </DialogHeader>
      {note && (save ? <label className="grid gap-1">Texto
        <Textarea maxLength={400} value={value} disabled={busy || confirmRemove} onChange={(event) => setValue(event.currentTarget.value)} />
      </label> : <p className="whitespace-pre-wrap break-words">{note.text || "Sem texto."}</p>)}
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      {changed && save && <div className="space-y-2 text-sm" role="status">
        <p>Outra pessoa atualizou esta anotação. Leia a versão atual antes de salvar.</p>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => {
          setValue(note.text); setLoadedText(note.text); clearError();
        }}>Carregar versão atual</Button>
      </div>}
      {confirmRemove && <p role="status">{version !== removalVersion ? "A cena mudou. Abra novamente o menu da peça." : "Remover " + label + " da mesa?"}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={() => confirmRemove ? setRemovalVersion(undefined) : setOpen(false)}>
          {(save && note) || confirmRemove ? "Cancelar" : "Fechar"}
        </Button>
        {remove && <Button type="button" variant="destructive" disabled={busy || (confirmRemove && version !== removalVersion)}
          onClick={() => removalVersion !== undefined ? void run(async () => {
            await remove(removalVersion); setOpen(false); setRemovalVersion(undefined); onRemoved?.();
          }) : setRemovalVersion(version)}>
          {confirmRemove ? "Confirmar remoção" : "Remover do mapa"}
        </Button>}
        {note && save && !confirmRemove && <Button type="button" disabled={busy || changed || value.trim() === note.text}
          onClick={() => void run(async () => { await save(value, version); setOpen(false); })}>
          {busy ? "Salvando…" : "Salvar anotação"}
        </Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>{moveRequest && move && <CanvasObjectMoveDialog name={label} move={moveRequest} currentVersion={version} onRestoreFocus={restoreMarkerFocus} close={() => setMoveRequest(undefined)} />}</>;
}
