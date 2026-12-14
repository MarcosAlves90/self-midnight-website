"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tip } from "@/components/ui/tip";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface AppliedValueSource {
  id: string;
  label: string;
  delta: number;
}

interface ValueBreakdown {
  baseline: number;
  sources: readonly AppliedValueSource[];
}

function Breakdown({
  baseline,
  sources,
  value,
}: ValueBreakdown & { value: number }) {
  const names = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const { label } of sources)
    counts.set(label, (counts.get(label) ?? 0) + 1);

  return (
    <dl className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 text-xs tabular-nums">
      <div className="contents">
        <dt>Valor base</dt>
        <dd>{baseline}</dd>
      </div>
      {sources.map(({ id, label, delta }) => {
        const occurrence = (names.get(label) ?? 0) + 1;
        names.set(label, occurrence);
        return (
          <div key={id} className="contents">
            <dt className="min-w-0 break-words">
              {label}
              {(counts.get(label) ?? 0) > 1 && " (" + occurrence + ")"}
            </dt>
            <dd>{delta > 0 ? "+" + delta : delta}</dd>
          </div>
        );
      })}
      <div className="contents">
        <dt className="font-semibold">Valor final</dt>
        <dd className="font-semibold">{value}</dd>
      </div>
    </dl>
  );
}

export function EffectiveValue({
  label,
  value,
  breakdown,
}: {
  label: string;
  value: number;
  breakdown?: ValueBreakdown;
}) {
  if (!breakdown?.sources.some(({ delta }) => delta !== 0)) return <span data-status-number>{value}</span>;
  return (
    <EffectiveValueDetails label={label} value={value} breakdown={breakdown} />
  );
}

function EffectiveValueDetails({
  label,
  value,
  breakdown,
}: {
  label: string;
  value: number;
  breakdown: ValueBreakdown;
}) {
  const [open, setOpen] = useState(false);
  const sources = breakdown.sources.filter(({ delta }) => delta !== 0);
  const detail = (
    <Breakdown baseline={breakdown.baseline} sources={sources} value={value} />
  );

  const digits = String(value).length;
  // Keep the two inline gutters equal. In a narrow column a signed or
  // multi-digit result needs the full width; move its marker above rather
  // than compressing the number down to one character per line.
  const markerAbove = digits > 6;
  const markerAboveNarrow = digits > 1 && !markerAbove;
  return (
    <div className="@container w-full">
      <Dialog open={open} onOpenChange={setOpen}>
        <Tip content={open ? null : <div className="max-w-56">{detail}</div>}>
          <DialogTrigger asChild>
            <button
              type="button"
              aria-label={label + ": " + value + ". Ver modificadores"}
              className={cn(
                "relative inline-grid min-h-6 w-full grid-cols-[minmax(0.5rem,1fr)_minmax(0,max-content)_minmax(0.5rem,1fr)] items-center rounded text-center cursor-help after:absolute after:-inset-y-2.5 after:inset-x-0 focus-visible:outline-2 focus-visible:outline-ring",
                markerAbove && "grid-cols-1", markerAboveNarrow && "@max-[3rem]:grid-cols-1",
              )}
            >
              <span data-status-number className={cn(
                "col-start-2 min-w-0 wrap-anywhere decoration-dotted underline underline-offset-2",
                markerAbove && "col-start-1 row-start-2", markerAboveNarrow && "@max-[3rem]:col-start-1 @max-[3rem]:row-start-2",
              )}>{value}</span>
              <sup aria-hidden="true" className={cn(
                "col-start-3 row-start-1 top-auto self-start justify-self-start pl-px",
                markerAbove && "col-start-1 justify-self-end leading-none",
                markerAboveNarrow && "@max-[3rem]:col-start-1 @max-[3rem]:justify-self-end @max-[3rem]:leading-none",
              )}>*</sup>
            </button>
          </DialogTrigger>
        </Tip>
        <DialogContent className="gap-3" showCloseButton={false}>
          <DialogTitle>Modificadores de {label}</DialogTitle>
          <DialogDescription>O que compõe o valor da ficha.</DialogDescription>
          <div className="max-h-[50dvh] min-w-0 overflow-y-auto">{detail}</div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="justify-self-end"
            onClick={() => setOpen(false)}
          >
            Fechar
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
