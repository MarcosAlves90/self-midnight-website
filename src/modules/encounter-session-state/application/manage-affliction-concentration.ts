import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import {
  applyEncounterEvent,
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  createAfflictionRecoverySchedule,
  executePowerAfflictionConcentrationMaintenance,
  getPowerConcentrationAfflictionIdentity,
} from "@/modules/power-uses";
import {
  getSessionActionRestriction,
  type SessionState,
} from "@/modules/session-state";

export interface ConcentrationAfflictionCommand {
  type: "manage-affliction-concentration";
  participantId: string;
  concentrationId: string;
  turnKey: string;
  mode: "maintain" | "end";
}

export class ConcentrationAfflictionError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function removeConcentration(state: EncounterState, concentrationId: string) {
  return applyEncounterEvent(state, {
    type: "remove-concentration-affliction",
    concentrationId,
  }).state;
}

export function pruneDeviceAfflictionConcentration(state: EncounterState, session: SessionState): EncounterState {
  let next = state;
  for (const token of state.concentrationAfflictions ?? []) {
    if (!isEncounterDevicePowerAvailable(state, session, token.actorId, token.power.id))
      next = removeConcentration(next, getPowerConcentrationAfflictionIdentity(token));
  }
  return next;
}

export function pruneAbsentAfflictionConcentration(
  state: EncounterState,
): EncounterState {
  let next = state;
  for (const token of state.concentrationAfflictions ?? []) {
    if (
      !Object.hasOwn(state.participants, token.actorId) ||
      !Object.hasOwn(state.participants, token.targetId)
    ) {
      next = removeConcentration(
        next,
        getPowerConcentrationAfflictionIdentity(token),
      );
    }
  }
  return next;
}

/** Omission releases the repeat-save effect, never the target's own condition. */
export function expireMissedAfflictionConcentration(
  previous: EncounterState,
  next: EncounterState,
): EncounterState {
  let result = next;
  const ending = previous.activeParticipantId;
  const turnKey = `${previous.round}:${ending}`;
  for (const token of next.concentrationAfflictions ?? []) {
    const dueRound = Number(token.nextMaintenanceTurnKey.split(":", 1)[0]);
    if (
      !Object.hasOwn(next.participants, token.actorId) ||
      !Object.hasOwn(next.participants, token.targetId) ||
      (Number.isSafeInteger(dueRound) && next.round > dueRound) ||
      (ending !== null &&
        token.actorId === ending &&
        token.nextMaintenanceTurnKey === turnKey)
    ) {
      result = removeConcentration(
        result,
        getPowerConcentrationAfflictionIdentity(token),
      );
    }
  }
  return result;
}

export async function manageAfflictionConcentration(input: {
  state: EncounterState;
  session: SessionState;
  event: ConcentrationAfflictionCommand;
  userId: string;
  adminId: string;
  isAdministrator: boolean;
  roller: D20Roller;
  loadTargetCharacter: (participantId: string) => Promise<CharacterDocument>;
}) {
  const { state, session, userId, adminId, event, isAdministrator, roller } =
    input;
  const actor = Object.hasOwn(state.participants, event.participantId)
    ? state.participants[event.participantId]
    : undefined;
  if (
    !actor ||
    actor.kind === "object" ||
    (getEncounterParticipantUserId(actor) !== userId &&
      !(isAdministrator && userId === adminId))
  ) {
    throw new ConcentrationAfflictionError(
      403,
      "Só o titular ou GM deste encontro pode conduzir a concentração.",
    );
  }
  const token = state.concentrationAfflictions?.find(
    (entry) =>
      getPowerConcentrationAfflictionIdentity(entry) === event.concentrationId,
  );
  if (!token) return { state, session };
  if (token.actorId !== actor.id)
    throw new ConcentrationAfflictionError(
      403,
      "A concentração não pertence a este personagem.",
    );
  const turnKey = `${state.round}:${state.activeParticipantId}`;
  if (event.turnKey !== turnKey) {
    if (
      event.mode === "maintain" &&
      token.lastMaintainedTurnKey === event.turnKey
    )
      return { state, session };
    throw new ConcentrationAfflictionError(
      409,
      "O turno deste pedido de concentração já mudou.",
    );
  }
  if (event.mode === "end")
    return {
      state: removeConcentration(state, event.concentrationId),
      session,
    };
  if (!isEncounterDevicePowerAvailable(state, session, actor.id, token.power.id))
    return { state: removeConcentration(state, event.concentrationId), session };
  if (token.lastMaintainedTurnKey === turnKey) return { state, session };
  if (
    state.activeParticipantId === actor.id &&
    token.nextMaintenanceTurnKey === turnKey &&
    getSessionActionRestriction(session, actor.id) === "stunned"
  ) {
    return {
      state: removeConcentration(state, event.concentrationId),
      session,
    };
  }

  if (
    state.activeParticipantId !== actor.id ||
    token.nextMaintenanceTurnKey !== turnKey
  ) {
    throw new ConcentrationAfflictionError(
      409,
      "A manutenção exige o turno devido do personagem.",
    );
  }

  try {
    const targetCharacter = await input.loadTargetCharacter(token.targetId);
    const result = executePowerAfflictionConcentrationMaintenance(
      state,
      session,
      token,
      roller,
      targetCharacter,
    );
    let nextState = result.concentration
      ? applyEncounterEvent(result.encounter, {
          type: "enqueue-concentration-afflictions",
          concentrations: [result.concentration],
        }).state
      : removeConcentration(result.encounter, event.concentrationId);
    if (result.application?.changed && result.stage) {
      const recovery = createAfflictionRecoverySchedule({
        actorId: token.actorId,
        targetId: token.targetId,
        power: token.power,
        effectId: token.effectId,
        modifiers: [],
        difficulty: { label: "CD", kind: "cd", value: token.effectRank + 10 },
      });
      nextState = applyEncounterEvent(
        nextState,
        result.stage.failureDegree < 3
          ? {
              type: "enqueue-affliction-recovery-schedules",
              schedules: [recovery],
            }
          : {
              type: "remove-affliction-recovery-schedules",
              scheduleIds: [recovery.id],
            },
      ).state;
    }
    return { state: nextState, session: result.session };
  } catch (cause) {
    throw new ConcentrationAfflictionError(
      409,
      cause instanceof Error ? cause.message : "Concentração inválida.",
    );
  }
}
