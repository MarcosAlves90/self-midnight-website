import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import { getEncounterParticipantUserId } from "@/modules/encounter-state/domain/participant-identity";
import { getSessionActionRestriction } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterFeintAction({
  encounter,
  currentUserId,
  isAdministrator,
  isApplying,
  onApply,
}: {
  encounter: EncounterDocument;
  currentUserId: string;
  isAdministrator: boolean;
  isApplying?: boolean;
  onApply: (event: EncounterEventCommand) => Promise<void>;
}) {
  const [selected, setSelected] = useState("");
  const selectId = useId();
  const { session, state } = encounter;
  const actorId = state.activeParticipantId;
  const actor = actorId ? state.participants[actorId] : undefined;
  if (
    !actor ||
    !actorId ||
    actor.kind === "object" ||
    encounter.status !== "active" ||
    !session
  )
    return null;
  const canControl =
    (isAdministrator && encounter.adminId === currentUserId) ||
    (encounter.participantUserIds.includes(currentUserId) &&
      getEncounterParticipantUserId(actor) === currentUserId);
  const last = state.lastFeint;
  const showResult = last?.actorId === actorId && last.round === state.round;
  if (!canControl && !showResult) return null;

  const targets = Object.values(state.participants).filter(
    (target) =>
      target.id !== actorId &&
      target.kind !== "object" &&
      !!target.characterId &&
      session.participants[target.id]?.kind === "character",
  );
  const targetId = targets.some(({ id }) => id === selected) ? selected : "";
  const disabled =
    isApplying ||
    !!state.interposeWindow ||
    (state.actionsByParticipant[actorId]?.standard ?? 0) < 1 ||
    getSessionActionRestriction(session, actorId) === "stunned";
  return (
    <section
      aria-label="Manobra Fintar"
      className="grid min-w-0 gap-2 rounded-lg border p-3"
    >
      <p className="text-sm font-medium">Fintar</p>
      <p className="text-xs text-muted-foreground">
        Gasta uma ação padrão. Se vencer, o alvo fica Vulnerável contra o seu
        próximo ataque.
      </p>
      {canControl && actor.characterId && (
        <form
          className="grid min-w-0 gap-2 sm:grid-cols-[1fr_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            if (!disabled && targetId)
              void onApply({
                type: "feint",
                actorId,
                targetId,
                expectedVersion: encounter.version,
              });
          }}
        >
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor={selectId}>Alvo da finta</Label>
            <select
              id={selectId}
              value={targetId}
              disabled={disabled}
              onChange={(event) => setSelected(event.target.value)}
              className="border-input bg-transparent min-h-11 w-full min-w-0 rounded-md border px-2 text-sm"
            >
              <option value="">Selecione um personagem</option>
              {targets.map((target) => (
                <option key={target.id} value={target.id}>
                  {target.label}
                </option>
              ))}
            </select>
          </div>
          <Button
            type="submit"
            variant="outline"
            className="min-h-11"
            disabled={disabled || !targetId}
          >
            Fintar
          </Button>
        </form>
      )}
      {showResult && (
        <p className="text-xs" role="status">
          {last.outcome === "success"
            ? "Finta bem-sucedida"
            : last.outcome === "failed"
              ? "Finta resistida"
              : "Finta sem efeito"}
          {last.checkTotal !== undefined && last.resistanceTotal !== undefined
            ? ` (${last.checkTotal} contra ${last.resistanceTotal})`
            : ""}
          .
        </p>
      )}
    </section>
  );
}
