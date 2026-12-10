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
  if (!breakdown?.sources.some(({ delta }) => delta !== 0)) return <>{value}</>;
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

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Tip content={open ? null : <div className="max-w-56">{detail}</div>}>
        <DialogTrigger asChild>
          <button
            type="button"
            aria-label={label + ": " + value + ". Ver modificadores"}
            className="relative min-h-6 min-w-6 cursor-help after:absolute after:-inset-y-2.5 after:inset-x-0 rounded decoration-dotted underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
          >
            {value}
            <sup aria-hidden="true" className="ml-0.5">
              *
            </sup>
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
  );
}
