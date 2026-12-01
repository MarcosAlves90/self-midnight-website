"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState, type FormEvent } from "react";
import { ToolAvailabilityField } from "@/components/shared/tool-availability-field";
import type { ToolAvailability } from "@/modules/skill-resolution/domain/tool-circumstance";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { listTreatmentReviveConditions } from "@/modules/encounter-session-state/application/execute-treatment-revive";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterTreatmentRevive({
  encounter,
  onApplyEvent,
  isApplying,
}: {
  encounter: EncounterDocument;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
  isApplying?: boolean;
}) {
  const [targetId, setTargetId] = useState("");
  const [conditionId, setConditionId] = useState("");
  const [toolSelection, setToolSelection] = useState<{
    actorId: string; targetId: string; value: ToolAvailability;
  }>();
  const targetInput = useId();
  const conditionInput = useId();
  const { state, session } = encounter;
  const actor = state.activeParticipantId
    ? state.participants[state.activeParticipantId]
    : undefined;
  if (!state.started || !session) return null;
  const choices = Object.values(state.participants).flatMap((target) => {
    if (target.kind === "object" || target.id === actor?.id) return [];
    const conditions = listTreatmentReviveConditions(session, target.id);
    return conditions.length ? [{ target, conditions }] : [];
  });
  const choice = choices.find(({ target }) => target.id === targetId);
  const selected =
    choice?.conditions.find(({ id }) => id === conditionId) ??
    (choice?.conditions.length === 1 ? choice.conditions[0] : undefined);
  const tools = toolSelection && toolSelection.actorId === actor?.id &&
    toolSelection.targetId === choice?.target.id ? toolSelection.value : "adequate";
  const last = state.lastTreatmentRevive;
  if (!choices.length && !last) return null;
  const canSubmit =
    actor?.characterId &&
    state.actionsByParticipant[actor.id]?.standard &&
    selected &&
    !isApplying;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit || !actor || !selected) return;
    void onApplyEvent({
      type: "treatment-revive",
      participantId: actor.id,
      targetId,
      conditionInstanceId: selected.id,
      tools,
      expectedVersion: encounter.version,
    });
  }

  return (
    <details
      className="min-w-0 rounded-lg border p-3"
      open={last ? true : undefined}
    >
      <summary className="cursor-pointer text-sm font-medium">
        Reviver com Tratamento
      </summary>
      <div className="mt-2 grid min-w-0 gap-2">
        {last && (
          <p
            role="status"
            className="break-words rounded-md bg-muted/40 p-2 text-sm"
          >
            {last.outcome === "revived"
              ? "Reviver funcionou."
              : "Reviver falhou."}{" "}
            {state.participants[last.targetId]?.label ?? "Paciente"}:{" "}
            {last.conditionLabel}.
            {last.total === undefined
              ? ""
              : ` Total ${last.total} contra CD 15.`}
          </p>
        )}
        {actor?.characterId && choices.length > 0 && (
          <form className="grid min-w-0 gap-2" onSubmit={submit}>
            <p className="text-xs text-muted-foreground">
              Ação padrão, CD 15, com Tratamento treinado. Se o paciente estiver
              moribundo, estabilize antes.
            </p>
            <div className="grid min-w-0 gap-1">
              <Label htmlFor={targetInput}>Paciente</Label>
              <NativeSelect
                id={targetInput}
                value={choice ? targetId : ""}
                disabled={isApplying}
                className="min-h-11 w-full min-w-0 rounded-md border bg-background px-2 text-sm"
                onChange={(event) => {
                  setTargetId(event.target.value);
                  setConditionId("");
                  setToolSelection(undefined);
                }}
              >
                <option value="">Selecione</option>
                {choices.map(({ target }) => (
                  <option key={target.id} value={target.id}>
                    {target.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            {choice && (
              <div className="grid min-w-0 gap-1">
                <Label htmlFor={conditionInput}>Condição a tratar</Label>
                <NativeSelect
                  id={conditionInput}
                  value={selected?.id ?? ""}
                  disabled={isApplying}
                  className="min-h-11 w-full min-w-0 rounded-md border bg-background px-2 text-sm"
                  onChange={(event) => setConditionId(event.target.value)}
                >
                  <option value="">Selecione</option>
                  {choice.conditions.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}
            <ToolAvailabilityField value={tools} medical disabled={isApplying || !choice}
              onChange={(value) => { if (actor && choice) setToolSelection({ actorId: actor.id, targetId: choice.target.id, value }); }} />
            <Button
              type="submit"
              variant="outline"
              className="min-h-11"
              disabled={!canSubmit}
            >
              Reviver
            </Button>
          </form>
        )}
      </div>
    </details>
  );
}
