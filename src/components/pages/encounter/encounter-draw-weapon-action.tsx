import { Button } from "@/components/ui/button";
import { listDrawableSessionWeapons } from "@/modules/character-assets/domain/session-equipment";
import {
  getEncounterParticipantUserId,
  type EncounterEventCommand,
} from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterDrawWeaponAction({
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
  onApply: (event: EncounterEventCommand) => Promise<void>;
}) {
  const { state, session, adminId, participantUserIds } = encounter;
  const participantId = state.activeParticipantId;
  if (encounter.status !== "active" || !state.started || !participantId || !session)
    return null;
  const participant = state.participants[participantId];
  if (
    !participant?.characterId ||
    participant.kind === "object" ||
    !(scopedParticipantId !== undefined
      ? encounter.tabletop && isAdministrator && scopedParticipantId === participantId
      : (isAdministrator && adminId === currentUserId) ||
        (participantUserIds.includes(currentUserId) && getEncounterParticipantUserId(participant) === currentUserId))
  )
    return null;
  const weapons = listDrawableSessionWeapons(session, participantId);
  if (weapons.length === 0) return null;

  return (
    <section aria-label="Sacar equipamento" className="min-w-0 space-y-2">
      <p className="text-xs text-muted-foreground">
        Sacar usa uma ação de movimento. Com Sacar Rápido, é uma ação livre.
      </p>
      <ul className="space-y-1.5">
        {weapons.map(({ id, name }) => (
          <li key={id}>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-auto min-h-9 w-full whitespace-normal text-left [overflow-wrap:anywhere]"
              disabled={isApplying}
              onClick={() => {
                void onApply({
                  type: "draw-session-weapon",
                  participantId,
                  assetId: id,
                  expectedVersion: encounter.version,
                });
              }}
            >
              Sacar {name}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
