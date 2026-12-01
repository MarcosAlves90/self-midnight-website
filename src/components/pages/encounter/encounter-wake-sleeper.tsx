"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { WakeSleeperCommand } from "@/modules/encounter-session-state/application/execute-wake-sleeper";
import { isAsleepCondition } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

type Reason = WakeSleeperCommand["reason"];

export function EncounterWakeSleeper({
  encounter,
  disabled,
  onConfirm,
}: {
  encounter: EncounterDocument;
  disabled: boolean;
  onConfirm: (event: WakeSleeperCommand) => void;
}) {
  const sleepers = Object.values(encounter.state.participants).filter(
    (participant) =>
      participant.kind !== "object" &&
      encounter.session?.participants[participant.id]?.conditions.some(
        ({ conditionId }) => isAsleepCondition(conditionId),
      ),
  );
  const [selected, setSelected] = useState("");
  const [reason, setReason] = useState<Reason | "">("");
  const [degrees, setDegrees] = useState("");
  if (sleepers.length === 0) return null;

  const participantId = sleepers.some(({ id }) => id === selected)
    ? selected
    : sleepers.length === 1
      ? sleepers[0].id
      : "";
  const hearingDegrees = Number(degrees);
  const validHearing = Number.isSafeInteger(hearingDegrees) && hearingDegrees >= 3;
  const canSubmit =
    Boolean(participantId && reason) &&
    (reason !== "hearing-perception" || validHearing);
  const selectClass =
    "block min-h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

  return (
    <details className="rounded-lg border border-border/75 bg-card p-3 sm:p-4">
      <summary className="cursor-pointer text-sm font-medium">
        Confirmar despertar
      </summary>
      <p className="mt-2 text-sm text-muted-foreground">
        Use quando o personagem for sacudido, ouvir com pelo menos três graus de
        sucesso ou fizer um teste de resistência que a plataforma não registrou.
        Isso encerra o sono, sem remover outras condições.
      </p>
      <form
        className="mt-3 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSubmit || disabled || reason === "") return;
          const command = {
            type: "wake-sleeper",
            participantId,
            expectedVersion: encounter.version,
          } as const;
          onConfirm(reason === "hearing-perception"
            ? { ...command, reason, hearingDegrees }
            : { ...command, reason });
        }}
      >
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="encounter-wake-target">Personagem</Label>
            <NativeSelect
              id="encounter-wake-target"
              className={selectClass}
              value={participantId}
              disabled={disabled}
              onChange={(event) => setSelected(event.target.value)}
            >
              <option value="">Selecione o personagem</option>
              {sleepers.map(({ id, label }) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </NativeSelect>
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="encounter-wake-reason">O que despertou?</Label>
            <NativeSelect
              id="encounter-wake-reason"
              className={selectClass}
              value={reason}
              disabled={disabled}
              onChange={(event) => {
                const value = event.target.value;
                if (value === "" || value === "hearing-perception" ||
                    value === "sudden-movement" || value === "resistance-check") {
                  setReason(value);
                  setDegrees("");
                }
              }}
            >
              <option value="">Selecione o motivo</option>
              <option value="sudden-movement">Movimento brusco</option>
              <option value="hearing-perception">Percepção auditiva</option>
              <option value="resistance-check">Teste de resistência</option>
            </NativeSelect>
          </div>
          {reason === "hearing-perception" && (
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="encounter-wake-degrees">Graus de sucesso (mín. 3)</Label>
              <Input
                id="encounter-wake-degrees"
                type="number"
                min={3}
                step={1}
                value={degrees}
                disabled={disabled}
                onChange={(event) => setDegrees(event.target.value)}
              />
            </div>
          )}
        </div>
        <Button type="submit" variant="outline" disabled={!canSubmit || disabled}>
          Confirmar que acordou
        </Button>
      </form>
    </details>
  );
}
