import { canPlayEncounterParticipant } from "./encounter-ui";
import { Button } from "@/components/ui/button";
import { getEncounterParticipantUserId, type EncounterEventCommand } from "@/modules/encounter-state";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterDefendAction({ encounter, currentUserId, isAdministrator, scopedGmTurn = false, disabled, apply }: {
  encounter: EncounterDocument;
  currentUserId: string;
  isAdministrator: boolean;
  disabled: boolean;
  scopedGmTurn?: boolean;
  apply: (command: EncounterEventCommand) => Promise<void>;
}) {
  const { state, session } = encounter;
  const id = state.activeParticipantId;
  const participant = id ? state.participants[id] : undefined;
  const isOwner = participant && getEncounterParticipantUserId(participant) === currentUserId &&
    encounter.participantUserIds.includes(currentUserId);
  const canPlayNormally = encounter.tabletop
    ? canPlayEncounterParticipant(participant, currentUserId, isAdministrator) && (isAdministrator || isOwner)
    : isOwner || (isAdministrator && currentUserId === encounter.adminId);
  if (!id || !participant || participant.kind === "object" || encounter.status !== "active" ||
      !(canPlayNormally || (isAdministrator && scopedGmTurn))) return null;
  let canAct = session !== undefined && !state.interposeWindow &&
    !participant.defending && (state.actionsByParticipant[id]?.standard ?? 0) > 0;
  try {
    assertSessionActionAllowed(session, id, "standard", "physical");
  } catch {
    canAct = false;
  }
  return (
    <section aria-label="Manobra Defender" className="grid min-w-0 gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_auto] sm:items-center">
      <div>
        <p className="text-sm font-medium">Defender</p>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {participant.defending ? "Defesa ativa rolada até o início do próximo turno."
            : "Gasta uma ação padrão. Role a defesa contra ataques diretos até seu próximo turno."}
        </p>
      </div>
      <Button type="button" variant="outline" disabled={disabled || !canAct}
        className="min-h-11 w-full sm:w-auto"
        onClick={() => void apply({ type: "begin-defend", participantId: id, expectedVersion: encounter.version })}>
        {participant.defending ? "Defesa ativa" : "Começar a defender"}
      </Button>
    </section>
  );
}
