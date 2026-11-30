import { applyEncounterEvent, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { getAgencyConditionKind, getImposedActionConditions, getTransformationConditions, withoutAgencyActionGate } from "@/modules/session-state/domain/session-agency";
import { getSessionActionRestriction, getSessionMovementRestriction, type SessionState } from "@/modules/session-state";

type Identity = { participantId: string; conditionInstanceId: string; expectedVersion: number };
export const sceneImposedActions = ["defend", "standard", "move", "free"] as const;
export type SceneImposedAction = (typeof sceneImposedActions)[number];
export type SceneAgencyCommand = Identity & (
  | { type: "confirm-imposed-scene-action"; controllerId: string; action: SceneImposedAction }
  | { type: "manage-scene-transformation"; operation: "show"; appearance: string }
  | { type: "manage-scene-transformation"; operation: "end" }
);
export interface SceneImposedReceipt {
  participantId: string;
  controllerId: string;
  conditionInstanceId: string;
  refereeId: string;
  origin: string;
  round: number;
  kind: "compelled" | "controlled";
  action: SceneImposedAction;
}
export interface SceneTransformation {
  conditionInstanceId: string;
  refereeId: string;
  origin: string;
  appearance: string;
}

function getOrigin(condition: { source?: string }): string {
  return condition.source ?? "manual-condition";
}

export function getActiveSceneTransformation(
  state: EncounterState, session: SessionState, participantId: string,
): SceneTransformation | undefined {
  if (!state.started || !Object.hasOwn(state.participants, participantId) ||
      !Object.hasOwn(state.sceneTransformations ?? {}, participantId)) return undefined;
  const stored = state.sceneTransformations?.[participantId];
  return stored && getTransformationConditions(session, participantId).some(
    (condition) => condition.id === stored.conditionInstanceId && getOrigin(condition) === stored.origin,
  ) ? stored : undefined;
}

export function reconcileSceneTransformations(state: EncounterState, session: SessionState): EncounterState {
  if (!state.sceneTransformations) return state;
  const entries = Object.entries(state.sceneTransformations);
  const active = entries.filter(([participantId]) => getActiveSceneTransformation(state, session, participantId));
  if (active.length === entries.length) return state;
  const next = { ...state };
  if (active.length) next.sceneTransformations = Object.fromEntries(active);
  else delete next.sceneTransformations;
  return next;
}

/**
 * Supported RAW subset, Deluxe pp. 17–18. Confirmation does not grant access
 * to another character, and a generic spend only records the referee's
 * already-adjudicated outcome. Defend uses the native maneuver.
 */
export function executeSceneAgency(
  state: EncounterState, session: SessionState, version: number, event: SceneAgencyCommand, refereeId: string,
): EncounterState {
  assertEncounterMutationAllowed(state);
  const { participantId, conditionInstanceId } = event;
  const participant = Object.hasOwn(state.participants, participantId) ? state.participants[participantId] : undefined;
  const actor = Object.hasOwn(session.participants, participantId) ? session.participants[participantId] : undefined;
  if (!refereeId || !Number.isSafeInteger(version) || version < 1 || version !== event.expectedVersion ||
      !state.started || !participant?.characterId || participant.kind === "object" || actor?.kind !== "character")
    throw new Error("A condição ou a versão do encontro mudou.");

  if (event.type === "manage-scene-transformation") {
    const condition = getTransformationConditions(session, participantId).find(({ id }) => id === conditionInstanceId);
    if (!condition) throw new Error("A origem Transformado não está mais ativa.");
    const active = getActiveSceneTransformation(state, session, participantId);
    if (active && active.conditionInstanceId !== conditionInstanceId)
      throw new Error("Finalize a aparência da origem atual antes de registrar outra.");
    if (event.operation === "end") {
      if (!active) throw new Error("Não há aparência temporária desta origem para encerrar.");
      const updated = { ...state.sceneTransformations };
      delete updated[participantId];
      return { ...state, sceneTransformations: updated };
    }
    const appearance = event.appearance.trim();
    if (!appearance || appearance.length > 80 || /\p{C}/u.test(appearance))
      throw new Error("Informe uma aparência temporária com até 80 caracteres.");
    const entry = { conditionInstanceId, origin: getOrigin(condition), appearance, refereeId };
    return { ...state, sceneTransformations: { ...state.sceneTransformations, [participantId]: entry } };
  }

  if (state.activeParticipantId !== participantId)
    throw new Error("Confirme a ação imposta apenas no turno do personagem afetado.");
  const controller = Object.hasOwn(state.participants, event.controllerId) ? state.participants[event.controllerId] : undefined;
  if (!controller || controller.id === participantId || !controller.characterId || controller.kind === "object" ||
      session.participants[controller.id]?.kind !== "character")
    throw new Error("Confirme quem está impondo a ação neste encontro.");
  const controlling = getImposedActionConditions(session, participantId);
  const condition = controlling.find(({ id }) => id === conditionInstanceId);
  if (!condition) throw new Error("Use uma origem de controle ativa e prevalente.");
  const recordedController = condition.controlAfflictionResistance?.actorId;
  if (recordedController && recordedController !== controller.id)
    throw new Error("O controlador não corresponde à origem registrada.");
  const kind = getAgencyConditionKind(condition.conditionId);
  if (kind !== "compelled" && kind !== "controlled" || !sceneImposedActions.includes(event.action))
    throw new Error("A ação imposta não é suportada.");

  // Only this verified command can bypass the voluntary-action gate.
  // All other conditions (Dazed, Stunned, Paralysis, movement, etc.) remain.
  const permission = withoutAgencyActionGate(session, participantId);
  const prior = state.actionsByParticipant[participantId];
  if (kind === "compelled" && event.action !== "free" && !prior?.standard)
    throw new Error("Compulsão permite uma única ação padrão ou de movimento.");
  if (event.action === "move" && getSessionMovementRestriction(permission, participantId) === "immobile")
    throw new Error("O personagem imóvel não pode executar movimento.");
  // The move choice of a Compelled combatant spends the one standard action.
  // It is a receipt, not an unchecked teleport or a free map edit.
  const oneAction = kind === "compelled" || getSessionActionRestriction(permission, participantId) === "dazed";
  const effective = event.action === "move" && oneAction ? "standard" : event.action;
  const next = applyEncounterEvent(state, effective === "defend"
    ? { type: "begin-defend", participantId }
    : { type: "spend-action", participantId, actionType: effective, actionNature: "physical" },
  permission).state;
  const budget = next.actionsByParticipant[participantId];
  const closeCompelledMove = kind === "compelled" && event.action !== "free" && budget.move !== 0;
  return { ...next,
    ...(closeCompelledMove ? { actionsByParticipant: { ...next.actionsByParticipant, [participantId]: { ...budget, move: 0 } } } : {}),
    lastImposedAction: { participantId, controllerId: controller.id, conditionInstanceId, refereeId,
      origin: getOrigin(condition), round: state.round, kind, action: event.action },
  };
}
