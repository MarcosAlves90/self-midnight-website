"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CONFIRMED_MOVEMENT_MEDIA,
  parseConfirmedMovementZone,
  type ConfirmedMovementMedium,
  type ConfirmedMovementZone,
} from "@/modules/encounter-state/domain/confirmed-movement-terrain";
import type { EncounterEvent } from "@/modules/encounter-state/domain/types";

const mediumLabels: Record<ConfirmedMovementMedium, string> = {
  "loose-soil": "Terra solta ou areia",
  "packed-earth": "Terra compactada ou argila dura",
  rock: "Rocha sólida",
  water: "Água",
  "open-ground": "Superfície terrestre livre",
  "open-air": "Corredor aéreo livre",
};

const coordinates = [
  ["min-x", "X inicial"], ["min-y", "Y inicial"], ["max-x", "X final"], ["max-y", "Y final"],
] as const;

type TerrainEvent = Extract<EncounterEvent, { type: "add-confirmed-movement-zone" | "remove-confirmed-movement-zone" }>;

export function EncounterMovementTerrain({ zones, canConfirm, isApplying, onApply }: {
  zones: readonly ConfirmedMovementZone[];
  canConfirm: boolean;
  isApplying: boolean;
  onApply: (event: TerrainEvent) => Promise<unknown>;
}) {
  const title = useId();
  const [error, setError] = useState("");
  if (!canConfirm && !zones.length) return null;
  return (
    <details className="min-w-0 border-t border-border/60 pt-3">
      <summary id={title} className="cursor-pointer text-sm font-medium">Terreno confirmado</summary>
      <div className="mt-3 space-y-3" aria-labelledby={title}>
        <p className="text-xs text-muted-foreground">
          Poderes de movimento usam regiões confirmadas pelo mestre. O trecho inteiro deve caber numa região compatível.
        </p>
        {zones.length === 0 ? <p className="text-sm">Ainda não há regiões confirmadas.</p> : (
          <ul className="space-y-2">
            {zones.map(({ id, medium, min, max }) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                <span className="min-w-0">
                  <strong>{mediumLabels[medium]}</strong>
                  <span className="block text-xs text-muted-foreground">({min.x}, {min.y}) a ({max.x}, {max.y}) pés</span>
                </span>
                {canConfirm && (
                  <Button type="button" size="sm" variant="outline" disabled={isApplying}
                    aria-label={`Remover ${mediumLabels[medium]} de (${min.x}, ${min.y}) a (${max.x}, ${max.y})`}
                    onClick={() => {
                      setError("");
                      void onApply({ type: "remove-confirmed-movement-zone", zoneId: id })
                        .catch(() => setError("Não foi possível remover a região."));
                    }}>Remover</Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {canConfirm && (
          <form className="grid min-w-0 gap-3" onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            const form = event.currentTarget;
            const entries = new FormData(form);
            const number = (key: string) => {
              const value = entries.get(key);
              return typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
            };
            try {
              const zone = parseConfirmedMovementZone({
                id: crypto.randomUUID(), medium: entries.get("medium"),
                min: { x: number("min-x"), y: number("min-y") },
                max: { x: number("max-x"), y: number("max-y") },
              });
              await onApply({ type: "add-confirmed-movement-zone", zone });
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : "Não foi possível confirmar a região.");
            }
          }}>
            <label className="grid gap-1 text-xs">Meio
              <NativeSelect name="medium" className="min-w-0 rounded-md border bg-background px-2 py-2 text-sm"
                defaultValue="" required>
                <option value="" disabled>Escolha um meio</option>
                {CONFIRMED_MOVEMENT_MEDIA.map((medium) => <option key={medium} value={medium}>{mediumLabels[medium]}</option>)}
              </NativeSelect>
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {coordinates.map(([name, label]) => (
                <label key={name} className="grid min-w-0 gap-1 text-xs">{label} (pés)
                  <Input name={name} type="number" step={1} required />
                </label>
              ))}
            </div>
            <Button type="submit" size="sm" className="justify-self-start" disabled={isApplying}>Confirmar terreno</Button>
          </form>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
    </details>
  );
}
