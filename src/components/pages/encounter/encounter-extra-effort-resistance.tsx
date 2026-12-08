"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  getEncounterParticipantUserId,
  type EncounterEventCommand,
} from "@/modules/encounter-state";
import { getExtraEffortAfflictionResistanceOptions, hasExtraEffortAfflictionResistanceSource } from "@/modules/encounter-session-state/application/execute-extra-effort-affliction-resistance";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function getVisibleExtraEffortResistanceOptions(
  encounter: EncounterDocument,
  currentUserId: string,
) {
  const activeId = encounter.state.activeParticipantId;
  const participant = activeId ? encounter.state.participants[activeId] : undefined;
  return activeId && participant && encounter.status === "active" &&
    getEncounterParticipantUserId(participant) === currentUserId
    ? getExtraEffortAfflictionResistanceOptions(encounter.state, encounter.session, activeId)
    : [];
}

export function EncounterExtraEffortResistance({
  encounter,
  currentUserId,
  isApplying,
  onApplyEvent,
}: {
  encounter: EncounterDocument;
  currentUserId: string;
  isApplying?: boolean;
  onApplyEvent: (
    event: EncounterEventCommand,
  ) => Promise<EncounterDocument | undefined>;
}) {
  const [selected, select] = useState("");
  const [confirmed, setConfirmed] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [feedback, setFeedback] = useState("");
  const active = encounter.state.activeParticipantId;
  const participant = active ? encounter.state.participants[active] : undefined;
  if (
    !active ||
    !participant ||
    encounter.status !== "active" ||
    getEncounterParticipantUserId(participant) !== currentUserId
  )
    return null;

  const options = getVisibleExtraEffortResistanceOptions(encounter, currentUserId);
  const candidate = options.find(({ id }) => id === selected) ?? options[0];
  if (!candidate && !feedback) return null;
  const fingerprint = candidate
    ? JSON.stringify([encounter.version, candidate.id])
    : undefined;
  const confirm = fingerprint !== undefined && fingerprint === confirmed;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirm || submitted || isApplying || !active || !candidate) return;
    setSubmitted(true);
    try {
      const updated = await onApplyEvent({
        type: "extra-effort-affliction-resistance",
        participantId: active,
        scheduleId: candidate.id,
        expectedVersion: encounter.version,
      });
      if (!updated) return;
      const remains = hasExtraEffortAfflictionResistanceSource(
        updated.state, updated.session, active, candidate.id,
      );
      setFeedback(remains ? "A Aflição continua." : "Você resistiu à Aflição.");
      setConfirmed("");
    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message
          : "Não foi possível usar a Resistência.",
      );
    } finally {
      setSubmitted(false);
    }
  }

  return (
    <section
      aria-label="Resistência por Esforço Extra"
      className="space-y-2 rounded-md border p-3"
    >
      {feedback && <p role="status">{feedback}</p>}
      {candidate && (
        <form onSubmit={submit} className="space-y-2">
          <label className="block">
            Aflição para Resistência por Esforço Extra
            <NativeSelect
              className="mt-1 block w-full rounded-md border border-input bg-background px-2 py-1.5"
              value={candidate.id}
              onChange={(event) => {
                select(event.target.value);
                setConfirmed("");
              }}
              disabled={submitted || isApplying}
            >
              {options.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="block">
            <Checkbox
              className="mr-2"
              checked={confirm}
              onCheckedChange={(state) => setConfirmed((state === true) ? (fingerprint ?? "") : "")
              }
              disabled={submitted || isApplying}
            />
            {candidate.defersFatigue
              ? "Confirmo o teste extra. A fadiga não se aplica antes do próximo turno nem enquanto este efeito controlar o personagem."
              : "Confirmo a resistência adicional e a fadiga no próximo turno."}
          </label>
          <Button type="submit" disabled={!confirm || submitted || isApplying}>
            Resistir com Esforço Extra
          </Button>
        </form>
      )}
    </section>
  );
}
