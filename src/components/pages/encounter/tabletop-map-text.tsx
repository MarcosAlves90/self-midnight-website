"use client";

import { useCallback, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { createPortal, flushSync } from "react-dom";
import { requestMapArt } from "@/lib/tabletop-map-art-client";
import { mapArtTextWidth, maxMapTextLength, parseMapArtPoint, parseMapArtText, type MapArtPoint, type MapArtText } from "@/lib/tabletop-map-art";
import type { MapArtView } from "./tabletop-map-art-layer";
import { EditableMapArt, type MapArtPointerOwnership } from "./tabletop-map-art-object";
import { useTabletopLayer } from "./tabletop-layer-scope";
import { TabletopInlineTextEditor } from "./tabletop-inline-text-editor";
import { TabletopTextFormatting } from "./tabletop-text-formatting";
import { defaultTabletopFontSize, equalTabletopLabelStyle, tabletopFontPixels, tabletopTextPresentation, type TabletopLabelStyle } from "@/lib/tabletop-text-style";

type Editor = { id: string; anchor: MapArtPoint; restoreFocus: (returnFocus?: boolean) => void; original?: MapArtText };

const textClasses = "whitespace-pre-wrap rounded-md border border-white/25 bg-slate-950/90 px-2 py-1 font-semibold leading-snug text-white shadow-sm [overflow-wrap:anywhere]";


export type VisibleTextSize = { width: number; height: number };

function MeasuredMapText({ noteId, onMeasure, ...props }: ComponentProps<"div"> & {
  noteId: string; onMeasure?: (id: string, size?: VisibleTextSize) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !onMeasure) return;
    const measure = () => {
      const width = element.offsetWidth, height = element.offsetHeight;
      if (width > 0 && height > 0) onMeasure(noteId, { width, height });
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : undefined;
    observer?.observe(element);
    return () => { observer?.disconnect(); onMeasure(noteId); };
  }, [noteId, onMeasure]);
  return <div ref={ref} {...props} />;
}

type MapTextProps = {
  tableId: string; view: MapArtView; texts: readonly MapArtText[]; placing: boolean; editing: boolean; stopTool: (returnFocus?: boolean) => void;
  sizes?: Readonly<Record<string, VisibleTextSize>>; onMeasure?: (id: string, size?: VisibleTextSize) => void;
  canAuthor: boolean; selected?: string; select: (id: string) => void; pointerOwnership?: MapArtPointerOwnership;
};

export function TabletopMapText(props: MapTextProps) {
  // Losing table/author scope unmounts drafts and aborts any in-flight UI request.
  // Switching tools as the same author only parks the editor until its tool returns.
  return <MapTextMode key={props.tableId + ":" + (props.canAuthor ? "author" : "view")} {...props}
    placing={props.canAuthor && props.placing} editing={props.canAuthor && props.editing} />;
}

function MapTextMode({ tableId, view, texts, placing, editing, stopTool, selected, select, pointerOwnership, sizes, onMeasure }: MapTextProps) {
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
  const legacyFontSize = Math.min(20, Math.max(12, view.cellSize * 0.31));
  const width = Math.min(Math.max(80, view.cellSize * mapArtTextWidth), Math.max(80, (view.viewport?.width ?? 480) * 0.62));
  const current = draft && texts.find(({ id }) => id === draft.id);
  const editor = draft && <TabletopInlineTextEditor<TabletopLabelStyle | undefined> key={draft.id}
    label={draft.original ? "Editar texto no mapa" : "Adicionar texto ao mapa"} fieldLabel="Texto do mapa" saveLabel="Salvar texto"
    anchor={draft.anchor} view={view} active={editorActive} mapPlane={overlay} cancelRef={cancelRef}
    original={draft.original?.text} initialStyle={draft.original?.style}
    stale={!!draft.original && (!current || !!current.positionLocked || (current.revision ?? 0) !== (draft.original.revision ?? 0))}
    close={(returnFocus, wasActive) => {
      setDraft(undefined);
      if (wasActive && !draft.original) draft.restoreFocus(returnFocus);
      else if (wasActive && returnFocus) requestAnimationFrame(() => draft.restoreFocus(true));
    }} maxLength={maxMapTextLength}
    parseText={parseMapArtText} sameStyle={equalTabletopLabelStyle}
    fieldClassName={textClasses}
    fieldSize={(style, value) => {
      const measured = draft.original ? sizes?.[draft.id] : undefined;
      const fontSize = style ? tabletopFontPixels(style.fontSize, view.cellSize) : legacyFontSize;
      const widthNow = measured?.width ?? width;
      const columns = Math.max(1, Math.floor((widthNow - 18) / (fontSize * 0.72)));
      const lines = value.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / columns)), 0);
      return { width: widthNow, height: value === draft.original?.text && equalTabletopLabelStyle(style, draft.original.style)
        ? measured?.height ?? fontSize * 1.375 * lines + 10 : fontSize * 1.375 * lines + 10 };
    }}
    fieldStyle={(style) => ({
      fontSize: style ? tabletopFontPixels(style.fontSize, view.cellSize) : legacyFontSize,
      ...tabletopTextPresentation(style),
    })}
    renderStyle={(style, change, busy) =>
      <TabletopTextFormatting style={style ?? { fontSize: defaultTabletopFontSize }} change={change} busy={busy} />}
    commit={(text, style, signal) => requestMapArt(tableId, draft.original
      ? { type: "edit-text", target: { kind: "text", id: draft.id, revision: draft.original.revision ?? 0 },
        text, ...(style ? { style } : {}) }
      : { type: "create-text", id: draft.id, anchor: draft.anchor, text, ...(style ? { style } : {}) }, signal)} />;
  return <>
    {texts.map((note) => {
      const key = "text:" + note.id;
      const fontSize = note.style ? tabletopFontPixels(note.style.fontSize, view.cellSize) : legacyFontSize;
      const columns = Math.max(1, Math.floor((width - 18) / (fontSize * 0.72)));
      const lines = note.text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / columns)), 0);
      const height = fontSize * 1.375 * lines + 10;
      const measured = sizes?.[note.id];
      const directEditing = editorActive && draft?.original?.id === note.id;
      const edit = (restoreFocus: Editor["restoreFocus"]) => {
        if (!editing || draft || note.positionLocked || pointerOwnership?.hasOwner()) return;
        select(key);
        flushSync(() => setDraft({ id: note.id, anchor: note.anchor, original: note, restoreFocus }));
      };
      return <EditableMapArt key={note.id} tableId={tableId} view={view} editing={editing && !editorActive} selected={selected === key && !editorActive}
        select={() => select(key)} pointerOwnership={pointerOwnership} positionLocked={note.positionLocked}
        target={{ kind: "text", id: note.id, revision: note.revision ?? 0 }}
        frame={{ ...note.anchor, width: (measured?.width ?? width) / view.cellSize, height: (measured?.height ?? height) / view.cellSize }}
        onEditText={draft || note.positionLocked ? undefined : edit}>
        {({ x, y }, menuHandlers, drag) => <MeasuredMapText noteId={note.id} onMeasure={onMeasure} data-map-text-label={note.id} data-art-select-key={editing ? key : undefined}
          className={textClasses + " absolute w-max " + (directEditing ? "invisible " : "") + (editing && !editorActive ? "pointer-events-auto " + (drag?.onPointerDown ? "cursor-grab touch-none" : "cursor-pointer") : "pointer-events-none") +
            (editing && selected === key ? " ring-2 ring-primary/70" : "")}
          {...drag} style={{ left: view.originX + x * view.cellSize, top: view.originY + y * view.cellSize, maxWidth: width, fontSize, ...tabletopTextPresentation(note.style) }}
          onDoubleClick={!editing || draft || note.positionLocked ? undefined : (event) => {
            event.preventDefault();
            event.stopPropagation();
            const viewport = event.currentTarget.closest<HTMLElement>("[data-map-viewport]");
            edit(() => requestAnimationFrame(() => viewport?.focus({ preventScroll: true })));
          }}
          title={note.text} {...menuHandlers}>{note.text}</MeasuredMapText>}
      </EditableMapArt>;
    })}
    {overlay ? createPortal(tools, overlay) : tools}
    {editorPlane ? createPortal(editor, editorPlane) : editor}
  </>;
}
