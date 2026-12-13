"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface PowerSummaryHeaderProps {
  name: string;
  onNameChange: (name: string) => void;
  totalCost: number;
  equipmentQuote?: number | null;
  rank: number;
  showName: boolean;
}

export function PowerSummaryHeader({
  name,
  onNameChange,
  totalCost,
  equipmentQuote,
  rank,
  showName,
}: PowerSummaryHeaderProps) {
  const nameId = useId();
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      {showName && (
        <div className="min-w-0 grow basis-56 space-y-2">
          <Label htmlFor={nameId}>Nome do poder</Label>
          <Input
            id={nameId}
            value={name}
            onChange={(event) => onNameChange(event.target.value)}
            placeholder="Ex.: Rajada solar"
            className="h-11 text-base sm:text-sm"
          />
        </div>
      )}
      <dl className="flex items-center gap-4 rounded-md border bg-muted/30 px-3 py-2 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">{equipmentQuote === undefined ? "Custo total" : "Custo do equipamento"}</dt>
          <dd
            className="font-semibold tabular-nums text-primary"
            aria-live="polite"
          >
            {equipmentQuote === undefined ? `${totalCost} PP` : equipmentQuote === null ? "Não confirmado" : `${equipmentQuote} PE`}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Maior graduação</dt>
          <dd className="font-semibold tabular-nums">{rank}</dd>
        </div>
      </dl>
    </div>
  );
}
