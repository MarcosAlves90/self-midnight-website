import { getCharacterSavingThrowAbsentAbilities } from "@/modules/combat-resolution/domain/create-character-saving-throw-modifier";
import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import { createCharacterSavingThrowModifier } from "@/modules/combat-resolution";
import {
  applyEncounterEvent,
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import { isSessionDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { executeConcentrationPowerWeaken } from "@/modules/power-uses/domain/execute-concentration-power-weaken";
import { getWeakenResistance } from "@/modules/power-uses/domain/weaken-resolution";
import {
  getSessionActionRestriction,
  type SessionState,
} from "@/modules/session-state";
import { ConcentrationAfflictionError } from "./manage-affliction-concentration";

export interface ConcentrationWeakenCommand {
  type: "manage-weaken-concentration";
  participantId: string;
  concentrationId: string;
  turnKey: string;
  mode: "maintain" | "end";
}

function remove(state: EncounterState, concentrationId: string) {
  return applyEncounterEvent(state, {
    type: "remove-concentration-weaken",
    concentrationId,
  }).state;
}

export function pruneConcentrationWeaken(
  state: EncounterState,
  previous?: EncounterState,
): EncounterState {
  let next = state;
  for (const token of state.concentrationWeakens ?? []) {
    const { actorId, targetId } = token.request;
    if (
      !Object.hasOwn(state.participants, actorId) ||
      !Object.hasOwn(state.participants, targetId) ||
      state.round > token.nextMaintenanceRound ||
      (previous?.activeParticipantId === actorId &&
        previous.round === token.nextMaintenanceRound)
    )
      next = remove(next, token.id);
  }
  return next;
}

export async function manageWeakenConcentration(input: {
  state: EncounterState;
  session: SessionState;
  event: ConcentrationWeakenCommand;
  userId: string;
  adminId: string;
  isAdministrator: boolean;
  roller: D20Roller;
  loadTargetCharacter: (participantId: string) => Promise<CharacterDocument>;
}) {
  const { state, session, event } = input;
  const actor = Object.hasOwn(state.participants, event.participantId)
    ? state.participants[event.participantId]
    : undefined;
  if (
    !actor ||
    actor.kind === "object" ||
    (getEncounterParticipantUserId(actor) !== input.userId &&
      !(input.isAdministrator && input.adminId === input.userId))
  )
    throw new ConcentrationAfflictionError(
      403,
      "Só o titular ou o mestre pode conduzir a concentração.",
    );
  const token = state.concentrationWeakens?.find(
    (item) => item.id === event.concentrationId,
  );
  if (!token) return { state, session };
  if (token.request.actorId !== actor.id)
    throw new ConcentrationAfflictionError(
      403,
      "A concentração não pertence a este personagem.",
    );
  const turnKey = String(state.round) + ":" + state.activeParticipantId;
  const maintainedKey = String(token.lastMaintainedRound) + ":" + actor.id;
  if (event.mode === "maintain" && event.turnKey === maintainedKey)
    return { state, session };
  if (event.turnKey !== turnKey)
    throw new ConcentrationAfflictionError(409, "O turno informado já mudou.");
  if (event.mode === "end") return { state: remove(state, token.id), session };
  if (
    state.activeParticipantId !== actor.id ||
    token.nextMaintenanceRound !== state.round
  )
    throw new ConcentrationAfflictionError(
      409,
      "A manutenção exige o turno devido do personagem.",
    );
  if (
    getSessionActionRestriction(session, actor.id) === "stunned" ||
    !isSessionDevicePowerAvailable(session, actor.id, token.request.power.id)
  )
    return { state: remove(state, token.id), session };
  try {
    const character = await input.loadTargetCharacter(token.request.targetId);
    const saveRequest = {
      character,
      save: getWeakenResistance(token.request.power, token.request.effectId),
      session,
      participantId: token.request.targetId,
    };
    if (getCharacterSavingThrowAbsentAbilities(saveRequest).length > 0)
      throw new Error(
        "Esta resistência automática exige adjudicação do mestre.",
      );
    const result = executeConcentrationPowerWeaken(
      state,
      session,
      {
        ...token.request,
        resistanceModifiers: [
          createCharacterSavingThrowModifier(saveRequest),
          ...token.request.resistanceModifiers,
        ],
      },
      input.roller,
      character,
    );
    const after = applyEncounterEvent(result.encounter, {
      type: "upsert-concentration-weaken",
      concentration: {
        ...token,
        lastMaintainedRound: state.round,
        nextMaintenanceRound: state.round + 1,
      },
    }).state;
    return { state: after, session: result.session };
  } catch (cause) {
    throw new ConcentrationAfflictionError(
      409,
      cause instanceof Error ? cause.message : "Concentração inválida.",
    );
  }
}
