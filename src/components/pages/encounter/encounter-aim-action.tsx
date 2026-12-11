import { canPlayEncounterParticipant } from "./encounter-ui";
import { Button } from "@/components/ui/button";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { getEncounterParticipantUserId } from "@/modules/encounter-state/domain/participant-identity";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";

export function EncounterAimAction({
  encounter,
  currentUserId,
  isAdministrator,
  isApplying,
  scopedGmTurn = false,
  onApply,
}: {
  encounter: EncounterDocument;
  currentUserId: string;
  isAdministrator: boolean;
  isApplying?: boolean;
  scopedGmTurn?: boolean;
  onApply: (command: EncounterEventCommand) => Promise<void>;
}) {
  const { state, session, version } = encounter;
  const id = state.activeParticipantId;
  const participant = id ? state.participants[id] : undefined;
  if (
    !id ||
    !participant ||
    participant.kind === "object" ||
    encounter.status !== "active"
  )
    return null;
  const aim = participant.aimManeuver;
  const isOwner = encounter.participantUserIds.includes(currentUserId) &&
    getEncounterParticipantUserId(participant) === currentUserId;
  const canControl = encounter.tabletop
    ? (isAdministrator && scopedGmTurn) ||
      (canPlayEncounterParticipant(participant, currentUserId, isAdministrator) && (isAdministrator || isOwner))
    : (isAdministrator && encounter.adminId === currentUserId) || isOwner;
  if (!canControl && !aim) return null;

  const maintained = aim?.maintainedRound === state.round;
  let canAct = session !== undefined && !state.interposeWindow;
  try {
    assertSessionActionAllowed(
      session,
      id,
      aim ? "free" : "standard",
      "physical",
    );
  } catch {
    canAct = false;
  }
  const disabled =
    !canAct ||
    isApplying ||
    maintained ||
    (!aim && (state.actionsByParticipant[id]?.standard ?? 0) < 1);

  return (
    <section
      aria-label="Manobra Mirar"
      className="grid min-w-0 gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_auto] sm:items-center"
    >
      <div className="min-w-0">
        <p className="text-sm font-medium">Mirar</p>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {maintained
            ? "Mira mantida. O próximo ataque elegível recebe o bônus."
            : aim
              ? "Vulnerável enquanto mira. Mantenha a mira antes do ataque."
              : "Gasta uma ação padrão e deixa o personagem Vulnerável enquanto mira."}
        </p>
      </div>
      {canControl && (
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          className="min-h-11 w-full sm:w-auto"
          onClick={() =>
            void onApply({
              type: aim ? "maintain-aim" : "begin-aim",
              participantId: id,
              expectedVersion: version,
            })
          }
        >
          {maintained
            ? "Mira mantida"
            : aim
              ? "Manter mira"
              : "Começar a mirar"}
        </Button>
      )}
    </section>
  );
}
