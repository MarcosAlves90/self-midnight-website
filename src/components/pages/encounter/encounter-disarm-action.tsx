"use client";

import React, { useState, type FormEvent } from "react";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { Button } from "@/components/ui/button";

export function EncounterDisarmAction({
  encounter,
  isApplying,
  onApplyEvent,
}: {
  encounter: EncounterDocument;
  isApplying?: boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
}) {
  const [objectId, setObjectId] = useState("");
  const [heldConfirmed, setHeldConfirmed] = useState(false);
  const [catchOnSuccess, setCatchOnSuccess] = useState(false);
  const { state } = encounter;
  const activeId = state.activeParticipantId;
  const actor = activeId ? state.participants[activeId] : undefined;
  const objects = Object.values(state.participants).filter((object) => {
    if (
      object.kind !== "object" ||
      !object.heldByParticipantId ||
      object.heldByParticipantId === activeId ||
      ("objectAttachment" in object && object.objectAttachment === "worn")
    )
      return false;
    const holder = state.participants[object.heldByParticipantId];
    return holder?.kind !== "object" && holder?.characterId !== undefined;
  });
  const selected = objects.find((object) => object.id === objectId);
  const submit = (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault();
    if (!actor || !selected || !heldConfirmed || isApplying) return;
    void onApplyEvent({
      type: "disarm-unarmed",
      participantId: actor.id,
      expectedVersion: encounter.version,
      objectId: selected.id,
      heldConfirmed: true,
      catchOnSuccess,
    });
    setHeldConfirmed(false);
  };

  const last = state.lastDisarm;
  const labels = {
    miss: "O ataque errou",
    retained: "O defensor manteve o objeto",
    dropped: "O defensor derrubou o objeto",
    caught: "O atacante pegou o objeto",
  } as const;

  if (!state.started || (!actor?.characterId && !last)) return null;
  return (
    <section
      className="grid gap-2 rounded-md border p-2"
      aria-label="Desarmar sem arma"
    >
      {last && (
        <p aria-live="polite" className="text-sm">
          {labels[last.outcome]}:{" "}
          {state.participants[last.objectId]?.label ?? last.objectId}. Ataque{" "}
          {last.attackTotal} contra CD {last.attackDifficulty}.
          {last.opposedDamage === undefined
            ? ""
            : " Dano " +
              last.opposedDamage +
              " contra Força " +
              last.opposedStrength +
              "."}
        </p>
      )}
      {actor?.characterId && actor.kind !== "object" && objects.length > 0 && (
        <form onSubmit={submit} className="grid gap-2">
          <label className="grid gap-1 text-sm">
            Objeto para desarmar
            <select
              value={objectId}
              onChange={(event) => {
                setObjectId(event.target.value);
                setHeldConfirmed(false);
              }}
              className="rounded border bg-background px-2 py-1"
            >
              <option value="">Selecione</option>
              {objects.map((object) => (
                <option key={object.id} value={object.id}>
                  {object.label} (
                  {state.participants[object.heldByParticipantId!]?.label})
                </option>
              ))}
            </select>
          </label>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={heldConfirmed}
              onChange={(event) => setHeldConfirmed(event.target.checked)}
            />
            Confirmo que está na mão do defensor, não vestido
          </label>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={catchOnSuccess}
              onChange={(event) => setCatchOnSuccess(event.target.checked)}
            />
            Pegar se o desarme for bem-sucedido (ação livre)
          </label>
          <Button
            type="submit"
            size="sm"
            disabled={!selected || !heldConfirmed || isApplying}
          >
            Desarmar sem arma (ação padrão)
          </Button>
        </form>
      )}
    </section>
  );
}
