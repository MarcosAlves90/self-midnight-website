"use client";

import { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import { createPortal, flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { requestMapArt } from "@/lib/tabletop-map-art-client";
import { mapArtTextWidth, maxMapTextLength, parseMapArtPoint, parseMapArtText, type MapArtPoint, type MapArtText } from "@/lib/tabletop-map-art";
import type { MapArtView } from "./tabletop-map-art-layer";
import { EditableMapArt, type MapArtPointerOwnership } from "./tabletop-map-art-object";
import { useTabletopLayer } from "./tabletop-layer-scope";
import { useTabletopInlineEditorPosition } from "./tabletop-inline-editor-position";

type Editor = { id: string; anchor: MapArtPoint; restoreFocus: () => void; original?: MapArtText };

const textClasses = "whitespace-pre-wrap rounded-md border border-white/25 bg-slate-950/90 px-2 py-1 font-semibold leading-snug text-white shadow-sm [overflow-wrap:anywhere]";

function TextEditor({ tableId, draft, current, close, view, active, mapPlane, cancelRef }: {
  tableId: string; draft: Editor; current?: MapArtText; close: () => void; view: MapArtView; active: boolean; mapPlane?: HTMLElement | null; cancelRef: Ref<() => void>;
}) {
  const fieldId = useId();
  const hintId = useId();
  const [value, setValue] = useState(draft.original?.text ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  const composing = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const text = parseMapArtText(value);
  const stale = !!draft.original && (!current || (current.revision ?? 0) !== (draft.original.revision ?? 0));
  useEffect(() => () => pending.current?.abort(), []);
  const visible = useRef(active);
  useLayoutEffect(() => {
    visible.current = active;
    if (active) field.current?.focus({ preventScroll: true });
    else composing.current = false;
  }, [active]);

  const closeEditor = useCallback(() => {
    close();
    if (visible.current) draft.restoreFocus();
  }, [close, draft]);
  const cancel = useCallback(() => {
    if (visible.current && !pending.current) closeEditor();
  }, [closeEditor]);
  useImperativeHandle(cancelRef, () => cancel, [cancel]);

  async function save() {
    if (!active || !text || stale || pending.current) return;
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

  const { ref: editor, frame } = useTabletopInlineEditorPosition(draft.anchor, view, active, mapPlane);
  return <form ref={editor} aria-label={draft.original ? "Editar texto no mapa" : "Adicionar texto ao mapa"}
    data-map-control="true" data-map-text-editor="true"
    className="pointer-events-auto absolute z-40 grid select-text gap-1.5 overflow-auto rounded-md border border-white/30 bg-slate-950 p-2 shadow-lg"
    style={{ ...frame, display: active ? undefined : "none" }}
    onSubmit={(event) => { event.preventDefault(); event.stopPropagation(); if (!composing.current) void save(); }}
    onKeyDown={(event) => {
      event.stopPropagation();
      if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        cancel();
      } else if (event.key === "Enter" && event.target === field.current && !event.shiftKey) {
        event.preventDefault();
        if (!event.repeat) {
          if (!text && !draft.original) closeEditor();
          else void save();
        }
      }
    }}>
    <label htmlFor={fieldId} className="sr-only">Texto do mapa</label>
    <textarea id={fieldId} ref={field} rows={2} maxLength={maxMapTextLength} enterKeyHint="done"
      aria-describedby={hintId} placeholder="Digite o texto…" readOnly={busy}
      className="w-full resize-none rounded border border-white/20 bg-background px-2 py-1 text-base focus-visible:outline-2 focus-visible:outline-primary"
      value={value} onChange={(event) => setValue(event.target.value)}
      onCompositionStart={() => { composing.current = true; }}
      onCompositionEnd={() => { composing.current = false; }} />
    <p id={hintId} className="sr-only">Enter salva, Shift+Enter quebra a linha, Escape cancela. {value.length}/{maxMapTextLength} caracteres.</p>
    {stale && !busy && <p role="status" className="text-xs">O texto mudou. Feche e abra novamente para editar a versão atual.</p>}
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    <div className="flex flex-wrap justify-end gap-2">
      <Button type="button" variant="outline" size="sm" className="min-h-11" disabled={busy} onClick={cancel}>Cancelar</Button>
      <Button type="submit" size="sm" className="min-h-11" disabled={busy || stale || !text}>{busy ? "Salvando…" : "Salvar texto"}</Button>
    </div>
  </form>;
}

type MapTextProps = {
  tableId: string; view: MapArtView; texts: readonly MapArtText[]; placing: boolean; editing: boolean; stopTool: () => void;
  canAuthor: boolean; selected?: string; select: (id: string) => void; pointerOwnership?: MapArtPointerOwnership;
};

export function TabletopMapText(props: MapTextProps) {
  // Losing table/author scope unmounts drafts and aborts any in-flight UI request.
  // Switching tools as the same author only parks the editor until its tool returns.
  return <MapTextMode key={props.tableId + ":" + (props.canAuthor ? "author" : "view")} {...props}
    placing={props.canAuthor && props.placing} editing={props.canAuthor && props.editing} />;
}

function MapTextMode({ tableId, view, texts, placing, editing, stopTool, selected, select, pointerOwnership }: MapTextProps) {
  const overlay = useTabletopLayer()?.overlay;
  // Only the editor moves above the workspace HUD; the map remains interactive elsewhere.
  const editorPlane = overlay?.closest("[data-encounter-workspace]") ?? overlay;
  const surface = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const [draft, setDraft] = useState<Editor>();
  const editorActive = !!draft && (draft.original ? editing : placing);
  const attachSurface = useCallback((node: HTMLDivElement | null) => {
    surface.current = node;
    node?.focus({ preventScroll: true });
  }, []);

  function start(clientX: number, clientY: number) {
    const bounds = surface.current?.getBoundingClientRect();
    if (!bounds || !bounds.width || !bounds.height || view.cellSize <= 0) return;
    const anchor = parseMapArtPoint({
      x: (clientX - bounds.left - view.originX) / view.cellSize,
      y: (clientY - bounds.top - view.originY) / view.cellSize,
    });
    if (anchor) flushSync(() => setDraft({ id: crypto.randomUUID(), anchor, restoreFocus: stopTool }));
  }

  const tools = <>
    {placing && <div ref={attachSurface} role="group" tabIndex={0} data-map-control="true" data-map-art-hit-area="true"
      aria-label="Texto no mapa. Clique ou toque para escolher a posição. Enter coloca no centro; Esc sai."
      className="pointer-events-auto absolute inset-0 z-[35] touch-none cursor-crosshair focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
      onClick={(event) => { event.stopPropagation(); if (!draft) start(event.clientX, event.clientY); }}
      onKeyDown={(event) => {
        if ((event.key === "Enter" && draft) || (event.key !== "Enter" && event.key !== "Escape")) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "Escape") {
          if (draft && !draft.original) cancelRef.current?.();
          else stopTool();
          return;
        }
        const bounds = surface.current?.getBoundingClientRect();
        if (bounds) start(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
      }} />}
    {placing && !!draft?.original && <p role="status" className="pointer-events-none absolute left-3 top-16 z-40 rounded bg-slate-950 p-2 text-xs">
      Volte para Cursor para terminar a edição de texto.
    </p>}
  </>;
  const editor = draft && <TextEditor key={draft.id} tableId={tableId} draft={draft} view={view}
    active={editorActive} mapPlane={overlay} cancelRef={cancelRef} current={texts.find(({ id }) => id === draft.id)}
    close={() => setDraft(undefined)} />;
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
        onEditText={draft ? undefined : (restoreFocus) => flushSync(() => setDraft({ id: note.id, anchor: note.anchor, original: note, restoreFocus }))}>
        {({ x, y }, showMenu, drag) => <div data-map-text-label={note.id} data-art-select-key={editing ? key : undefined}
          className={textClasses + " absolute w-max " + (editing ? "pointer-events-auto " + (drag?.onPointerDown ? "cursor-grab touch-none" : "cursor-pointer") : "pointer-events-none") +
            (editing && selected === key ? " ring-2 ring-primary/70" : "")}
          {...drag} style={{ left: view.originX + x * view.cellSize, top: view.originY + y * view.cellSize, maxWidth: width, fontSize }}
          title={note.text} onContextMenu={editing ? showMenu : undefined}>{note.text}</div>}
      </EditableMapArt>;
    })}
    {overlay ? createPortal(tools, overlay) : tools}
    {editorPlane ? createPortal(editor, editorPlane) : editor}
  </>;
}
