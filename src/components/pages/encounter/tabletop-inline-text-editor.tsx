"use client";

import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MapArtPoint } from "@/lib/tabletop-map-art";
import type { MapArtView } from "./tabletop-map-art-layer";
import { useTabletopDirectEditorPosition } from "./tabletop-direct-editor-position";

export function TabletopInlineTextEditor<Style>({
  label,
  fieldLabel,
  saveLabel,
  original,
  initialStyle,
  anchor,
  close,
  view,
  active,
  stale,
  mapPlane,
  cancelRef,
  maxLength,
  parseText,
  sameStyle,
  commit,
  renderStyle,
  fieldStyle,
  fieldSize,
  fieldClassName,
}: {
  label: string;
  fieldLabel: string;
  saveLabel: string;
  original?: string;
  initialStyle: Style;
  anchor: MapArtPoint;
  close: (returnFocus: boolean, wasActive: boolean) => void;
  view: MapArtView;
  active: boolean;
  stale: boolean;
  mapPlane?: HTMLElement | null;
  cancelRef?: Ref<() => void>;
  maxLength: number;
  parseText: (value: string) => string | null;
  sameStyle: (a: Style, b: Style) => boolean;
  commit: (text: string, style: Style, signal: AbortSignal) => Promise<unknown>;
  renderStyle?: (
    style: Style,
    changeStyle: (value: Style) => void,
    busy: boolean,
  ) => ReactNode;
  fieldStyle?: (style: Style) => CSSProperties;
  fieldSize: (style: Style, value: string) => { width: number; height: number };
  fieldClassName?: string;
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
  const dirty = original === undefined ? !!value.trim() : value !== original || !sameStyle(style, initialStyle);
  const visible = useRef(active);
  const requested = fieldSize(style, value);
  const { editor, controls, frame } = useTabletopDirectEditorPosition(
    anchor,
    view,
    active,
    requested,
    mapPlane,
  );
  const fitted = frame?.fitted;

  useEffect(() => () => pending.current?.abort(), []);
  useLayoutEffect(() => {
    visible.current = active;
    if (active) {
      const input = field.current;
      if (input) {
        input.focus({ preventScroll: true });
        input.setSelectionRange(input.value.length, input.value.length);
      }
    } else composing.current = false;
  }, [active]);

  const closeEditor = useCallback(
    (explicit: boolean, outside = false) => {
      const form = editor.current;
      const owner = form?.ownerDocument;
      const target = owner?.activeElement;
      const returnFocus =
        visible.current &&
        !outside &&
        (explicit ||
          !target ||
          target === owner?.body ||
          !!form?.contains(target));
      close(returnFocus, visible.current);
    },
    [close, editor],
  );
  const cancel = useCallback(() => {
    if (visible.current && !pending.current) closeEditor(true);
  }, [closeEditor]);
  useImperativeHandle(cancelRef, () => cancel, [cancel]);

  const save = useCallback(
    async (outside = false) => {
      if (!active || stale || pending.current || composing.current) return;
      if (original === undefined && !value.trim()) {
        closeEditor(!outside, outside);
        return;
      }
      if (text === null) return;
      if (
        original !== undefined &&
        text === parseText(original) &&
        sameStyle(style, initialStyle)
      ) {
        closeEditor(!outside, outside);
        return;
      }
      const request = new AbortController();
      pending.current = request;
      setBusy(true);
      setError("");
      try {
        await commit(text, style, request.signal);
        if (!request.signal.aborted) closeEditor(false, outside);
      } catch (cause) {
        if (!request.signal.aborted)
          setError(
            cause instanceof Error
              ? cause.message
              : "Não foi possível salvar o texto.",
          );
      } finally {
        pending.current = null;
        if (!request.signal.aborted) setBusy(false);
      }
    },
    [
      active,
      stale,
      text,
      value,
      original,
      parseText,
      sameStyle,
      style,
      initialStyle,
      commit,
      closeEditor,
    ],
  );

  useEffect(() => {
    const form = editor.current;
    const document = form?.ownerDocument;
    if (!form || !document || !active) return;
    const outside = (event: PointerEvent) => {
      if (event.button !== 0 || event.composedPath().includes(form)) return;
      // Camera and mobile navigation are not attempts to submit the draft.
      if (
        event.target instanceof Element &&
        (event.target.closest('[data-tabletop-zone="camera"],[data-tabletop-zone="mobile-commands"],[data-mobile-panel-layout],[data-tabletop-panel-dock][data-position="camera"],[data-tabletop-exit]') ||
          document.querySelector('[data-tabletop-exit][role="alertdialog"]'))
      )
        return;
      void save(true);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [active, editor, save]);

  return (
    <form
      ref={editor}
      aria-label={label}
      data-map-control="true"
      data-map-text-editor="true"
      data-map-text-active={active ? "" : undefined}
      data-tabletop-draft-dirty={dirty || undefined}
      data-tabletop-write-pending={busy || undefined}
      className="pointer-events-none absolute z-40 select-text"
      style={{
        left: frame?.left,
        top: frame?.top,
        width: frame?.width,
        height: frame?.height,
        display: active ? undefined : "none",
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void save();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (
          composing.current ||
          event.nativeEvent.isComposing ||
          event.keyCode === 229
        )
          return;
        if (event.key === "Escape") {
          event.preventDefault();
          cancel();
        } else if (
          event.key === "Enter" &&
          event.target === field.current &&
          (event.ctrlKey || event.metaKey)
        ) {
          event.preventDefault();
          if (!event.repeat) void save();
        }
      }}
    >
      <label htmlFor={fieldId} className="sr-only">
        {fieldLabel}
      </label>
      <textarea
        id={fieldId}
        ref={field}
        maxLength={maxLength}
        enterKeyHint="enter"
        aria-describedby={hintId}
        placeholder="Digite o texto…"
        readOnly={busy || stale}
        className={
          "pointer-events-auto size-full resize-none overflow-auto whitespace-pre-wrap border leading-snug focus-visible:outline-2 focus-visible:outline-primary " +
          (fieldClassName ?? "rounded-md bg-background px-2 py-1")
        }
        style={fieldStyle?.(style)}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={() => {
          composing.current = false;
        }}
      />
      <p id={hintId} className="sr-only">
        Enter quebra a linha, Control ou Command mais Enter salva, Escape
        cancela. {value.length}/{maxLength} caracteres.
      </p>
      <div
        ref={controls}
        data-map-text-toolbar=""
        aria-label="Formatação e edição"
        role="group"
        className="pointer-events-auto absolute grid gap-1 overflow-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-lg"
        style={{
          left: frame?.toolbarLeft,
          top: frame?.toolbarTop,
          width: frame?.toolbarWidth || 104,
          maxHeight: frame?.toolbarMaxHeight,
          visibility: frame?.toolbarWidth ? undefined : "hidden",
        }}
      >
        <div
          data-map-text-toolbar-body=""
          className={
            "flex min-w-0 items-start gap-1 " +
            (frame && frame.toolbarWidth < 220
              ? "flex-col"
              : "flex-row-reverse")
          }
        >
          <div
            className={
              "flex shrink-0 flex-wrap items-center gap-1 bg-popover " +
              (frame && frame.toolbarWidth >= 104 ? "sticky top-0 z-10" : "")
            }
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label="Cancelar"
              title="Cancelar"
              disabled={busy}
              onClick={cancel}
            >
              <X aria-hidden="true" />
            </Button>
            <Button
              type="submit"
              size="icon"
              className="size-11"
              aria-label={busy ? "Salvando…" : saveLabel}
              title={saveLabel}
              disabled={busy || stale || text === null}
            >
              <Check aria-hidden="true" />
            </Button>
          </div>
          <div className="min-w-0 flex-1">
            {renderStyle?.(style, setStyle, busy || stale)}
          </div>
        </div>
        {fitted && (
          <p className="px-1 text-xs text-muted-foreground">
            Área de edição ajustada à tela, sem mudar o tamanho do objeto.
          </p>
        )}
        {stale && !busy && (
          <p role="status" className="px-1 text-xs">
            O texto mudou ou foi travado. Feche e abra novamente para editar a
            versão atual.
          </p>
        )}
        {error && (
          <p role="alert" className="px-1 text-xs">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
