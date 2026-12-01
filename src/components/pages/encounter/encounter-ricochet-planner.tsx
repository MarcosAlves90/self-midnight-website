"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import type { EncounterLineOfEffectBlocker } from "@/modules/encounter-state/domain/types";

export type RicochetDraft = { surfaceId: string; x: string; y: string };
export const emptyRicochetDraft = (): RicochetDraft => ({ surfaceId: "", x: "", y: "" });

export function EncounterRicochetPlanner({ walls, maximum, rows, disabled, onChange }: {
  walls: readonly EncounterLineOfEffectBlocker[];
  maximum: number;
  rows: readonly RicochetDraft[];
  disabled: boolean;
  onChange: (rows: RicochetDraft[]) => void;
}) {
  const field = "border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 text-sm";
  const replace = (index: number, value: Partial<RicochetDraft>) =>
    onChange(rows.map((current, row) => index === row ? { ...current, ...value } : current));
  return <fieldset className="min-w-0 space-y-2 rounded-md border p-3">
    <legend className="px-1 text-sm font-medium">Ricochete</legend>
    {!walls.length ? <p className="text-xs text-muted-foreground">O mestre ainda não marcou superfícies sólidas neste mapa.</p> : <>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={rows.length > 0} disabled={disabled}
          onCheckedChange={(state) => onChange((state === true) ? [emptyRicochetDraft()] : [])} />
        Traçar uma rota por superfícies sólidas
      </label>
      {rows.length > 0 && <>
        <p className="text-xs text-muted-foreground">
          Indique de um a {maximum} {maximum === 1 ? "ricochete" : "ricochetes"}, na ordem do trajeto. Cada ponto deve ficar no interior do trecho.
        </p>
        {rows.map((row, index) => <div key={index} className="min-w-0 space-y-2 rounded-md border p-2">
          <label className="grid gap-1 text-xs">Superfície {index + 1}
            <NativeSelect className={field} value={row.surfaceId} disabled={disabled}
              onChange={(event) => replace(index, { surfaceId: event.target.value })}>
              <option value="">Selecione no mapa</option>
              {walls.map((wall, wallIndex) => <option value={wall.id} key={wall.id}>
                Trecho {wallIndex + 1}: ({wall.start.x}, {wall.start.y}) a ({wall.end.x}, {wall.end.y})
              </option>)}
            </NativeSelect>
          </label>
          <div className="grid min-w-0 grid-cols-2 gap-2">
            <label className="grid min-w-0 gap-1 text-xs">Ponto {index + 1} X (pés)
              <Input className={field} type="number" step={1} value={row.x} disabled={disabled}
                onChange={(event) => replace(index, { x: event.target.value })} />
            </label>
            <label className="grid min-w-0 gap-1 text-xs">Ponto {index + 1} Y (pés)
              <Input className={field} type="number" step={1} value={row.y} disabled={disabled}
                onChange={(event) => replace(index, { y: event.target.value })} />
            </label>
          </div>
          <Button type="button" size="sm" variant="ghost" disabled={disabled}
            aria-label={`Remover ricochete ${index + 1}`}
            onClick={() => onChange(rows.filter((_, row) => index !== row))}>Remover ponto</Button>
        </div>)}
        {rows.length < maximum && <Button type="button" variant="outline" size="sm" disabled={disabled}
          onClick={() => onChange([...rows, emptyRicochetDraft()])}>Adicionar ricochete</Button>}
      </>}
    </>}
  </fieldset>;
}
