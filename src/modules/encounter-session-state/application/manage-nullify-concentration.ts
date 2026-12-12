import type { D20Roller } from "@/modules/check-resolution";
import {
  applyEncounterEvent,
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import { isSessionDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import {
  executePowerNullifyConcentrationMaintenance,
  executePowerNullifyConcentrationReactivation,
} from "@/modules/power-uses/domain/execute-power-nullify";
import {
  getSessionActionRestriction,
  type SessionState,
} from "@/modules/session-state";
import { ConcentrationAfflictionError } from "./manage-affliction-concentration";

export interface ConcentrationNullifyCommand {
  type: "manage-nullify-concentration";
  participantId: string;
  concentrationId: string;
  turnKey: string;
  expectedVersion?: number;
  mode: "maintain" | "end" | "reactivate";
}

function remove(state: EncounterState, suppressionId: string): EncounterState {
  return applyEncounterEvent(state, {
    type: "remove-nullify-suppression",
    suppressionId,
  }).state;
}

export function pruneNullifySuppression(
  state: EncounterState,
  previous?: EncounterState,
): EncounterState {
  let next = state;
  const previousKey = previous
    ? String(previous.round) + ":" + previous.activeParticipantId
    : undefined;
  for (const entry of state.nullifySuppressions ?? []) {
    const { nullifierId, effectUserId, nextMaintenanceTurnKey } = entry.token;
    const dueRound = Number(nextMaintenanceTurnKey.split(":", 1)[0]);
    if (
      !Object.hasOwn(state.participants, nullifierId) ||
      !Object.hasOwn(state.participants, effectUserId) ||
      (Number.isSafeInteger(dueRound) && state.round > dueRound) ||
      previousKey === nextMaintenanceTurnKey
    )
      next = remove(next, entry.id);
  }
  return next;
}

export function manageNullifyConcentration(input: {
  state: EncounterState;
  session: SessionState;
  event: ConcentrationNullifyCommand;
  userId: string;
  adminId: string;
  isAdministrator: boolean;
  scopedParticipantId?: string;
  roller: D20Roller;
}) {
  const { state, session, event } = input;
  const actor = Object.hasOwn(state.participants, event.participantId)
    ? state.participants[event.participantId]
    : undefined;
  if (
    !actor ||
    actor.kind === "object" ||
    (input.scopedParticipantId !== actor.id && getEncounterParticipantUserId(actor) !== input.userId &&
      !(input.isAdministrator && input.adminId === input.userId))
  )
    throw new ConcentrationAfflictionError(
      403,
      "Só o titular ou o mestre pode gerenciar a supressão.",
    );
  const entry = state.nullifySuppressions?.find(
    (item) => item.id === event.concentrationId,
  );
  if (!entry) return { state, session };
  const { token } = entry;
  const expectedActor =
    event.mode === "reactivate" ? token.effectUserId : token.nullifierId;
  if (actor.id !== expectedActor)
    throw new ConcentrationAfflictionError(
      403,
      "O participante não pode executar esta ação de supressão.",
    );
  const turnKey = String(state.round) + ":" + state.activeParticipantId;
  if (
    event.mode === "maintain" &&
    event.turnKey === token.lastMaintainedTurnKey
  )
    return { state, session };
  if (event.turnKey !== turnKey)
    throw new ConcentrationAfflictionError(409, "O turno informado já mudou.");
  if (event.mode === "end") return { state: remove(state, entry.id), session };
  try {
    if (event.mode === "reactivate") {
      const result = executePowerNullifyConcentrationReactivation(
        state,
        session,
        {
          participantId: actor.id,
          turnKey,
          concentration: token,
        },
        input.roller,
      );
      return {
        state: result.concentration
          ? result.encounter
          : remove(result.encounter, entry.id),
        session: result.session,
      };
    }
    if (
      state.activeParticipantId !== actor.id ||
      turnKey !== token.nextMaintenanceTurnKey
    )
      throw new Error("A manutenção exige o turno devido do personagem.");
    if (
      getSessionActionRestriction(session, actor.id) === "stunned" ||
      !isSessionDevicePowerAvailable(session, actor.id, token.powerId)
    )
      return { state: remove(state, entry.id), session };
    const result = executePowerNullifyConcentrationMaintenance(
      state,
      token,
      session,
    );
    return {
      state: applyEncounterEvent(result.encounter, {
        type: "upsert-nullify-suppression",
        suppression: { ...entry, token: result.concentration },
      }).state,
      session,
    };
  } catch (cause) {
    throw new ConcentrationAfflictionError(
      409,
      cause instanceof Error ? cause.message : "Supressão inválida.",
    );
  }
}
