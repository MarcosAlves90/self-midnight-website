"use client";
import { ImageIcon, ImageOff } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { describeStrokeSource, strokePaintGeometry } from "@/lib/tabletop-stroke-geometry";
import { artImages, defaultMapArtBrush, imageFrame, parseMapArtBrush, type MapArtBrush, mapPointerLifetime, maxMapStrokePoints, parseMapArtPoint, strokeFrame, type MapArtFrame, type MapArtImageManifest, type MapArtCommand, type MapArtImage, type MapArtPoint, type MapArtPointer, type MapArtStroke } from "@/lib/tabletop-map-art";
import { requestMapArt, watchMapArt } from "@/lib/tabletop-map-art-client";
import { createPortal } from "react-dom";
import { useTabletopLayer } from "./tabletop-layer-scope";
import { EditableMapArt, type MapArtPointerOwnership } from "./tabletop-map-art-object";
import type { MapArtTool } from "./tabletop-map-art-controls";

export type MapArtView = { originX: number; originY: number; cellSize: number; viewport?: { width: number; height: number } };

export function useMapArt<T>(tableId: string, id: Parameters<typeof watchMapArt>[1], enabled = true) {
  const [value, setValue] = useState<{ tableId: string; data: T | undefined }>();
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    let stop: (() => void) | undefined;
    const clear = () => { if (live) setValue({ tableId, data: undefined }); };
    void watchMapArt<T>(tableId, id, (result) => { if (live) setValue({ tableId, data: result }); }, clear)
      .then((result) => { if (live) stop = result; else result(); }).catch(clear);
    return () => { live = false; stop?.(); };
  }, [enabled, id, tableId]);
  return enabled && value?.tableId === tableId ? value.data : undefined;
}

export function MapArtBackdrop({ tableId, view, editing = false, selected, select, pointerOwnership, snapshot }: {
  tableId: string; view: MapArtView; editing?: boolean; selected?: string; select?: (id: string) => void; pointerOwnership?: MapArtPointerOwnership;
  snapshot?: { data?: MapArtImage | MapArtImageManifest };
}) {
  const live = useMapArt<MapArtImage | MapArtImageManifest>(tableId, "image", !snapshot);
  const metadata = snapshot ? snapshot.data : live;
  return <>{artImages(metadata).map((image) => <MapArtImageAsset key={JSON.stringify([tableId, image.id])}
    tableId={tableId} view={view} image={image} editing={editing} selected={selected === image.id} pointerOwnership={pointerOwnership}
    select={() => select?.(image.id)} />)}</>;
}

function MapArtImageAsset({ tableId, view, image, editing, selected, select, pointerOwnership }: {
  tableId: string; view: MapArtView; image: MapArtImage; editing: boolean; selected: boolean; select: () => void; pointerOwnership?: MapArtPointerOwnership;
}) {
  const [source, setSource] = useState<{ tableId: string; id: string; url: string; aspect: number }>();
  const [failure, setFailure] = useState<string>();
  const [retry, setRetry] = useState(0);
  const id = image?.id;
  const aspect = image ? image.height / image.width : undefined;
  const key = tableId + ":" + id;

  useEffect(() => {
    if (!id || aspect === undefined) return;
    const asset = { id, aspect };
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function load(retrying: boolean) {
      let url: string | undefined;
      try {
        const response = await requestMapArt(tableId, asset.id, controller.signal);
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        const decoded = new Image();
        decoded.src = url;
        await decoded.decode();
        if (controller.signal.aborted) return;
        setSource({ tableId, id: asset.id, url, aspect: asset.aspect });
        url = undefined; // The source effect now owns this URL.
        setFailure(undefined);
      } catch {
        if (!controller.signal.aborted) {
          if (retrying) setFailure(key);
          else timer = setTimeout(() => void load(true), 550);
        }
      } finally {
        if (url) URL.revokeObjectURL(url);
      }
    }
    void load(false);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [aspect, id, key, retry, tableId]);

  useEffect(() => () => { if (source) URL.revokeObjectURL(source.url); }, [source]);

  const display = source?.tableId === tableId && source.id === id ? source : undefined;

  const frame = imageFrame(image);
  const loading = !display && failure !== key;
  const paint = ({ x, y, width, height }: MapArtFrame) => <div aria-hidden="true"
    data-map-art-image={display ? "true" : undefined} data-map-art-image-state={display ? "loaded" : loading ? "loading" : "error"}
    className={"pointer-events-none absolute overflow-hidden " + (display
      ? "bg-contain bg-no-repeat"
      : "grid place-items-center border border-dashed border-muted-foreground/40 bg-muted/40 text-muted-foreground")}
    style={{ left: view.originX + x * view.cellSize, top: view.originY + y * view.cellSize,
      width: width * view.cellSize, height: height * view.cellSize,
      backgroundImage: display ? "url(" + display.url + ")" : undefined }}>
    {!display && (loading ? <ImageIcon className="size-4" /> : <ImageOff className="size-4" />)}
  </div>;

  return <>
    <EditableMapArt tableId={tableId} view={view} frame={frame} positionLocked={image.positionLocked} editing={editing} selected={selected}
      select={select} pointerOwnership={pointerOwnership} target={{ kind: "image", id: image.id, revision: image.revision ?? 0 }}>
      {paint}
    </EditableMapArt>
    {failure === key && <div className="absolute left-3 top-1/2 z-40 flex max-w-[75%] items-center gap-2 rounded-md border bg-background px-2 text-xs shadow-md" data-map-control="true">
      <span role="alert">Não foi possível carregar a imagem do mapa.</span>
      <button type="button" className="min-h-11 shrink-0 text-primary underline focus-visible:outline-2" onClick={() => {
        setFailure(undefined);
        setRetry((attempt) => attempt + 1);
      }}>Tentar novamente</button>
    </div>}
  </>;
}

function toPolyline(points: MapArtPoint[]) {
  return points.map(({ x, y }) => x + "," + y).join(" ");
}

function strokePresentation(brush: MapArtBrush | undefined) {
  const style = parseMapArtBrush(brush) ?? defaultMapArtBrush;
  return {
    strokeWidth: style.width,
    stroke: style.color,
    className: style.color ? undefined : "stroke-primary",
  };
}

export function MapArtMarks({ tableId, view, tool, stopTool, brush = defaultMapArtBrush, editing = false, selected, select, pointerOwnership, snapshot }: {
  tableId: string; view: MapArtView; tool: MapArtTool; stopTool: () => void;
  brush?: MapArtBrush;
  editing?: boolean; selected?: string; select?: (id: string) => void; pointerOwnership?: MapArtPointerOwnership;
  snapshot?: { data?: { strokes: MapArtStroke[] } };
}) {
  const layers = useTabletopLayer();
  const live = useMapArt<{ strokes: MapArtStroke[] }>(tableId, "drawing", !snapshot);
  const drawing = snapshot ? snapshot.data : live;
  const marker = useMapArt<MapArtPointer>(tableId, "pointer");
  const [expired, setExpired] = useState<number>();
  const [preview, setPreview] = useState<{ points: MapArtPoint[]; brush: MapArtBrush }>();
  const gestureBrush = useRef<MapArtBrush>(defaultMapArtBrush);
  const pointsRef = useRef<MapArtPoint[] | undefined>(undefined);
  const gestureRef = useRef<number | undefined>(undefined);
  const layerRef = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [pendingStroke, setPendingStroke] = useState<MapArtStroke>();
  const requestRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!marker) return;
    const timeout = setTimeout(() => setExpired(marker.expiresAt), Math.max(0, Math.min(mapPointerLifetime, marker.expiresAt - Date.now())));
    return () => clearTimeout(timeout);
  }, [marker]);
  useEffect(() => () => requestRef.current?.abort(), []);

  function locate(clientX: number, clientY: number) {
    const bounds = layerRef.current?.getBoundingClientRect();
    if (!bounds || !bounds.width || !bounds.height || view.cellSize <= 0) return null;
    // Captured pencil events can leave the map. Finish at the visible edge.
    const x = Math.max(0, Math.min(bounds.width, clientX - bounds.left));
    const y = Math.max(0, Math.min(bounds.height, clientY - bounds.top));
    return parseMapArtPoint({ x: (x - view.originX) / view.cellSize, y: (y - view.originY) / view.cellSize });
  }

  const cancel = useCallback(() => {
    const pointerId = gestureRef.current;
    const layer = layerRef.current;
    pointsRef.current = undefined;
    gestureRef.current = undefined;
    setPreview(undefined);
    if (pointerId !== undefined && layer?.hasPointerCapture(pointerId)) {
      layer.releasePointerCapture(pointerId);
    }
  }, []);

  useEffect(() => {
    cancel();
    if (!tool) return;
    layerRef.current?.focus();
    window.addEventListener("blur", cancel);
    return () => window.removeEventListener("blur", cancel);
  }, [cancel, tableId, tool]);

  useEffect(() => {
    // A resize or an explicit camera command can still change the grid.
    // Never append samples in a new projection to a captured stroke.
    if (gestureRef.current !== undefined) cancel();
  }, [cancel, view.cellSize, view.originX, view.originY]);

  async function send(command: MapArtCommand) {
    if (requestRef.current) return;
    const request = new AbortController();
    requestRef.current = request;
    setSaving(true);
    setNotice(undefined);
    if (command.type === "stroke") setPendingStroke(command.stroke);
    try { await requestMapArt(tableId, command, request.signal); }
    catch (error) {
      if (!request.signal.aborted) {
        setNotice(error instanceof Error ? error.message : "Não foi possível marcar o mapa.");
        setPendingStroke(undefined);
      }
    } finally {
      requestRef.current = null;
      if (!request.signal.aborted) {
        setSaving(false);
        setPendingStroke(undefined);
      }
    }
  }

  function begin(event: PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (requestRef.current || !event.isPrimary || event.button !== 0 || gestureRef.current !== undefined) return;
    const point = locate(event.clientX, event.clientY);
    if (!point) return;
    event.currentTarget.focus({ preventScroll: true });
    if (tool === "pointer") {
      void send({ type: "pointer", point });
      return;
    }
    gestureRef.current = event.pointerId;
    gestureBrush.current = { ...brush };
    pointsRef.current = [point];
    setPreview({ points: pointsRef.current, brush: gestureBrush.current });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function extend(event: PointerEvent<HTMLDivElement>) {
    event.stopPropagation();
    const points = pointsRef.current;
    if (gestureRef.current !== event.pointerId || !points || points.length >= maxMapStrokePoints) return;
    const next = locate(event.clientX, event.clientY);
    const last = points.at(-1);
    if (!next || !last || Math.hypot(next.x - last.x, next.y - last.y) < 0.08) return;
    pointsRef.current = [...points, next];
    setPreview({ points: pointsRef.current, brush: gestureBrush.current });
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    event.stopPropagation();
    if (gestureRef.current !== event.pointerId) return;
    extend(event);
    const points = pointsRef.current;
    cancel();
    const style = parseMapArtBrush(gestureBrush.current) ?? defaultMapArtBrush;
    const brush = style.color || style.width !== defaultMapArtBrush.width ? style : undefined;
    if (points && points.length > 1) void send({ type: "stroke", stroke: {
      id: crypto.randomUUID(), points, ...(brush ? { brush } : {}),
    } });
  }

  const activePointer = marker && marker.expiresAt !== expired && marker.expiresAt > Date.now() ? marker : undefined;
  const stored = useMemo(() => drawing?.strokes.map((stroke) => ({ stroke, source: describeStrokeSource(stroke), frame: strokeFrame(stroke), points: toPolyline(stroke.points) })) ?? [], [drawing]);
  const awaitingStroke = pendingStroke && !stored.some(({ stroke }) => stroke.id === pendingStroke.id) ? pendingStroke : undefined;
  const transform = "translate(" + view.originX + " " + view.originY + ") scale(" + view.cellSize + ")";

  const overlay = <>
    {(preview?.points.length || awaitingStroke || activePointer) ? (
      <svg aria-hidden="true" data-map-art-marks="true" className="pointer-events-none absolute inset-0 z-10 size-full" fill="none">
        <g transform={transform} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
          {awaitingStroke && <polyline points={toPolyline(awaitingStroke.points)} vectorEffect="non-scaling-stroke" {...strokePresentation(awaitingStroke.brush)} />}
          {preview && tool === "draw" && <polyline points={toPolyline(preview.points)} vectorEffect="non-scaling-stroke" {...strokePresentation(preview.brush)} />}
        </g>
        {activePointer && <g transform={"translate(" + (activePointer.x * view.cellSize + view.originX) + "," + (activePointer.y * view.cellSize + view.originY) + ")"}>
          <circle r="12" className="fill-background stroke-primary" strokeWidth="3" />
          <circle r="4" className="fill-primary" />
        </g>}
      </svg>
    ) : null}
    {(tool === "draw" || tool === "pointer") && <div
      ref={layerRef} tabIndex={0} role="group" data-map-art-hit-area="true" data-map-control="true"
      aria-label={tool === "draw" ? "Lápis no mapa. Arraste para desenhar. Esc sai." : "Ponteiro no mapa. Clique ou toque para apontar. Enter aponta ao centro, Esc sai."}
      className="pointer-events-auto absolute inset-0 z-[35] touch-none cursor-crosshair focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
      onPointerDown={begin} onPointerMove={extend} onPointerUp={finish}
      onPointerCancel={(event) => { if (gestureRef.current === event.pointerId) cancel(); }}
      onLostPointerCapture={(event) => { if (gestureRef.current === event.pointerId) cancel(); }}
      onBlur={cancel}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); cancel(); stopTool(); }
        if (event.key === "Enter" && tool === "pointer") {
          const rect = event.currentTarget.getBoundingClientRect();
          const point = locate(rect.left + rect.width / 2, rect.top + rect.height / 2);
          if (point) { event.preventDefault(); void send({ type: "pointer", point }); }
        }
      }}
    />}
    {saving && <span aria-live="polite" className="sr-only">Salvando marcação do mapa.</span>}
    {notice && <span role="alert" className="pointer-events-none absolute bottom-20 left-3 z-30 max-w-[70%] rounded-md border bg-background p-2 text-xs">{notice}</span>}
  </>;
  return <>
    {stored.map(({ stroke, source, frame, points }) => <EditableMapArt key={tableId + stroke.id} tableId={tableId} view={view}
      target={{ kind: "stroke", id: stroke.id, revision: stroke.revision ?? 0 }} positionLocked={stroke.positionLocked} frame={frame}
      paintedFrame={(placement) => strokePaintGeometry(stroke, placement, view.cellSize, source).frame}
      editing={editing} pointerOwnership={pointerOwnership} selected={selected === "stroke:" + stroke.id}
      select={() => select?.("stroke:" + stroke.id)}>
      {(placement, showMenu, drag) => {
        const { brush, frame, ink, radius, dot, transform } = strokePaintGeometry(stroke, placement, view.cellSize, source);
        const width = frame.width * view.cellSize, height = frame.height * view.cellSize;
        const colorClass = brush.color ? undefined : "stroke-primary";
        const interaction = {
          "data-art-select-key": "stroke:" + stroke.id,
          className: drag?.onPointerDown ? "cursor-grab touch-none" : "cursor-pointer",
          ...drag, onContextMenu: editing || layers?.actions({ kind: "stroke", id: stroke.id }) ? showMenu : undefined,
        };
        return <svg aria-hidden="true" data-map-art-marks="true" data-stroke-ink={stroke.id}
          className="pointer-events-none absolute z-10 overflow-visible" fill="none"
          viewBox={`0 0 ${width} ${height}`}
          style={{ left: view.originX + frame.x * view.cellSize, top: view.originY + frame.y * view.cellSize, width, height }}>
          {dot ? <circle cx={radius} cy={radius} r={radius} fill={brush.color} className={brush.color ? undefined : "fill-primary"} />
            : <polyline points={points} transform={transform} vectorEffect="non-scaling-stroke"
              strokeLinecap="round" strokeLinejoin="round" stroke={brush.color} strokeWidth={ink} className={colorClass} />}
          {(editing || layers) && (dot
            ? <circle cx={radius} cy={radius} r={radius} fill="transparent" pointerEvents="fill" {...interaction} />
            : <polyline points={points} transform={transform} vectorEffect="non-scaling-stroke" stroke="transparent" strokeWidth={ink}
              strokeLinecap="round" strokeLinejoin="round" pointerEvents="stroke" {...interaction} />)}
        </svg>;
      }}
    </EditableMapArt>)}
    {layers?.overlay ? createPortal(overlay, layers.overlay) : overlay}
  </>;
}
