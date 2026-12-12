import { getConcentrationWeakenCommandId } from "@/modules/power-uses/domain/concentration-weaken-ledger";
import { getCharacterSavingThrowAbsentAbilities } from "@/modules/combat-resolution/domain/create-character-saving-throw-modifier";
import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import { createCharacterSavingThrowModifier } from "@/modules/combat-resolution";
import {
  applyEncounterEvent,
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { executeConcentrationPowerWeakenGroup } from "@/modules/power-uses/domain/execute-concentration-power-weaken";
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
  expectedVersion?: number;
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

export function pruneDeviceWeakenConcentration(state: EncounterState, session: SessionState): EncounterState {
  let next = state;
  for (const token of state.concentrationWeakens ?? []) {
    if (!isEncounterDevicePowerAvailable(state, session, token.request.actorId, token.request.power.id)) {
      next = remove(next, token.id);
    }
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
  scopedParticipantId?: string;
  roller: D20Roller;
  loadTargetCharacter: (participantId: string) => Promise<CharacterDocument>;
  beforeRolling?: () => void;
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
      "Só o titular ou o mestre pode conduzir a concentração.",
    );
  const members = (state.concentrationWeakens ?? []).filter(
    (item) => getConcentrationWeakenCommandId(item) === event.concentrationId,
  );
  const token = members[0];
  if (!token) return { state, session };
  const end = () => members.reduce((current, member) => remove(current, member.id), state);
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
  if (event.mode === "end") return { state: end(), session };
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
    !isEncounterDevicePowerAvailable(state, session, actor.id, token.request.power.id)
  )
    return { state: end(), session };
  try {
    if (members.some((member) => member.nextMaintenanceRound !== token.nextMaintenanceRound ||
      member.lastMaintainedRound !== token.lastMaintainedRound))
      throw new Error("Os alvos desta concentração estão em turnos diferentes.");
    const targets = await Promise.all(members.map(async (member) => {
      const character = await input.loadTargetCharacter(member.request.targetId);
      const saveRequest = {
        character,
        save: getWeakenResistance(member.request.power, member.request.effectId),
        session,
        participantId: member.request.targetId,
      };
      if (getCharacterSavingThrowAbsentAbilities(saveRequest).length > 0)
        throw new Error("Esta resistência automática exige adjudicação do mestre.");
      return { character, request: {
        ...member.request,
        resistanceModifiers: [createCharacterSavingThrowModifier(saveRequest),
          ...member.request.resistanceModifiers],
      } };
    }));
    input.beforeRolling?.();
    const results = executeConcentrationPowerWeakenGroup(state, session, targets, input.roller);
    const last = results[results.length - 1]!;
    const after = members.reduce((encounter, member) => applyEncounterEvent(encounter, {
      type: "upsert-concentration-weaken",
      concentration: { ...member, lastMaintainedRound: state.round, nextMaintenanceRound: state.round + 1 },
    }).state, last.encounter);
    return { state: after, session: last.session };
  } catch (cause) {
    throw new ConcentrationAfflictionError(
      409,
      cause instanceof Error ? cause.message : "Concentração inválida.",
    );
  }
}
