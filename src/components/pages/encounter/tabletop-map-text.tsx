"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { requestMapArt } from "@/lib/tabletop-map-art-client";
import { mapArtTextWidth, maxMapTextLength, parseMapArtPoint, parseMapArtText, type MapArtPoint, type MapArtText } from "@/lib/tabletop-map-art";
import type { MapArtView } from "./tabletop-map-art-layer";
import { EditableMapArt, type MapArtPointerOwnership } from "./tabletop-map-art-object";
import { useTabletopLayer } from "./tabletop-layer-scope";

type Editor = { id: string; anchor: MapArtPoint; restoreFocus: () => void; original?: MapArtText };

const textClasses = "whitespace-pre-wrap rounded-md border border-white/25 bg-slate-950/90 px-2 py-1 font-semibold leading-snug text-white shadow-sm [overflow-wrap:anywhere]";

function TextEditor({ tableId, draft, current, close }: {
  tableId: string; draft: Editor; current?: MapArtText; close: () => void;
}) {
  const fieldId = useId();
  const hintId = useId();
  const [value, setValue] = useState(draft.original?.text ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  const restoreOnClose = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const text = parseMapArtText(value);
  const stale = !!draft.original && (!current || (current.revision ?? 0) !== (draft.original.revision ?? 0));
  useEffect(() => () => pending.current?.abort(), []);

  function closeEditor() {
    restoreOnClose.current = true;
    close();
  }

  async function save() {
    if (!text || stale || pending.current) return;
    if (text === draft.original?.text) { closeEditor(); return; }
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    setError("");
    try {
      await requestMapArt(tableId, draft.original ? {
        type: "edit-text", target: { kind: "text", id: draft.id, revision: draft.original.revision ?? 0 }, text,
      } : { type: "create-text", id: draft.id, anchor: draft.anchor, text }, request.signal);
      if (!request.signal.aborted) closeEditor();
    } catch (cause) {
      if (!request.signal.aborted) setError(cause instanceof Error ? cause.message : "Não foi possível salvar o texto.");
    } finally {
      pending.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }

  return <Dialog open onOpenChange={(open) => { if (!open && !pending.current) closeEditor(); }}>
    <DialogContent data-map-control="true" showCloseButton={false} className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      onOpenAutoFocus={(event) => { event.preventDefault(); field.current?.focus(); }}
      onCloseAutoFocus={(event) => { event.preventDefault(); if (restoreOnClose.current) draft.restoreFocus(); }}>
      <DialogTitle>{draft.original ? "Editar texto no mapa" : "Adicionar texto ao mapa"}</DialogTitle>
      <DialogDescription>O texto fica visível para quem tem acesso à mesa.</DialogDescription>
      <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <label htmlFor={fieldId} className="text-sm font-medium">Texto do mapa</label>
        <textarea id={fieldId} ref={field} rows={3} maxLength={maxMapTextLength} aria-describedby={hintId}
          className="min-h-24 w-full resize-y rounded-md border bg-background p-2 text-base focus-visible:outline-2 focus-visible:outline-primary"
          value={value} disabled={busy} onChange={(event) => setValue(event.target.value)} />
        <p id={hintId} className="text-right text-xs text-muted-foreground">{value.length}/{maxMapTextLength} caracteres</p>
        {stale && !busy && <p role="status" className="text-sm">O texto mudou. Feche e abra novamente para editar a versão atual.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={closeEditor}>Cancelar</Button>
          <Button type="submit" className="min-h-11" disabled={busy || stale || !text}>{busy ? "Salvando…" : "Salvar texto"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

type MapTextProps = {
  tableId: string; view: MapArtView; texts: readonly MapArtText[]; placing: boolean; editing: boolean; stopTool: () => void;
  selected?: string; select: (id: string) => void; pointerOwnership?: MapArtPointerOwnership;
};

export function TabletopMapText(props: MapTextProps) {
  // Draft lifetime belongs to the current table and authoring mode, not to a
  // post-render effect. Switching tool/table or losing permission discards it.
  return <MapTextMode key={props.tableId + ":" + (props.placing ? "place" : props.editing ? "edit" : "view")} {...props} />;
}

function MapTextMode({ tableId, view, texts, placing, editing, stopTool, selected, select, pointerOwnership }: MapTextProps) {
  const overlay = useTabletopLayer()?.overlay;
  const surface = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<Editor>();
  useEffect(() => { if (placing) surface.current?.focus({ preventScroll: true }); }, [placing]);

  function start(clientX: number, clientY: number) {
    const bounds = surface.current?.getBoundingClientRect();
    if (!bounds || !bounds.width || !bounds.height || view.cellSize <= 0) return;
    const anchor = parseMapArtPoint({
      x: (clientX - bounds.left - view.originX) / view.cellSize,
      y: (clientY - bounds.top - view.originY) / view.cellSize,
    });
    if (anchor) setDraft({ id: crypto.randomUUID(), anchor, restoreFocus: stopTool });
  }

  const tools = <>
    {placing && <div ref={surface} role="group" tabIndex={0} data-map-control="true" data-map-art-hit-area="true"
      aria-label="Texto no mapa. Clique ou toque para escolher a posição. Enter coloca no centro; Esc sai."
      className="pointer-events-auto absolute inset-0 z-[35] touch-none cursor-crosshair focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
      onClick={(event) => { event.stopPropagation(); if (!draft) start(event.clientX, event.clientY); }}
      onKeyDown={(event) => {
        if (draft || (event.key !== "Enter" && event.key !== "Escape")) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "Escape") { stopTool(); return; }
        const bounds = surface.current?.getBoundingClientRect();
        if (bounds) start(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
      }} />}
    {draft && (placing || editing) && <TextEditor key={draft.id} tableId={tableId} draft={draft}
      current={texts.find(({ id }) => id === draft.id)}
      close={() => setDraft(undefined)} />}
  </>;
  const fontSize = Math.min(20, Math.max(12, view.cellSize * 0.31));
  const width = Math.min(Math.max(80, view.cellSize * mapArtTextWidth), Math.max(80, (view.viewport?.width ?? 480) * 0.62));
  return <>
    {texts.map((note) => {
      const key = "text:" + note.id;
      const columns = Math.max(1, Math.floor((width - 18) / (fontSize * 0.72)));
      const lines = note.text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / columns)), 0);
      const height = fontSize * 1.375 * lines + 10;
      return <EditableMapArt key={note.id} tableId={tableId} view={view} editing={editing} selected={selected === key}
        select={() => select(key)} pointerOwnership={pointerOwnership} positionLocked={note.positionLocked}
        target={{ kind: "text", id: note.id, revision: note.revision ?? 0 }}
        frame={{ ...note.anchor, width: width / view.cellSize, height: height / view.cellSize }}
        onEditText={(restoreFocus) => setDraft({ id: note.id, anchor: note.anchor, original: note, restoreFocus })}>
        {({ x, y }, showMenu, drag) => <div data-map-text-label={note.id} data-art-select-key={editing ? key : undefined}
          className={textClasses + " absolute w-max " + (editing ? "pointer-events-auto " + (drag?.onPointerDown ? "cursor-grab touch-none" : "cursor-pointer") : "pointer-events-none") +
            (editing && selected === key ? " ring-2 ring-primary/70" : "")}
          {...drag} style={{ left: view.originX + x * view.cellSize, top: view.originY + y * view.cellSize, maxWidth: width, fontSize }}
          title={note.text} onContextMenu={editing ? showMenu : undefined}>{note.text}</div>}
      </EditableMapArt>;
    })}
    {overlay ? createPortal(tools, overlay) : tools}
  </>;
}
