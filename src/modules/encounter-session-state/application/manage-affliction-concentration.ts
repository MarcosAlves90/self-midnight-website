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
  getPowerConcentrationAfflictionIdentity,
} from "@/modules/power-uses";
import { getPowerConcentrationAfflictionCommandId } from "@/modules/power-uses/domain/concentration-affliction-ledger";
import { executePowerAfflictionConcentrationGroup } from "@/modules/power-uses/domain/execute-concentration-power-affliction";
import {
  getSessionActionRestriction,
  type SessionState,
} from "@/modules/session-state";

export interface ConcentrationAfflictionCommand {
  type: "manage-affliction-concentration";
  participantId: string;
  concentrationId: string;
  turnKey: string;
  expectedVersion?: number;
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

/** Omission releases the repeat-save effect, never the target's own condition. */
export function expireMissedAfflictionConcentration(
  previous: EncounterState | undefined,
  next: EncounterState,
): EncounterState {
  let result = next;
  const ending = previous?.activeParticipantId;
  const turnKey = previous && `${previous.round}:${ending}`;
  for (const token of next.concentrationAfflictions ?? []) {
    const dueRound = Number(token.nextMaintenanceTurnKey.split(":", 1)[0]);
    if (
      !Object.hasOwn(next.participants, token.actorId) ||
      !Object.hasOwn(next.participants, token.targetId) ||
      (Number.isSafeInteger(dueRound) && next.round > dueRound) ||
      (ending != null &&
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
  scopedParticipantId?: string;
  roller: D20Roller;
  loadTargetCharacter: (participantId: string) => Promise<CharacterDocument>;
  beforeRolling?: () => void;
}) {
  const { state, session, userId, adminId, event, isAdministrator, roller } =
    input;
  const actor = Object.hasOwn(state.participants, event.participantId)
    ? state.participants[event.participantId]
    : undefined;
  if (
    !actor ||
    actor.kind === "object" ||
    (input.scopedParticipantId !== actor.id && getEncounterParticipantUserId(actor) !== userId &&
      !(isAdministrator && userId === adminId))
  ) {
    throw new ConcentrationAfflictionError(
      403,
      "Só o titular ou GM deste encontro pode conduzir a concentração.",
    );
  }
  const members = (state.concentrationAfflictions ?? []).filter(
    (entry) => getPowerConcentrationAfflictionCommandId(entry) === event.concentrationId,
  );
  const token = members[0];
  if (!token) return { state, session };
  const end = () => members.reduce(
    (current, entry) => removeConcentration(current, getPowerConcentrationAfflictionIdentity(entry)),
    state,
  );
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
      state: end(),
      session,
    };
  if (!isEncounterDevicePowerAvailable(state, session, actor.id, token.power.id))
    return { state: end(), session };
  if (token.lastMaintainedTurnKey === turnKey) return { state, session };
  if (
    state.activeParticipantId === actor.id &&
    token.nextMaintenanceTurnKey === turnKey &&
    getSessionActionRestriction(session, actor.id) === "stunned"
  ) {
    return {
      state: end(),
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
    const targets = await Promise.all(members.map(async (concentration) => ({
      concentration,
      character: await input.loadTargetCharacter(concentration.targetId),
    })));
    input.beforeRolling?.();
    const results = executePowerAfflictionConcentrationGroup(state, session, targets, roller);
    const resolved = results[results.length - 1]!;
    let nextState = resolved.encounter;
    const maintained = results.flatMap(({ concentration }) => concentration ? [concentration] : []);
    if (maintained.length) {
      nextState = applyEncounterEvent(nextState, {
        type: "enqueue-concentration-afflictions", concentrations: maintained,
      }).state;
    }
    for (const result of results) {
      const entry = result.request;
      if (!result.concentration) {
        nextState = removeConcentration(nextState, getPowerConcentrationAfflictionIdentity(entry));
      }
      if (!result.application?.changed || !result.stage) continue;
      const recovery = createAfflictionRecoverySchedule({
        actorId: entry.actorId,
        targetId: entry.targetId,
        power: entry.power,
        effectId: entry.effectId,
        modifiers: [],
        difficulty: { label: "CD", kind: "cd", value: entry.effectRank + 10 },
      });
      nextState = applyEncounterEvent(
        nextState,
        result.stage.failureDegree < 3
          ? { type: "enqueue-affliction-recovery-schedules", schedules: [recovery] }
          : { type: "remove-affliction-recovery-schedules", scheduleIds: [recovery.id] },
      ).state;
    }
    return { state: nextState, session: resolved.session };
  } catch (cause) {
    throw new ConcentrationAfflictionError(
      409,
      cause instanceof Error ? cause.message : "Concentração inválida.",
    );
  }
}
