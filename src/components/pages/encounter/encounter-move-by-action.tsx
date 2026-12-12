"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { EncounterAreaOriginBoard } from "./encounter-area-origin-board";
import { getEncounterParticipantUserId, isLineOfEffectBlocked, type EncounterEventCommand, type EncounterPosition } from "@/modules/encounter-state";
import { getMoveBySequence, isMoveByDistanceAllowed } from "@/modules/encounter-state/domain/move-by";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterMoveByAction({
  encounter,
  currentUserId,
  scopedParticipantId,
  isAdministrator,
  isApplying,
  onApply,
}: {
  encounter: EncounterDocument;
  currentUserId: string;
  scopedParticipantId?: string;
  isAdministrator: boolean;
  isApplying: boolean;
  onApply: (event: EncounterEventCommand) => Promise<EncounterDocument | undefined>;
}) {
  const [selection, setSelection] = useState<{ key: string; point: EncounterPosition }>();
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const { state, session, adminId, participantUserIds } = encounter;
  const participantId = state.activeParticipantId;
  if (!participantId || !state.started || encounter.status !== "active" || !session)
    return null;
  const actor = state.participants[participantId];
  if (
    !actor?.position || actor.kind === "object" || !actor.characterId ||
    !(scopedParticipantId !== undefined
      ? encounter.tabletop && isAdministrator && scopedParticipantId === participantId
      : (isAdministrator && adminId === currentUserId) ||
        (participantUserIds.includes(currentUserId) && getEncounterParticipantUserId(actor) === currentUserId))
  ) return null;
  const sequence = getMoveBySequence(state, participantId);
  if (!sequence && session.participants[participantId]?.moveByAction !== true)
    return null;

  const phase = sequence ? "after" : "before";
  const budget = state.actionsByParticipant[participantId];
  const available = sequence?.standardUsed === true ||
    (!sequence && (budget?.standard ?? 0) > 0 && (budget?.move ?? 0) > 0);
  const position = actor.position;
  const sceneKey = JSON.stringify([encounter.id, encounter.version, participantId, phase]);
  const destination = selection?.key === sceneKey ? selection.point : undefined;
  const isSelectable = (point: EncounterPosition) => {
    if ((point.x === position.x && point.y === position.y) ||
        isLineOfEffectBlocked(position, point, state.lineOfEffectBlockers) ||
        Object.values(state.participants).some((row) =>
          row.id !== participantId && row.position?.x === point.x && row.position.y === point.y)) return false;
    return !sequence || isMoveByDistanceAllowed(sequence.from, sequence.intermediate, point, sequence.maximumFeet);
  };
  const disabled = !available || isApplying || sending;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy.current || disabled || !destination || !isSelectable(destination)) return;
    busy.current = true;
    setSending(true);
    setError(undefined);
    try {
      const result = await onApply({
        type: "move-by-action", participantId, phase, destination,
        expectedVersion: encounter.version,
      });
      if (result) setSelection(undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível mover a ficha.");
    } finally {
      busy.current = false;
      setSending(false);
    }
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
          <p className="text-xs text-muted-foreground">
            O tabuleiro marca casas ocupadas, trajetos bloqueados e o limite já conhecido.
            A mesa confirma a distância disponível após considerar velocidade e terreno.
          </p>
          <EncounterAreaOriginBoard
            key={sceneKey}
            purpose="destination"
            center={position}
            origin={destination}
            radiusFeet={0}
            pieces={Object.values(state.participants).flatMap(({ id, label, position }) =>
              position ? [{ id, label, position }] : [])}
            isSelectable={isSelectable}
            disabled={disabled}
            onSelect={(point) => {
              setSelection({ key: sceneKey, point });
              setError(undefined);
            }}
          />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button size="sm" type="submit" variant="outline"
            disabled={disabled || !destination || !isSelectable(destination)}>
            {sequence ? "Concluir movimento" : "Fazer primeiro trecho"}
          </Button>
        </form>
      )}
    </details>
  );
}
