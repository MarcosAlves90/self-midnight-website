"use client";
import { Crosshair, ImagePlus, Layers2, MousePointer2, Pencil, Type, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tip";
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

function ToolTip({ label, mobile, children }: { label: string; mobile: boolean; children: ReactNode }) {
  return <Tip content={label} side={mobile ? "top" : "left"} delayDuration={480} guardedTouch>
    {children}
  </Tip>;
}

export function TabletopMapArtControls({ tableId, tool, setTool, brush = defaultMapArtBrush, setBrush, disabled, canEdit = true, layerBrowser, mobile = false }: {
  tableId: string;
  tool: MapArtTool;
  setTool: (tool: MapArtTool) => void;
  brush?: MapArtBrush;
  setBrush?: (brush: MapArtBrush) => void;
  disabled?: boolean;
  canEdit?: boolean;
  mobile?: boolean;
  layerBrowser?: { ref: Ref<HTMLButtonElement>; open: boolean; toggle: () => void };
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [imageOpen, setImageOpen] = useState(false);
  const imageTouch = useRef(false);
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
    <div className={styles.toolSurface} data-tabletop-write-pending={busy === "sending" || undefined}>
      <div className={styles.toolList} role="group" aria-label={canEdit ? "Desenho e imagem do mapa" : "Visualização do mapa"}>
        {canEdit && <>
          {([
            { key: "cursor", label: "Cursor", description: "Cursor: selecione peças ou arraste o mapa", icon: MousePointer2, value: null },
            { key: "pointer", label: "Ponteiro", description: "Ponteiro", icon: Crosshair, value: "pointer" },
            { key: "draw", label: "Lápis", description: "Lápis", icon: Pencil, value: "draw" },
            { key: "text", label: "Texto", description: "Adicionar texto ao mapa", icon: Type, value: "text" },
          ] as const).map(({ key, label, description, icon: Icon, value }) =>
            <ToolTip key={key} label={description} mobile={mobile}>
              <Button type="button" variant="ghost" className={styles.toolButton} data-art-tool={key}
                aria-label={label} aria-pressed={tool === value} disabled={value !== null && (disabled || !!busy)}
                onClick={() => toggle(value)}>
                <Icon aria-hidden="true" />{mobile && <span aria-hidden="true">{label}</span>}
              </Button>
            </ToolTip>
          )}
          <DropdownMenu open={imageOpen} onOpenChange={setImageOpen} modal={false}>
            <ToolTip label="Imagem e desenhos" mobile={mobile}>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" className={styles.toolButton} data-art-tool="image"
                  disabled={!!busy} aria-label="Imagem e desenhos"
                  onPointerDown={(event) => {
                    imageTouch.current = event.pointerType === "touch";
                    // Radix opens on pointerdown. A touch must wait to distinguish tap from help.
                    if (imageTouch.current) event.preventDefault();
                  }}
                  onClick={(event) => {
                    if (!imageTouch.current || event.detail === 0) return;
                    imageTouch.current = false;
                    setImageOpen((open) => !open);
                  }}>
                  <ImagePlus aria-hidden="true" />{mobile && <span aria-hidden="true">Imagem</span>}
                </Button>
              </DropdownMenuTrigger>
            </ToolTip>
            <DropdownMenuContent align="start" side={mobile ? "top" : "left"} collisionPadding={8}>
              <DropdownMenuItem className="min-h-11" onSelect={() => fileInput.current?.click()}>Adicionar imagem ao mapa</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>}
        {layerBrowser && <ToolTip label="Camadas do mapa" mobile={mobile}>
          <Button ref={layerBrowser.ref} type="button" variant="ghost" className={styles.toolButton} data-art-tool="layers"
            aria-label="Camadas" aria-haspopup="dialog" aria-expanded={layerBrowser.open} onClick={layerBrowser.toggle}>
            <Layers2 aria-hidden="true" />{mobile && <span aria-hidden="true">Camadas</span>}
          </Button>
        </ToolTip>}
      </div>
      {canEdit && <>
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
    </div>
  );
}
