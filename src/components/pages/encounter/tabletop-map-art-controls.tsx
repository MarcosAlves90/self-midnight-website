"use client";
import { Crosshair, ImagePlus, Pencil, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { maxMapImageBytes, type MapArtCommand, type MapArtImage } from "@/lib/tabletop-map-art";
import { requestMapArt, watchMapArt } from "@/lib/tabletop-map-art-client";
import styles from "./encounter-tabletop.module.css";

export type MapArtTool = "draw" | "pointer" | null;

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

export function TabletopMapArtControls({ tableId, tool, setTool, disabled }: {
  tableId: string;
  tool: MapArtTool;
  setTool: (tool: MapArtTool) => void;
  disabled?: boolean;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const current = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState<"preparing" | "sending" | "updating" | null>(null);
  const [image, setImage] = useState<MapArtImage>();
  const [notice, setNotice] = useState<{ label: string; error?: true }>();
  useEffect(() => {
    let live = true;
    let stop: (() => void) | undefined;
    void watchMapArt<MapArtImage>(tableId, "image", (value) => { if (live) setImage(value); }, () => { if (live) setImage(undefined); })
      .then((value) => { if (live) stop = value; else value(); }).catch(() => undefined);
    return () => { live = false; stop?.(); current.current?.abort(); current.current = null; };
  }, [tableId]);

  async function update(input: File | MapArtCommand) {
    if (current.current) return;
    const request = new AbortController();
    current.current = request;
    setNotice(undefined);
    setBusy(input instanceof File ? "preparing" : "updating");
    try {
      const body = input instanceof File ? await prepareMapImage(input) : input;
      if (request.signal.aborted) return;
      if (input instanceof File) setBusy("sending");
      await requestMapArt(tableId, body, request.signal);
      if (!request.signal.aborted) setNotice({ label: input instanceof File ? "Imagem atualizada." : "Mapa atualizado." });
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
    <div className={styles.toolSurface} role="group" aria-label="Desenho e imagem do mapa">
      <svg aria-hidden="true" focusable="false" className={styles.toolProfile} viewBox="0 0 78 320" preserveAspectRatio="none">
        <path fill="currentColor" stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" d="M78 0C78 18 65 32 47 32H29C13 32 0 45 0 63V257C0 275 13 288 29 288H47C65 288 78 302 78 320" />
      </svg>
      <Button type="button" variant="ghost" className={styles.toolButton} data-art-tool="pointer"
        aria-label="Ponteiro" title="Ponteiro" aria-pressed={tool === "pointer"} disabled={disabled || !!busy} onClick={() => toggle("pointer")}>
        <span className={styles.toolIcon} aria-hidden="true"><Crosshair /></span><span aria-hidden="true">Ponteiro</span>
      </Button>
      <Button type="button" variant="ghost" className={styles.toolButton} data-art-tool="draw"
        aria-label="Lápis" title="Lápis" aria-pressed={tool === "draw"} disabled={disabled || !!busy} onClick={() => toggle("draw")}>
        <span className={styles.toolIcon} aria-hidden="true"><Pencil /></span><span aria-hidden="true">Lápis</span>
      </Button>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" className={styles.toolButton} data-art-tool="image" disabled={!!busy} aria-label="Imagem e desenhos" title="Imagem e desenhos">
            <span className={styles.toolIcon} aria-hidden="true"><ImagePlus /></span><span aria-hidden="true">Imagem</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="left" collisionPadding={8}>
          <DropdownMenuItem className="min-h-11" onSelect={() => fileInput.current?.click()}>{image ? "Substituir imagem" : "Adicionar imagem do mapa"}</DropdownMenuItem>
          {image && <DropdownMenuItem className="min-h-11" onSelect={() => void update({ type: "remove-image" })}>Remover imagem</DropdownMenuItem>}
          <DropdownMenuItem className="min-h-11" onSelect={() => void update({ type: "clear-drawing" })}>Limpar desenhos</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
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
    </div>
  );
}
