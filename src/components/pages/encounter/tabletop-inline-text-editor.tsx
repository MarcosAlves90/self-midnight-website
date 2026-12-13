"use client";

import { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState,
  type CSSProperties, type ReactNode, type Ref } from "react";
import { Button } from "@/components/ui/button";
import type { MapArtPoint } from "@/lib/tabletop-map-art";
import type { MapArtView } from "./tabletop-map-art-layer";
import { useTabletopInlineEditorPosition } from "./tabletop-inline-editor-position";

export function TabletopInlineTextEditor<Style>({
  label, fieldLabel, saveLabel, original, initialStyle, anchor, close, view, active, stale,
  mapPlane, cancelRef, maxLength, parseText, sameStyle, commit, renderStyle, fieldStyle, editorWidth,
}: {
  label: string; fieldLabel: string; saveLabel: string; original?: string;
  initialStyle: Style; anchor: MapArtPoint; close: (returnFocus: boolean, wasActive: boolean) => void;
  view: MapArtView; active: boolean; stale: boolean; mapPlane?: HTMLElement | null; cancelRef?: Ref<() => void>;
  maxLength: number; parseText: (value: string) => string | null; sameStyle: (a: Style, b: Style) => boolean;
  commit: (text: string, style: Style, signal: AbortSignal) => Promise<unknown>;
  renderStyle?: (style: Style, changeStyle: (value: Style) => void, busy: boolean) => ReactNode;
  fieldStyle?: (style: Style) => CSSProperties;
  editorWidth?: (style: Style) => number;
}) {
  const fieldId = useId();
  const hintId = useId();
  const [value, setValue] = useState(original ?? "");
  const [style, setStyle] = useState(initialStyle);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  const composing = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const text = parseText(value);
  useEffect(() => () => pending.current?.abort(), []);
  const visible = useRef(active);
  useLayoutEffect(() => {
    visible.current = active;
    if (active) field.current?.focus({ preventScroll: true });
    else composing.current = false;
  }, [active]);

  const { ref: editor, frame } = useTabletopInlineEditorPosition(anchor, view, active, mapPlane, editorWidth?.(style));

  const closeEditor = useCallback((explicit: boolean) => {
    const form = editor.current;
    const owner = form?.ownerDocument;
    const target = owner?.activeElement;
    // Async completion must not pull focus back from a different enabled control.
    const returnFocus = visible.current && (explicit || !target || target === owner?.body || !!form?.contains(target));
    close(returnFocus, visible.current);
  }, [close, editor]);
  const cancel = useCallback(() => {
    if (visible.current && !pending.current) closeEditor(true);
  }, [closeEditor]);
  useImperativeHandle(cancelRef, () => cancel, [cancel]);

  async function save() {
    if (!active || text === null || stale || pending.current) return;
    if (text === original && sameStyle(style, initialStyle)) { closeEditor(true); return; }
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    setError("");
    try {
      await commit(text, style, request.signal);
      if (!request.signal.aborted) closeEditor(false);
    } catch (cause) {
      if (!request.signal.aborted) setError(cause instanceof Error ? cause.message : "Não foi possível salvar o texto.");
    } finally {
      pending.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }

  return <form ref={editor} aria-label={label}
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
          if (!value.trim() && original === undefined && text === null) cancel();
          else void save();
        }
      }
    }}>
    <label htmlFor={fieldId} className="sr-only">{fieldLabel}</label>
    <textarea id={fieldId} ref={field} rows={2} maxLength={maxLength} enterKeyHint="done"
      aria-describedby={hintId} placeholder="Digite o texto…" readOnly={busy}
      className="w-full resize-none rounded border border-white/20 bg-background px-2 py-1 text-base focus-visible:outline-2 focus-visible:outline-primary"
      style={fieldStyle?.(style)} value={value} onChange={(event) => setValue(event.target.value)}
      onCompositionStart={() => { composing.current = true; }}
      onCompositionEnd={() => { composing.current = false; }} />
    <p id={hintId} className="sr-only">Enter salva, Shift+Enter quebra a linha, Escape cancela. {value.length}/{maxLength} caracteres.</p>
    {stale && !busy && <p role="status" className="text-xs">O texto mudou. Feche e abra novamente para editar a versão atual.</p>}
    {renderStyle?.(style, setStyle, busy)}
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    <div className="flex flex-wrap justify-end gap-2">
      <Button type="button" variant="outline" size="sm" className="min-h-11" disabled={busy} onClick={cancel}>Cancelar</Button>
      <Button type="submit" size="sm" className="min-h-11" disabled={busy || stale || text === null}>{busy ? "Salvando…" : saveLabel}</Button>
    </div>
  </form>;
}
