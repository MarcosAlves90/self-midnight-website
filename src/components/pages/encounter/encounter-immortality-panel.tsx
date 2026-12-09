"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ImmortalityTimelineCommand } from "@/modules/encounter-session-state/application/settle-encounter-immortality";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

type Props = {
  encounter: EncounterDocument;
  userId: string;
  disabled: boolean;
  apply: (command: ImmortalityTimelineCommand) => void | Promise<void>;
};

export function EncounterImmortalityPanel({ encounter, userId, disabled, apply }: Props) {
  const id = useId();
  const [seconds, setSeconds] = useState("");
  const elapsed = /^\d+$/.test(seconds) ? Number(seconds) : NaN;
  const valid = Number.isSafeInteger(elapsed) && elapsed > 0;
  if (encounter.adminId !== userId || encounter.status !== "active" || !encounter.session) return null;
  const { immortality } = encounter.state;

  return (
    <details className="space-y-2 rounded-md border p-3">
      <summary className="cursor-pointer text-sm font-medium">Relógio da cena e Imortalidade</summary>
      <p className="mt-2 text-sm text-muted-foreground">
        As rodadas já contam seis segundos. Use este controle só para tempo que passou fora dos turnos.
      </p>
      <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(event) => {
        event.preventDefault();
        if (disabled || !valid) return;
        void apply({ type: "advance-immortality-scene-clock", expectedVersion: encounter.version, elapsedSeconds: elapsed });
      }}>
        <div>
          <label htmlFor={id} className="text-xs">Segundos adicionais</label>
          <Input id={id} inputMode="numeric" value={seconds} onChange={(event) => setSeconds(event.target.value)} />
        </div>
        <Button type="submit" size="sm" variant="outline" disabled={disabled || !valid}>Avançar tempo da cena</Button>
      </form>
      {immortality?.pending.map((record) => {
        const label = encounter.state.participants[record.participantId]?.label;
        if (!label) return null;
        return (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t pt-2"
            key={JSON.stringify([record.participantId, record.deathConditionId])}>
            <span className="text-sm">{label} · {record.limitationPending ? "Retorno impedido pela Limitação" : "Retorno programado"}</span>
            {record.limitationPending && (
              <Button type="button" size="sm" variant="outline" disabled={disabled}
                aria-label={`Liberar retorno de ${label}`} onClick={() => void apply({
                  type: "clear-immortality-limitation", expectedVersion: encounter.version,
                  participantId: record.participantId, deathConditionId: record.deathConditionId,
                })}>Liberar retorno</Button>
            )}
          </div>
        );
      })}
    </details>
  );
}
