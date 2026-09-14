import type { EncounterEvent, EncounterState } from "../domain/types";
import { getActiveEncounterParticipantIdForUser } from "../domain/participant-identity";

const ADMIN_EVENT_TYPES: readonly EncounterEvent["type"][] = [
  "add-participant",
  "remove-participant",
  "set-initiative",
  "set-position",
  "set-size-rank",
  "start-encounter",
  "spend-action",
  "delay-turn",
  "spend-team-attack",
  "add-line-of-effect-blocker",
  "remove-line-of-effect-blocker",
  "add-perception-blocker",
  "remove-perception-blocker",
  "advance-turn",
];

const PARTICIPANT_EVENT_TYPES: readonly EncounterEvent["type"][] = [
  "spend-action",
  "delay-turn",
  "advance-turn",
];

export interface EncounterEventAuthorizationInput {
  actorId: string;
  isAdministrator: boolean;
  adminId: string;
  participantUserIds: readonly string[];
  state: EncounterState;
  event: EncounterEvent;
}

export function assertEncounterCreationAuthorized(
  isAdministrator: boolean,
): void {
  if (!isAdministrator) {
    throw new Error("somente um administrador pode criar um encontro");
  }
}

export function assertEncounterEventAuthorized({
  actorId,
  isAdministrator,
  adminId,
  participantUserIds,
  state,
  event,
}: EncounterEventAuthorizationInput): void {
  if (!actorId || !adminId) {
    throw new Error("o encontro exige um usuário autenticado");
  }

  if (isAdministrator) {
    if (!ADMIN_EVENT_TYPES.includes(event.type)) {
      throw new Error("evento de encontro não permitido");
    }
    return;
  }

  if (!participantUserIds.includes(actorId)) {
    throw new Error("usuário não é participante deste encontro");
  }

  if (!PARTICIPANT_EVENT_TYPES.includes(event.type)) {
    throw new Error("participantes não podem configurar o encontro");
  }

  const activeParticipantId = getActiveEncounterParticipantIdForUser(
    state,
    actorId,
  );
  if (activeParticipantId === null) {
    throw new Error("participante só pode agir no próprio turno");
  }

  if (
    (event.type === "spend-action" || event.type === "delay-turn") &&
    event.participantId !== activeParticipantId
  ) {
    throw new Error("participante só pode agir no próprio turno");
  }

  if (
    event.type === "advance-turn" &&
    state.activeParticipantId !== activeParticipantId
  ) {
    throw new Error("participante só pode avançar o próprio turno");
  }
}
