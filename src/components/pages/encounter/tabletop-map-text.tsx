"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { createPortal, flushSync } from "react-dom";
import { requestMapArt } from "@/lib/tabletop-map-art-client";
import { mapArtTextWidth, maxMapTextLength, parseMapArtPoint, parseMapArtText, type MapArtPoint, type MapArtText } from "@/lib/tabletop-map-art";
import type { MapArtView } from "./tabletop-map-art-layer";
import { EditableMapArt, type MapArtPointerOwnership } from "./tabletop-map-art-object";
import { useTabletopLayer } from "./tabletop-layer-scope";
import { TabletopInlineTextEditor } from "./tabletop-inline-text-editor";
import { TabletopTextFormatting } from "./tabletop-text-formatting";
import { defaultTabletopFontSize, equalTabletopLabelStyle, parseTabletopLabelStyle, tabletopFontPixels, tabletopTextPresentation, type TabletopLabelStyle } from "@/lib/tabletop-text-style";

const textDeliveryTimeoutMs = 20_000;

type PendingText = MapArtText & { acceptedAt: number; replaces?: number };

const unverifiedSave = "O servidor não confirmou este texto. Aguarde a sincronização antes de tentar novamente.";
const createConflict = "O texto já foi salvo com outro conteúdo. Copie seu rascunho e edite o texto no mapa.";

async function readTextReceipt(response: Response, id: string): Promise<MapArtText> {
  const body: unknown = await response.json?.().catch(() => undefined);
  const receipt = body && typeof body === "object" && "textReceipt" in body ? body.textReceipt : undefined;
  if (!receipt || typeof receipt !== "object") throw new Error(unverifiedSave);
  const value = receipt as Record<string, unknown>;
  const anchor = parseMapArtPoint(value.anchor), text = parseMapArtText(value.text);
  const style = value.style === undefined ? undefined : parseTabletopLabelStyle(value.style);
  if (value.id !== id || !anchor || !text || typeof value.revision !== "number" ||
    !Number.isSafeInteger(value.revision) || value.revision < 0 || style === null ||
    (value.presentation !== undefined && value.presentation !== "plain") ||
    (value.positionLocked !== undefined && value.positionLocked !== true)) throw new Error(unverifiedSave);
  return { id, anchor, text, revision: value.revision, ...(style ? { style } : {}),
    ...(value.presentation === "plain" ? { presentation: "plain" } : {}),
    ...(value.positionLocked === true ? { positionLocked: true } : {}) };
}

function sameTextSubmission(a: MapArtText, b: MapArtText) {
  return a.text === b.text && a.anchor.x === b.anchor.x && a.anchor.y === b.anchor.y && equalTabletopLabelStyle(a.style, b.style);
}

type Editor = { id: string; anchor: MapArtPoint; restoreFocus: (returnFocus?: boolean) => void; original?: MapArtText };

const textClasses = "whitespace-pre-wrap border px-2 py-1 font-semibold leading-snug text-white [overflow-wrap:anywhere] ";
const plainText = textClasses + "border-transparent bg-transparent [text-shadow:0_1px_2px_#020617,0_0_4px_#020617]";
const legacyText = textClasses + "rounded-md border-white/25 bg-slate-950/90 shadow-sm";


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
  manifestStatus?: "loading" | "ready" | "stale" | "unavailable" | "denied"; retryManifest?: () => void;
  canAuthor: boolean; selected?: string; select: (id: string) => void; pointerOwnership?: MapArtPointerOwnership;
};

export function TabletopMapText(props: MapTextProps) {
  // Losing table/author scope unmounts drafts and aborts any in-flight UI request.
  // Switching tools as the same author only parks the editor until its tool returns.
  return <MapTextMode key={props.tableId + ":" + (props.canAuthor ? "author" : "view")} {...props}
    placing={props.canAuthor && props.placing} editing={props.canAuthor && props.editing} />;
}

function MapTextMode({ tableId, view, texts, placing, editing, stopTool, selected, select, pointerOwnership, sizes, onMeasure, manifestStatus, retryManifest }: MapTextProps) {
  const layers = useTabletopLayer();
  const overlay = layers?.overlay;
  // Only the editor moves above the workspace HUD; the map remains interactive elsewhere.
  const editorPlane = overlay?.closest("[data-encounter-workspace]") ?? overlay;
  const surface = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const [draft, setDraft] = useState<Editor>();
  const [awaiting, setAwaiting] = useState<readonly PendingText[]>([]);
  const [deliveryTimedOut, setDeliveryTimedOut] = useState(false);
  const issuedCreate = useRef<{ id: string; at: number } | undefined>(undefined);
  const observedCreate = useRef<MapArtText | undefined>(undefined);
  const observedEdit = useRef<MapArtText | undefined>(undefined);
  useLayoutEffect(() => {
    if (!draft) return;
    const verified = texts.find(({ id }) => id === draft.id);
    if (verified && !draft.original) observedCreate.current = verified;
    else if (verified && draft.original && (verified.revision ?? 0) > (draft.original.revision ?? 0)) {
      observedEdit.current = verified;
    }
  }, [draft, texts]);
  const pending = useMemo(() => awaiting.filter((item) => {
    const canonical = texts.find(({ id }) => item.id === id);
    return item.replaces === undefined ? !canonical : !!canonical && (canonical.revision ?? 0) <= item.replaces;
  }), [awaiting, texts]);
  // Discard confirmed records in the same render; later authoritative deletion
  // cannot expose an older pending record again.
  if (pending.length !== awaiting.length) setAwaiting(pending);
  useEffect(() => {
    if (!pending.length) return;
    const nextDeadline = Math.min(...pending.map(({ acceptedAt }) => acceptedAt + textDeliveryTimeoutMs));
    const timer = setTimeout(() => {
      // A missing snapshot is not proof of a current shared object. Stop
      // painting an unconfirmed record without replaying the creation.
      setAwaiting((old) => old.filter(({ acceptedAt }) => acceptedAt + textDeliveryTimeoutMs > Date.now()));
      setDeliveryTimedOut(true);
    }, Math.max(0, nextDeadline - Date.now()));
    return () => clearTimeout(timer);
  }, [pending]);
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
    contextLabel={draft.original ? "Texto · " + draft.original.text : "Novo texto"}
    anchor={draft.anchor} view={view} active={editorActive} mapPlane={overlay} cancelRef={cancelRef}
    original={draft.original?.text} initialStyle={draft.original?.style}
    stale={!!draft.original && (!current || !!current.positionLocked || (current.revision ?? 0) !== (draft.original.revision ?? 0))}
    close={(returnFocus, wasActive) => {
      setDraft(undefined);
      if (wasActive && !draft.original) draft.restoreFocus(returnFocus);
      else if (wasActive && returnFocus) requestAnimationFrame(() => draft.restoreFocus(true));
    }} maxLength={maxMapTextLength}
    parseText={parseMapArtText} sameStyle={equalTabletopLabelStyle}
    fieldClassName={!draft.original || draft.original.presentation === "plain" ? plainText : legacyText}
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
    renderStyle={(style, change, busy, formatting) =>
      <TabletopTextFormatting style={style ?? { fontSize: defaultTabletopFontSize }} change={change} busy={busy} {...formatting} />}
    commit={async (text, style, signal) => {
      if (draft.original) {
        const replaces = draft.original.revision ?? 0;
        const submitted = { ...draft.original, text, ...(style ? { style } : {}) };
        let accepted;
        try {
          const response = await requestMapArt(tableId, {
            type: "edit-text", target: { kind: "text", id: draft.id, revision: replaces },
            text, ...(style ? { style } : {}),
          }, signal);
          accepted = await readTextReceipt(response, draft.id);
        } catch (error) {
          const verified = observedEdit.current;
          if (verified?.id === draft.id && sameTextSubmission(verified, submitted)) return;
          throw error;
        }
        if (!sameTextSubmission(accepted, submitted)) throw new Error(unverifiedSave);
        if (!signal.aborted && (accepted.revision ?? 0) > replaces) {
          setAwaiting((old) => [...old, { ...accepted, replaces, acceptedAt: Date.now() }]);
        }
        return;
      }
      const item: MapArtText = { id: draft.id, anchor: draft.anchor, text, presentation: "plain", ...(style ? { style } : {}) };
      // Verified snapshots may prove an earlier attempt succeeded despite a
      // lost response. A newer draft must not be mistaken for that submission.
      const observed = () => observedCreate.current?.id === item.id ? observedCreate.current : undefined;
      const already = observed();
      if (already) {
        if (!sameTextSubmission(already, item)) throw new Error(createConflict);
        return;
      }
      if (issuedCreate.current?.id !== item.id) issuedCreate.current = { id: item.id, at: Date.now() };
      let accepted;
      try {
        const response = await requestMapArt(tableId, { type: "create-text", ...item, issuedAt: issuedCreate.current.at }, signal);
        accepted = await readTextReceipt(response, item.id);
      } catch (error) {
        const verified = observed();
        if (!verified) throw error;
        if (!sameTextSubmission(verified, item)) throw new Error(createConflict);
        return;
      }
      if (!sameTextSubmission(accepted, item)) throw new Error(createConflict);
      if (!signal.aborted && !observed()) setAwaiting((old) => [...old, { ...accepted, acceptedAt: Date.now() }]);
    }} />;
  return <>
    {pending.filter(({ replaces }) => replaces === undefined).map((item, index) => <div key={item.id} data-map-pending-text={item.id} aria-hidden="true"
      className={plainText + " pointer-events-none absolute w-max outline outline-dashed outline-primary/70"}
      style={{ left: view.originX + item.anchor.x * view.cellSize, top: view.originY + item.anchor.y * view.cellSize,
        maxWidth: width, fontSize: item.style ? tabletopFontPixels(item.style.fontSize, view.cellSize) : legacyFontSize,
        zIndex: layers ? (layers.order.length + index + 1) * 2 : undefined,
        ...tabletopTextPresentation(item.style) }}>{item.text}</div>)}
    {pending.length > 0 && <span role="status" className="sr-only">Aguardando a sincronização do texto no mapa.</span>}
    {texts.map((note) => {
      const key = "text:" + note.id;
      const pendingEdit = pending.find(({ id, replaces }) => id === note.id && replaces !== undefined);
      const painted = pendingEdit ?? note;
      const fontSize = painted.style ? tabletopFontPixels(painted.style.fontSize, view.cellSize) : legacyFontSize;
      const columns = Math.max(1, Math.floor((width - 18) / (fontSize * 0.72)));
      const lines = painted.text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / columns)), 0);
      const height = fontSize * 1.375 * lines + 10;
      const measured = sizes?.[note.id];
      const directEditing = editorActive && draft?.id === note.id;
      const editable = editing && !editorActive && !pendingEdit;
      const edit = (restoreFocus: Editor["restoreFocus"]) => {
        if (!editing || draft || note.positionLocked || pointerOwnership?.hasOwner()) return;
        select(key);
        flushSync(() => setDraft({ id: note.id, anchor: note.anchor, original: note, restoreFocus }));
      };
      return <EditableMapArt key={note.id} tableId={tableId} view={view} selectionName={note.text} editing={editable} selected={selected === key && editable}
        select={() => select(key)} pointerOwnership={pointerOwnership} positionLocked={note.positionLocked}
        target={{ kind: "text", id: note.id, revision: note.revision ?? 0 }}
        frame={{ ...note.anchor, width: (measured?.width ?? width) / view.cellSize, height: (measured?.height ?? height) / view.cellSize }}
        onEditText={draft || note.positionLocked || pendingEdit ? undefined : edit}>
        {({ x, y }, menuHandlers, drag) => <MeasuredMapText noteId={note.id} onMeasure={onMeasure} data-map-text-label={pendingEdit ? undefined : note.id}
          data-map-pending-text={pendingEdit?.id} aria-hidden={pendingEdit ? true : undefined} data-art-select-key={editable ? key : undefined}
          className={(painted.presentation === "plain" ? plainText : legacyText) + " absolute w-max " + (directEditing ? "invisible " : "") + (editable ? "pointer-events-auto " + (drag?.onPointerDown ? "cursor-grab touch-none active:cursor-grabbing" : "cursor-pointer") : "pointer-events-none") +
            (editable && selected === key ? " ring-2 ring-primary/70" : "") + (pendingEdit ? " outline outline-dashed outline-primary/70" : "")}
          {...drag} style={{ left: view.originX + x * view.cellSize, top: view.originY + y * view.cellSize, maxWidth: width, fontSize, ...tabletopTextPresentation(painted.style) }}

          title={pendingEdit ? undefined : note.text} {...menuHandlers}>{painted.text}</MeasuredMapText>}
      </EditableMapArt>;
    })}
    {(deliveryTimedOut || (manifestStatus && manifestStatus !== "ready" && (manifestStatus !== "loading" || placing))) && (
      <div className="pointer-events-none absolute left-3 top-16 z-40 max-w-[65%] rounded-md border bg-background px-2 py-1 text-xs shadow-md" data-map-control="true" data-tabletop-zone="text-notice">
        <p role={manifestStatus === "loading" && !deliveryTimedOut ? "status" : "alert"}>
          {manifestStatus === "loading" ? "Carregando textos do mapa…"
            : manifestStatus === "denied" ? "Você não tem acesso aos textos do mapa."
            : manifestStatus === "stale" ? "Os textos do mapa ainda não estão atualizados."
            : deliveryTimedOut ? "Não foi possível confirmar a exibição do texto. Reconecte para verificar."
            : "Não foi possível carregar os textos do mapa."}
        </p>
        {manifestStatus !== "loading" && retryManifest && <button type="button" onClick={() => { setDeliveryTimedOut(false); retryManifest(); }}
          className="pointer-events-auto min-h-11 text-primary underline focus-visible:outline-2">Reconectar textos</button>}
      </div>
    )}
    {overlay ? createPortal(tools, overlay) : tools}
    {editorPlane ? createPortal(editor, editorPlane) : editor}
  </>;
}
