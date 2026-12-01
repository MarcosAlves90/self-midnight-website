"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import type { MeditativeTranceCommand, TranceReceipt } from "@/modules/encounter-session-state/application/execute-meditative-trance";
import { getMeditativeTrance } from "@/modules/session-state/domain/meditative-trance";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const outcomes: Readonly<Record<TranceReceipt["outcome"], string>> = {
  entered: "Entrou em transe",
  failed: "Não conseguiu entrar em transe",
  left: "Encerrou o transe voluntariamente",
  detected: "O observador detectou sinais vitais",
  "not-detected": "O observador não detectou sinais vitais",
};

export function EncounterMeditativeTrance({
  encounter, onApply, isApplying,
}: {
  encounter: EncounterDocument;
  onApply: (event: MeditativeTranceCommand) => Promise<void>;
  isApplying?: boolean;
}) {
  const [selectedId, setSelectedId] = useState("");
  const [observerId, setObserverId] = useState("");
  const [uninterrupted, setUninterrupted] = useState(false);
  const inputId = useId();
  const { session, state } = encounter;
  if (encounter.status !== "active" || !session) return null;
  const participants = Object.values(state.participants).filter((entry) =>
    entry.kind !== "object" && entry.characterId && session.participants[entry.id]?.kind === "character");
  const selected = participants.find(({ id }) => id === selectedId);
  const observer = participants.find(({ id }) => id === observerId && id !== selectedId);
  const active = selected && getMeditativeTrance(session, selected.id);
  const last = state.lastMeditativeTrance?.participantId === selectedId ? state.lastMeditativeTrance : undefined;
  const disabled = isApplying || !!state.interposeWindow;
  if (!participants.length) return null;
  const selectClass = "border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 text-sm";
  const choose = (id: string) => {
    setSelectedId(id);
    setObserverId("");
    setUninterrupted(false);
  };
  const dispatch = (operation: MeditativeTranceCommand["operation"]) => {
    if (disabled || !selected) return;
    const base = { type: "meditative-trance", expectedVersion: encounter.version, participantId: selected.id } as const;
    if (operation === "enter" && !active && uninterrupted) {
      setUninterrupted(false);
      void onApply({ ...base, operation, uninterruptedSeconds: 60 });
    } else if (operation === "leave" && active) {
      void onApply({ ...base, operation });
    } else if (operation === "assess" && active && observer) {
      void onApply({ ...base, operation, observerId: observer.id });
    }
  };

  return (
    <details className="min-w-0 rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-medium">Transe meditativo</summary>
      <div className="mt-3 grid min-w-0 gap-3">
        <label htmlFor={inputId} className="grid gap-1 text-xs">Personagem
          <NativeSelect id={inputId} className={selectClass} disabled={disabled} value={selected?.id ?? ""}
            onChange={(event) => choose(event.target.value)}>
            <option value="">Selecione</option>
            {participants.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
          </NativeSelect>
        </label>
        {last && <p role="status" className="break-words rounded-md bg-muted/40 p-2 text-xs">
          {outcomes[last.outcome]}{last.total !== undefined && last.difficulty !== undefined
            ? ` (${last.total} contra CD ${last.difficulty})` : ""}.
        </p>}
        {selected && !active && <>
          <p className="text-xs text-muted-foreground">
            Exige a vantagem Transe. O teste de Prontidão tem CD 15.
          </p>
          <label className="flex items-start gap-2 text-xs">
            <Checkbox className="mt-0.5" checked={uninterrupted} disabled={disabled}
              onCheckedChange={(state) => setUninterrupted((state === true))} />
            Confirmo que o personagem meditou por um minuto sem interrupção.
          </label>
          <Button type="button" variant="outline" className="min-h-11 justify-self-start"
            disabled={disabled || !uninterrupted} onClick={() => dispatch("enter")}>
            Testar para entrar
          </Button>
        </>}
        {selected && active && <>
          <p className="text-xs text-muted-foreground">
            Está consciente do que acontece, mas não pode agir até sair voluntariamente. Apoio à respiração e suspensão de veneno valem para os perigos registrados no encontro.
          </p>
          <Button type="button" variant="outline" className="min-h-11 justify-self-start" disabled={disabled} onClick={() => dispatch("leave")}>
            Encerrar voluntariamente
          </Button>
          <div className="grid min-w-0 gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
            <label htmlFor={`${inputId}-observer`} className="grid gap-1 text-xs">Observador
              <NativeSelect id={`${inputId}-observer`} className={selectClass} disabled={disabled} value={observer?.id ?? ""}
                onChange={(event) => setObserverId(event.target.value)}>
                <option value="">Selecione</option>
                {participants.filter(({ id }) => id !== selected.id).map((entry) =>
                  <option key={entry.id} value={entry.id}>{entry.label}</option>)}
              </NativeSelect>
            </label>
            <Button type="button" variant="outline" className="min-h-11"
              disabled={disabled || !observer} onClick={() => dispatch("assess")}>
              Testar sinais vitais
            </Button>
          </div>
        </>}
      </div>
    </details>
  );
}
