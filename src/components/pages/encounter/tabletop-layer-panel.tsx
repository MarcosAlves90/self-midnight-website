"use client";

import { Layers2, LocateFixed, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { layerRowKey, orderLayerRows, type LayerRow } from "./tabletop-layer-labels";
import { useTabletopLayer } from "./tabletop-layer-scope";

export function TabletopLayerPanel({ descriptions, open, close, locate, restoreFocus }: {
  descriptions: readonly LayerRow[];
  open: boolean;
  close: () => void;
  locate: (row: LayerRow) => boolean;
  restoreFocus: () => void;
}) {
  const layer = useTabletopLayer();
  const heading = useRef<HTMLHeadingElement>(null);
  const [unavailable, setUnavailable] = useState(false);
  const dismiss = () => { setUnavailable(false); close(); };
  const stale = layer?.listStatus === "stale";
  const ready = stale || layer?.listStatus === "ready";
  const entries = open && layer && ready ? orderLayerRows(layer.order, descriptions) : [];

  return <Dialog open={open} onOpenChange={(next) => { if (!next) dismiss(); }}>
    <DialogContent showCloseButton={false} data-tabletop-layers-panel="true"
      className="max-h-[calc(100dvh-1rem)] min-w-0 max-w-[calc(100%-1rem)] grid-rows-[auto_minmax(0,1fr)] gap-2 p-3 sm:max-w-md sm:p-4"
      onOpenAutoFocus={(event) => { event.preventDefault(); heading.current?.focus(); }}
      onCloseAutoFocus={(event) => { event.preventDefault(); restoreFocus(); }}>
      <div className="grid min-w-0 grid-cols-[1fr_auto] items-start gap-2">
        <div className="grid min-w-0 gap-1 pt-1">
          <DialogTitle ref={heading} tabIndex={-1} className="flex items-center gap-2 outline-none">
            <Layers2 className="size-4" aria-hidden="true" /> Camadas
          </DialogTitle>
          <DialogDescription>Da frente para o fundo. Escolha um objeto para localizá-lo no mapa.</DialogDescription>
        </div>
        <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Fechar camadas" onClick={dismiss}>
          <X aria-hidden="true" />
        </Button>
      </div>
      <div className="min-h-0 min-w-0 overflow-auto overscroll-contain p-1">
        {unavailable && <p role="status" className="mb-2 text-sm text-muted-foreground">Não foi possível localizar este objeto agora.</p>}
        {layer && (stale || layer.listStatus === "unavailable") && <div className="mb-2 grid justify-items-start gap-2">
          <p role="status" className="text-sm text-muted-foreground">{stale
            ? "Não foi possível atualizar as camadas. A última ordem conhecida continua visível."
            : "Não foi possível carregar as camadas."}</p>
          <Button type="button" variant="outline" className="min-h-11" onClick={layer.refresh}>Buscar camadas novamente</Button>
        </div>}
        {!layer || layer.listStatus === "loading" ? <p role="status" className="text-sm text-muted-foreground">Carregando camadas…</p>
        : !ready ? null : entries.length === 0 ? <p role="status" className="text-sm text-muted-foreground">Não há objetos colocados no mapa.</p>
        : <ol className="grid gap-1.5" aria-label="Camadas da frente para o fundo" onKeyDown={(event) => {
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
              !["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
          const targets = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button"));
          const from = targets.findIndex((button) => button === event.target);
          if (from < 0) return;
          const next = event.key === "Home" ? 0 : event.key === "End" ? targets.length - 1
            : Math.max(0, Math.min(targets.length - 1, from + (event.key === "ArrowDown" ? 1 : -1)));
          event.preventDefault();
          targets[next]?.focus();
        }}>
          {entries.map((row) => <li key={layerRowKey(row)} className="min-w-0">
            <Button type="button" variant="outline"
              className="h-auto min-h-11 w-full min-w-0 justify-between gap-2 px-3 py-2 text-left whitespace-normal"
              onClick={() => { if (locate(row)) dismiss(); else setUnavailable(true); }}>
              <span className="grid min-w-0 gap-0.5">
                {!row.label.startsWith(row.typeLabel + " ") && <span className="text-xs text-muted-foreground">{row.typeLabel}</span>}
                <span className="line-clamp-2 [overflow-wrap:anywhere]">{row.label}</span>
              </span>
              <LocateFixed className="size-4 shrink-0" aria-hidden="true" />
            </Button>
          </li>)}
        </ol>}
      </div>
    </DialogContent>
  </Dialog>;
}
