"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getEncounterParticipantUserId, type EncounterEventCommand } from "@/modules/encounter-state";
import { getMoveBySequence } from "@/modules/encounter-state/domain/move-by";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterMoveByAction({
  encounter,
  currentUserId,
  isAdministrator,
  isApplying,
  onApply,
}: {
  encounter: EncounterDocument;
  currentUserId: string;
  isAdministrator: boolean;
  isApplying: boolean;
  onApply: (event: EncounterEventCommand) => Promise<void>;
}) {
  const [coordinates, setCoordinates] = useState({ x: "", y: "" });
  const { state, session, adminId, participantUserIds } = encounter;
  const participantId = state.activeParticipantId;
  if (!participantId || !state.started || encounter.status !== "active" || !session)
    return null;
  const actor = state.participants[participantId];
  if (
    !actor?.position || actor.kind === "object" || !actor.characterId ||
    (!(isAdministrator && adminId === currentUserId) &&
      (!participantUserIds.includes(currentUserId) ||
        getEncounterParticipantUserId(actor) !== currentUserId))
  ) return null;
  const sequence = getMoveBySequence(state, participantId);
  if (!sequence && session.participants[participantId]?.moveByAction !== true)
    return null;

  const phase = sequence ? "after" : "before";
  const budget = state.actionsByParticipant[participantId];
  const available = sequence?.standardUsed === true ||
    (!sequence && (budget?.standard ?? 0) > 0 && (budget?.move ?? 0) > 0);
  const destination = { x: Number(coordinates.x), y: Number(coordinates.y) };
  const destinationValid = [coordinates.x, coordinates.y].every((coordinate) =>
    /^-?\d+$/.test(coordinate.trim()) && Number.isSafeInteger(Number(coordinate)),
  ) && (destination.x !== actor.position.x || destination.y !== actor.position.y);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!available || !destinationValid || isApplying) return;
    void onApply({
      type: "move-by-action", participantId, phase, destination,
      expectedVersion: encounter.version,
    });
    setCoordinates({ x: "", y: "" });
  };

  return (
    <details open={sequence ? true : undefined} className="min-w-0 rounded-md border p-2">
      <summary className="cursor-pointer text-sm font-medium">Mover por Ação</summary>
      {sequence && !sequence.standardUsed ? (
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          Primeiro trecho feito. Use uma ação padrão para liberar o segundo.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-2 grid min-w-0 gap-2">
          <p className="text-xs text-muted-foreground">
            {sequence ? "Encerre o movimento dentro da distância restante."
              : "Divida um movimento a pé em dois trechos, com uma ação padrão entre eles."}
            {!available ? " É preciso ter uma ação padrão e uma de movimento." : ""}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid min-w-0 gap-1 text-xs">
              Destino X
              <Input value={coordinates.x} onChange={(event) =>
                setCoordinates({ ...coordinates, x: event.target.value })}
                placeholder={String(actor.position.x)} type="number" step="1" disabled={isApplying || !available}
                className="min-w-0" />
            </label>
            <label className="grid min-w-0 gap-1 text-xs">
              Destino Y
              <Input value={coordinates.y} onChange={(event) =>
                setCoordinates({ ...coordinates, y: event.target.value })}
                placeholder={String(actor.position.y)} type="number" step="1" disabled={isApplying || !available}
                className="min-w-0" />
            </label>
          </div>
          <Button size="sm" type="submit" variant="outline"
            disabled={!available || !destinationValid || isApplying}>
            {sequence ? "Concluir movimento" : "Fazer primeiro trecho"}
          </Button>
        </form>
      )}
    </details>
  );
}
