"use client";
import { Crosshair, ImagePlus, Layers2, MousePointer2, Pencil, Type, X } from "lucide-react";
import { useEffect, useRef, useState, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { defaultMapArtBrush, maxMapArtBrushWidth, maxMapImageBytes, minMapArtBrushWidth, type MapArtBrush } from "@/lib/tabletop-map-art";
import { requestMapArt } from "@/lib/tabletop-map-art-client";
import styles from "./encounter-tabletop.module.css";
import { TabletopColorSwatches } from "./tabletop-color-swatches";

export type MapArtTool = "draw" | "pointer" | "text" | null;

async function prepareMapImage(file: File) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024) {
    throw new Error("Escolha um arquivo JPEG, PNG ou WebP de até 8 MB.");
  }
  if (file.size <= maxMapImageBytes) return file;
  const bitmap = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.84, 0.68, 0.5]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (blob?.type === "image/webp" && blob.size <= maxMapImageBytes) return new File([blob], "map.webp", { type: blob.type });
    }
    throw new Error("Não foi possível reduzir a imagem. Tente uma imagem menor.");
  } finally { bitmap.close(); }
}

const brushColors = [
  ["", "Padrão"], ["#f8fafc", "Branco"], ["#f87171", "Vermelho"],
  ["#fbbf24", "Âmbar"], ["#4ade80", "Verde"], ["#60a5fa", "Azul"],
  ["#c084fc", "Violeta"],
].map(([value, label]) => ({ value, label, color: value || undefined }));

export function TabletopMapArtControls({ tableId, tool, setTool, brush = defaultMapArtBrush, setBrush, disabled, canEdit = true, layerBrowser }: {
  tableId: string;
  tool: MapArtTool;
  setTool: (tool: MapArtTool) => void;
  brush?: MapArtBrush;
  setBrush?: (brush: MapArtBrush) => void;
  disabled?: boolean;
  canEdit?: boolean;
  layerBrowser?: { ref: Ref<HTMLButtonElement>; open: boolean; toggle: () => void };
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const current = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState<"preparing" | "sending" | null>(null);
  const [notice, setNotice] = useState<{ label: string; error?: true }>();
  useEffect(() => () => { current.current?.abort(); current.current = null; }, [tableId]);

  async function update(input: File) {
    if (!canEdit || current.current) return;
    const request = new AbortController();
    current.current = request;
    setNotice(undefined);
    setBusy("preparing");
    try {
      const body = await prepareMapImage(input);
      if (request.signal.aborted) return;
      setBusy("sending");
      await requestMapArt(tableId, body, request.signal);
      if (!request.signal.aborted) setNotice({ label: "Imagem adicionada perto do centro do grid." });
    } catch (error) {
      if (!request.signal.aborted) setNotice({ error: true, label: error instanceof Error ? error.message : "Não foi possível atualizar o mapa." });
    } finally {
      if (current.current === request) {
        current.current = null;
        setBusy(null);
      }
    }
  }

  function toggle(next: MapArtTool) {
    setNotice(undefined);
    setTool(tool === next ? null : next);
  }

  return (
    <div className={styles.toolSurface} role="group" data-tabletop-write-pending={busy === "sending" || undefined} aria-label={canEdit ? "Desenho e imagem do mapa" : "Visualização do mapa"}>
      <svg aria-hidden="true" focusable="false" className={styles.toolProfile} viewBox="0 0 68 280" preserveAspectRatio="none">
        <path fill="currentColor" d="M68 0C68 14 62 20 51 26L13 46C5 50 0 57 0 64V216C0 223 5 230 13 234L51 254C62 260 68 266 68 280Z" />
      </svg>
      {canEdit && <>
      <Button type="button" variant="ghost" className={styles.toolButton} data-art-tool="cursor"
        aria-label="Cursor" title="Cursor: selecione peças, imagens e desenhos ou arraste o mapa" aria-pressed={tool === null}
        onClick={() => toggle(null)}>
        <span className={styles.toolIcon} aria-hidden="true"><MousePointer2 /></span><span aria-hidden="true">Cursor</span>
      </Button>
      <Button type="button" variant="ghost" className={styles.toolButton} data-art-tool="pointer"
        aria-label="Ponteiro" title="Ponteiro" aria-pressed={tool === "pointer"} disabled={disabled || !!busy} onClick={() => toggle("pointer")}>
        <span className={styles.toolIcon} aria-hidden="true"><Crosshair /></span><span aria-hidden="true">Ponteiro</span>
      </Button>
      <Button type="button" variant="ghost" className={styles.toolButton} data-art-tool="draw"
        aria-label="Lápis" title="Lápis" aria-pressed={tool === "draw"} disabled={disabled || !!busy} onClick={() => toggle("draw")}>
        <span className={styles.toolIcon} aria-hidden="true"><Pencil /></span><span aria-hidden="true">Lápis</span>
      </Button>
      <Button type="button" variant="ghost" className={styles.toolButton} data-art-tool="text"
        aria-label="Texto" title="Adicionar texto ao mapa" aria-pressed={tool === "text"} disabled={disabled || !!busy} onClick={() => toggle("text")}>
        <span className={styles.toolIcon} aria-hidden="true"><Type /></span><span aria-hidden="true">Texto</span>
      </Button>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" className={styles.toolButton} data-art-tool="image" disabled={!!busy} aria-label="Imagem e desenhos" title="Imagem e desenhos">
            <span className={styles.toolIcon} aria-hidden="true"><ImagePlus /></span><span aria-hidden="true">Imagem</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="left" collisionPadding={8}>
          <DropdownMenuItem className="min-h-11" onSelect={() => fileInput.current?.click()}>Adicionar imagem ao mapa</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {tool === "draw" && setBrush && <fieldset data-tabletop-tool-panel="" className={styles.brushSettings} disabled={disabled || !!busy} aria-label="Ajustes do lápis">
        <TabletopColorSwatches label="Cor do pincel" options={brushColors} value={brush.color ?? ""}
          onChange={(color) => setBrush({ ...brush, color: color || undefined })} />
        <label className="grid gap-1">
          Grossura do pincel
          <select className="min-h-11 rounded-md border bg-background px-2 text-foreground"
            value={brush.width} onChange={(event) => setBrush({ ...brush, width: Number(event.target.value) })}>
            {[minMapArtBrushWidth, 2, 4, 6, 8, 12, maxMapArtBrushWidth].map((width) =>
              <option value={width} key={width}>{width} px</option>)}
          </select>
        </label>
      </fieldset>}
      <input type="file" ref={fileInput} hidden accept="image/jpeg,image/png,image/webp" aria-label="Arquivo da imagem do mapa" onChange={(event) => {
        const selected = event.target.files?.[0];
        event.target.value = "";
        if (selected) void update(selected);
      }} />
      {busy && <div className="absolute right-full top-0 mr-2 flex w-40 flex-wrap items-center gap-1 rounded-md border bg-background p-2 text-xs shadow-md">
        <span role="status">{busy === "preparing" ? "Preparando imagem…" : busy === "sending" ? "Enviando imagem…" : "Atualizando mapa…"}</span>
        {busy === "preparing" && <Button type="button" size="icon" variant="ghost" className="pointer-events-auto" aria-label="Cancelar preparação" onClick={() => current.current?.abort()}><X aria-hidden="true" /></Button>}
      </div>}
      {!busy && notice && <p role={notice.error ? "alert" : "status"} className="absolute right-full top-0 mr-2 w-40 rounded-md border bg-background p-2 text-xs shadow-md">{notice.label}</p>}
      </>}
      {layerBrowser && <Button ref={layerBrowser.ref} type="button" variant="ghost" className={styles.toolButton} data-art-tool="layers"
        aria-label="Camadas" title="Camadas do mapa" aria-haspopup="dialog" aria-expanded={layerBrowser.open} onClick={layerBrowser.toggle}>
        <span className={styles.toolIcon} aria-hidden="true"><Layers2 /></span><span aria-hidden="true">Camadas</span>
      </Button>}
    </div>
  );
}
