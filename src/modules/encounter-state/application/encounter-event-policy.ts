import type { SceneSummonCommand } from "@/modules/encounter-session-state/application/execute-scene-summon";
import type { SceneVariableCommand } from "@/modules/encounter-session-state/application/execute-scene-variable";
import type { SceneEnvironmentCommand } from "@/modules/encounter-session-state/application/execute-scene-environment";
import type { LuckBestowCommand } from "@/modules/encounter-session-state/application/execute-luck-bestow";
import type { DeflectCommand } from "@/modules/encounter-session-state/application/execute-deflect";
import type { PersonalFormCommand } from "@/modules/encounter-session-state/application/execute-personal-form";
import type { EnhancedTraitCommand } from "@/modules/encounter-session-state/application/execute-enhanced-trait";
import type { PersonalSizeCommand } from "@/modules/encounter-session-state/application/execute-personal-size";
import type { ConnectedFavorCommand } from "@/modules/encounter-session-state/application/execute-connected-favor";
import type { FascinateCommand } from "@/modules/encounter-session-state/application/execute-fascinate";
import type { HideInPlainSightCommand } from "@/modules/encounter-session-state/application/execute-hide-in-plain-sight";
import type { FavoredEnvironmentCommand } from "@/modules/encounter-session-state/application/execute-favored-environment";
import type { SocialInteractionCommand } from "@/modules/encounter-session-state/application/resolve-social-interaction";
import type { AdjudicateBenefitCommand } from "@/modules/encounter-session-state/application/adjudicate-benefit";
import type { MeditativeTranceCommand } from "@/modules/encounter-session-state/application/execute-meditative-trance";
import type { DazeCommand } from "@/modules/encounter-session-state/application/execute-daze";
import type { ManageMovementEffectCommand } from "@/modules/encounter-session-state/application/manage-movement-effect";
import type { RollWakeHearingCommand, WakeSleeperCommand } from "../../encounter-session-state/application/execute-wake-sleeper";
import type { ConcentrationNullifyCommand } from "@/modules/encounter-session-state/application/manage-nullify-concentration";
import type { ConcentrationWeakenCommand } from "@/modules/encounter-session-state/application/manage-weaken-concentration";
import type { TreatmentReviveCommand } from "@/modules/encounter-session-state/application/execute-treatment-revive";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import type { ReadyInput } from "@/modules/encounter-session-state/application/execute-ready-command";
import type { GrabInput } from "@/modules/encounter-session-state/application/parse-grab-input";
import type { ConcentrationAfflictionCommand } from "@/modules/encounter-session-state/application/manage-affliction-concentration";
import type { ManageProtectionCommand } from "@/modules/power-uses/domain/maintained-protection";
import type { EncounterVehicleCollisionCommand } from "../domain/vehicle-collision-types";
import type { EncounterEvent, EncounterState } from "../domain/types";
import type { SessionEvent } from "@/modules/session-state";
import type { DemoralizeInput } from "@/modules/session-state/domain/demoralize";
import type { EquipmentLifecycleEvent } from "@/modules/equipment-lifecycle";
import {
  getActiveEncounterParticipantIdForUser,
  getEncounterParticipantUserId,
} from "../domain/participant-identity";

export type EncounterSessionEvent =
  | Extract<SessionEvent, { type: "set-regeneration-source" }>
  | Extract<SessionEvent, { type: "repair-construct" }>
  | Extract<SessionEvent, { type: "adjudicate-object-damage" }>
  | Extract<SessionEvent, { type: "repair-object" }>
  | Extract<SessionEvent, { type: "break-entrancement-threat" }>
  | Extract<SessionEvent, { type: "gm-adjudicate-skill-check" }>
  | Extract<SessionEvent, { type: "adjudicate-session-equipment" | "adjudicate-equipment-on-hand" | "expire-scene-equipment" }>
  | EquipmentLifecycleEvent;
export interface DeployAlternateVehicleCommand {
  type: "deploy-alternate-vehicle";
  participantId: string;
  assetId: string;
  expectedVersion?: number;
}
export interface RecoverHeroPointCommand {
  type: "recover-hero-point";
  participantId: string;
  conditionInstanceId: string;
  expectedVersion?: number;
}
export interface SeizeInitiativeCommand {
  type: "seize-initiative";
  participantId: string;
}
export type EncounterStandUpMethod = "move" | "acrobatics" | "instant-up";
export interface EncounterStandUpCommand {
  type: "stand-up";
  participantId: string;
  method: EncounterStandUpMethod;
  expectedVersion?: number;
}
export interface ExtraEffortActionCommand {
  type: "use-extra-effort-action";
  participantId: string;
  round: number;
  expectedVersion?: number;
}
export type EncounterConstructCommand =
  | {
      type: "set-construct-authority";
      participantId: string;
      ownerParticipantId: string | null;
      expectedVersion?: number;
    }
  | { type: "issue-construct-order"; participantId: string; text: string; expectedVersion?: number };

export function isEncounterConstructCommand(
  event: EncounterEventCommand,
): event is EncounterConstructCommand {
  return (
    event.type === "set-construct-authority" ||
    event.type === "issue-construct-order"
  );
}

export type ContextualAdvantageCommand =
  | DazeCommand
  | MeditativeTranceCommand
  | AdjudicateBenefitCommand
  | SocialInteractionCommand
  | FavoredEnvironmentCommand
  | HideInPlainSightCommand
  | FascinateCommand
  | ConnectedFavorCommand;

const contextualAdvantageTypes = new Set<ContextualAdvantageCommand["type"]>([
  "daze", "meditative-trance", "adjudicate-benefit", "social-interaction", "favored-environment", "hide-in-plain-sight", "fascinate", "connected-favor",
]);

export function isContextualAdvantageCommand(event: EncounterEventCommand): event is ContextualAdvantageCommand {
  return contextualAdvantageTypes.has(event.type as ContextualAdvantageCommand["type"]);
}

export type EncounterEventCommand =
  | import("@/modules/asset-uses/domain/device-protection-loan").DeviceProtectionLoanCommand
  | import("@/modules/equipment-repair/application/attempt-equipment-repair").AttemptEquipmentRepairCommand
  | { type: "approve-second-chance-focus"; participantId: string; expectedVersion: number;
      focus: import("@/modules/advantages/domain/second-chance").SecondChanceCombatFocus; approved: boolean }
  | import("../../encounter-session-state/application/settle-encounter-immortality").ImmortalityTimelineCommand
  | import("../../encounter-session-state/application/execute-scene-agency").SceneAgencyCommand
  | import("../../encounter-session-state/application/execute-finishing-attack").FinishingAttackCommand
  | import("../../encounter-session-state/application/execute-slam-attack").SlamAttackCommand
  | import("../../encounter-session-state/application/execute-encounter-recover").RecoverEncounterCommand
  | WakeSleeperCommand
  | RollWakeHearingCommand
  | EncounterVehicleCollisionCommand
  | ExtraEffortActionCommand
  | TreatmentReviveCommand
  | ContextualAdvantageCommand
  | EncounterConstructCommand
  | EncounterEvent
  | EncounterSessionEvent
  | DeployAlternateVehicleCommand
  | RecoverHeroPointCommand
  | SeizeInitiativeCommand
  | EncounterStandUpCommand
  | ({ type: "takedown-attack" } & import("../../encounter-session-state/application/execute-takedown").TakedownRequest)
  | ({ type: "redirect-attack" } & import("../../encounter-session-state/application/execute-redirect-attack").RedirectAttackRequest)
  | ({
      type: "weapon-defense-reaction";
    } & import("../../encounter-session-state/application/execute-defense-weapon-reaction").DefenseWeaponReactionRequest)
  | ({
      type: "scene-object-attack";
      expectedVersion: number;
    } & import("../../encounter-session-state/application/execute-scene-object-attack").SceneObjectAttackRequest)
  | ({
      type: "aid-maneuver";
      expectedVersion: number;
    } & import("../../encounter-session-state/application/execute-encounter-aid").EncounterAidRequest)
  | ({
      type: "trip-maneuver";
      expectedVersion: number;
    } & import("../../encounter-session-state/application/execute-trip-maneuver").TripManeuverRequest)
  | ({
      type: "move-by-action";
      expectedVersion: number;
    } & import("../../encounter-session-state/application/execute-move-by-action").MoveByActionRequest)
  | import("../../encounter-session-state/application/execute-basic-move-object").BasicMoveObjectCommand
  | import("../../encounter-session-state/application/execute-sustained-object-action").SustainedObjectActionCommand
  | import("../../encounter-session-state/application/execute-terrain-movement").TerrainMovementCommand
  | { type: "draw-session-weapon"; participantId: string; assetId: string; expectedVersion: number }
  | { type: "switch-alternate-equipment"; participantId: string; assetId: string; expectedVersion: number }
  | ConcentrationAfflictionCommand
  | ConcentrationWeakenCommand
  | ConcentrationNullifyCommand
  | ManageProtectionCommand
  | ManageMovementEffectCommand
  | SceneEnvironmentCommand
  | SceneVariableCommand
  | SceneSummonCommand
  | PersonalSizeCommand
  | EnhancedTraitCommand
  | PersonalFormCommand
  | DeflectCommand
  | LuckBestowCommand
  | { type: "drop-prone"; participantId: string; expectedVersion?: number }
  | ({ type: "grab-maneuver" } & GrabInput)
  | ({ type: "ready-maneuver" } & ReadyInput)
  | ({ type: "feint" } & import("../../encounter-session-state/application/execute-feint").FeintInput)
  | {
      type: "set-extra-effort-fatigue-recovery";
      participantId: string;
      enabled: boolean;
      expectedVersion: number;
    }
  | {
      type: "extra-effort-affliction-resistance";
      participantId: string;
      scheduleId: string;
      expectedVersion: number;
    }
  | {
      type: "disarm-unarmed";
      participantId: string;
      objectId: string;
      expectedVersion: number;
      heldConfirmed: true;
      catchOnSuccess: boolean;
    }
  | {
      type: "disarm-weapon";
      participantId: string;
      objectId: string;
      weaponAssetId: string;
      weaponObjectId?: string;
      expectedVersion: number;
      heldConfirmed: true;
    }
  | {
      type: "counter-disarm";
      participantId: string;
      objectId: string;
      expectedVersion: number;
      heldConfirmed: true;
    }
  | {
      type: "teleport";
      participantId: string;
      position: { x: number; y: number };
      expectedVersion: number;
      gmConfirmedTeleportDestination: true;
      mode?: "extended";
    }
  | {
      type: "leap";
      participantId: string;
      position: { x: number; y: number };
      expectedVersion: number;
      gmConfirmedGroundedPath: true;
    };

export function isEncounterSessionEvent(
  event: EncounterEventCommand,
): event is EncounterSessionEvent {
  return (
    event.type === "set-regeneration-source" ||
    event.type === "repair-construct" ||
    event.type === "adjudicate-object-damage" ||
    event.type === "repair-object" ||
    event.type === "break-entrancement-threat" ||
    event.type === "gm-adjudicate-skill-check" ||
    event.type === "adjudicate-session-equipment" ||
    event.type === "adjudicate-equipment-on-hand" ||
    event.type === "expire-scene-equipment" ||
    event.type === "damage-equipment" ||
    event.type === "repair-equipment" ||
    event.type === "jury-rig-equipment" ||
    event.type === "expire-jury-rigged-equipment" ||
    event.type === "set-equipment-condition" ||
    event.type === "restore-equipment"
  );
}

const ADMIN_EVENT_TYPES: readonly EncounterEvent["type"][] = [
  "add-participant",
  "remove-participant",
  "set-initiative",
  "set-minion-category",
  "set-position",
  "set-vehicle-position",
  "move-vehicle",
  "vehicle-maneuver",
  "resolve-vehicle-pursuit",
  "board-vehicle",
  "leave-vehicle",
  "set-size-rank",
  "start-encounter",
  "spend-action",
  "delay-turn",
  "spend-team-attack",
  "confirm-inanimate-object-mass",
  "add-confirmed-movement-zone",
  "remove-confirmed-movement-zone",
  "add-line-of-effect-blocker",
  "remove-line-of-effect-blocker",
  "add-perception-blocker",
  "remove-perception-blocker",
  "advance-turn",
];

const PARTICIPANT_EVENT_TYPES: readonly EncounterEvent["type"][] = [
  "spend-action",
  "move-vehicle",
  "vehicle-maneuver",
  "resolve-vehicle-pursuit",
  "board-vehicle",
  "leave-vehicle",
  "delay-turn",
  "advance-turn",
];

export interface EncounterEventAuthorizationInput {
  tabletop?: boolean;
  actorId: string;
  isAdministrator: boolean;
  adminId: string;
  participantUserIds: readonly string[];
  state: EncounterState;
  event: EncounterEventCommand;
  /** Server-resolved proof limited to allowlisted, versioned active-sheet actions. */
  gmActiveSheetParticipantId?: string;
  gmReactionSheetParticipantId?: string;
}


export function isGmActiveSheetAction(
  event: EncounterEventCommand,
): event is Extract<EncounterEventCommand, { type: "begin-defend" | "begin-aim" | "maintain-aim" |
  "manage-personal-size" | "manage-enhanced-trait" | "manage-personal-form" | "prepare-deflect" | "manage-scene-environment" |
  "delay-turn" | "convert-action" | "manage-affliction-concentration" | "manage-weaken-concentration" | "manage-nullify-concentration" |
  "manage-protection" | "manage-movement-effect" | "terrain-movement" | "move-by-action" | "draw-session-weapon" | "switch-alternate-equipment" |
  "recover-in-conflict" | "slam-attack" | "finishing-attack" }> {
  return event.type === "begin-defend" || event.type === "begin-aim" || event.type === "maintain-aim" ||
    event.type === "manage-personal-size" || event.type === "manage-enhanced-trait" ||
    event.type === "manage-personal-form" || event.type === "prepare-deflect" || event.type === "manage-scene-environment" ||
    event.type === "delay-turn" || event.type === "convert-action" || event.type === "manage-affliction-concentration" ||
    event.type === "manage-weaken-concentration" || event.type === "manage-nullify-concentration" ||
    event.type === "manage-protection" || event.type === "manage-movement-effect" || event.type === "terrain-movement" ||
    event.type === "move-by-action" || event.type === "draw-session-weapon" || event.type === "switch-alternate-equipment" || event.type === "recover-in-conflict" ||
    event.type === "slam-attack" || event.type === "finishing-attack";
}

export function getGmActiveSheetActorId(event: EncounterEventCommand): string | undefined {
  if (isGmActiveSheetAction(event)) return event.participantId;
  if (event.type === "move-vehicle" || event.type === "vehicle-maneuver") return event.participantId;
  if (event.type === "resolve-vehicle-pursuit") return event.pursuerParticipantId;
  if (event.type === "board-vehicle" || event.type === "leave-vehicle") return event.passengerId;
  if (event.type === "feint" || event.type === "grab-maneuver" ||
      (event.type === "ready-maneuver" && event.operation === "declare")) return event.actorId;
  if (event.type === "stand-up" || event.type === "drop-prone" || event.type === "spend-action" ||
      event.type === "use-extra-effort-action" || event.type === "maintain-object-effect" ||
      event.type === "recreate-object") return event.participantId;
  if (event.type === "disarm-unarmed" || event.type === "disarm-weapon") return event.participantId;
  if (event.type === "aid-maneuver" || event.type === "trip-maneuver" || event.type === "scene-object-attack")
    return event.participantId;
  return undefined;
}

type TabletopActorContext = Omit<EncounterEventAuthorizationInput, "event">;

/**
 * Table ownership and character ownership are independent. Commands expressing
 * a character's ordinary decisions use the recorded participant as their actor,
 * never a target, the table owner, or a claimed owner from the request.
 *
 * This runs before dispatch, including commands with specialized validators.
 * The existing command policy still decides turn timing and referee approval.
 */
export function assertTabletopEncounterActorAuthorized({
  event,
  ...context
}: TabletopActorContext & Pick<EncounterEventAuthorizationInput, "event">): void {
  if (!context.tabletop) return;

  const gmSheetActor = getGmActiveSheetActorId(event);
  if (gmSheetActor && context.isAdministrator && context.actorId &&
      context.gmActiveSheetParticipantId === gmSheetActor &&
      context.state.activeParticipantId === gmSheetActor &&
      Object.hasOwn(context.state.participants, gmSheetActor) &&
      context.state.participants[gmSheetActor].kind !== "object") return;

  if (event.type === "spend-team-attack") {
    for (const id of event.participantIds) {
      assertTabletopParticipantControl({ ...context, participantId: id });
    }
    return;
  }

  const reactionActorId = event.type === "takedown-attack" ? event.actorId
    : event.type === "redirect-attack" ? event.tricksterId
    : event.type === "weapon-defense-reaction" ? event.defenderId
    : event.type === "counter-disarm" || event.type === "set-extra-effort-fatigue-recovery" ||
      event.type === "deploy-alternate-vehicle" || event.type === "recover-hero-point" ? event.participantId : undefined;
  if (reactionActorId && context.isAdministrator && context.gmReactionSheetParticipantId === reactionActorId) return;

  let participantId: string;
  switch (event.type) {
    case "ready-maneuver":
      // The referee may record a separately adjudicated prepared action.
      if (event.operation === "confirm-adjudicated") return;
      participantId = event.actorId;
      break;
    case "feint":
    case "grab-maneuver":
    case "takedown-attack":
      participantId = event.actorId;
      break;
    case "redirect-attack":
      participantId = event.tricksterId;
      break;
    case "weapon-defense-reaction":
      participantId = event.defenderId;
      break;
    case "resolve-vehicle-pursuit":
      participantId = event.pursuerParticipantId;
      break;
    case "board-vehicle":
    case "leave-vehicle":
      participantId = event.passengerId;
      break;
    case "begin-defend":
    case "begin-aim":
    case "maintain-aim":
    case "spend-action":
    case "delay-turn":
    case "convert-action":
    case "stand-up":
    case "drop-prone":
    case "recover-in-conflict":
    case "slam-attack":
    case "finishing-attack":
    case "aid-maneuver":
    case "daze":
    case "fascinate":
    case "trip-maneuver":
    case "scene-object-attack":
    case "basic-create-object":
    case "basic-transform-object":
    case "basic-move-object":
    case "maintain-object-effect":
    case "recreate-object":
    case "draw-session-weapon":
    case "switch-alternate-equipment":
    case "move-by-action":
    case "terrain-movement":
    case "move-vehicle":
    case "vehicle-maneuver":
    case "deploy-alternate-vehicle":
    case "manage-protection":
    case "manage-movement-effect":
    case "manage-scene-environment":
    case "manage-scene-variable":
    case "manage-personal-size":
    case "manage-enhanced-trait":
    case "manage-personal-form":
    case "prepare-deflect":
    case "manage-affliction-concentration":
    case "manage-weaken-concentration":
    case "manage-nullify-concentration":
    case "disarm-unarmed":
    case "disarm-weapon":
    case "counter-disarm":
      participantId = event.participantId;
      break;
    case "manage-scene-summon":
      if (event.operation === "confirm-recovery") return;
      participantId = event.participantId;
      break;
    default:
      // Map management, turn navigation and explicit referee adjudication
      // continue through their existing authorization rules.
      return;
  }

  assertTabletopParticipantControl({ ...context, participantId });
}

export function assertTabletopParticipantControl({
  tabletop,
  actorId,
  isAdministrator,
  participantUserIds,
  state,
  participantId,
}: TabletopActorContext & { participantId: string }): void {
  if (!tabletop) return;
  const participant = Object.hasOwn(state.participants, participantId)
    ? state.participants[participantId]
    : undefined;
  const isReferee = actorId !== "" && isAdministrator;
  const ownsCharacter = actorId !== "" && participant && !participant.npcCampaignId &&
    (isReferee || participantUserIds.includes(actorId)) &&
    getEncounterParticipantUserId(participant) === actorId;
  const playsScenePiece = isReferee && participant &&
    (participant.npcCampaignId || !participant.characterId);
  if (!participant || participant.kind === "object" || !(ownsCharacter || playsScenePiece)) {
    throw new Error("Ações da ficha são reservadas ao titular; o mestre controla apenas seus personagens e peças de cena.");
  }
}

export function assertTabletopDemoralizeAuthorized(
  context: TabletopActorContext,
  input: DemoralizeInput,
): void {
  if (!context.tabletop) return;
  assertTabletopParticipantControl({ ...context, participantId: input.actorId });
  const isReferee = context.isAdministrator;
  if (!isReferee && (input.interaction !== "understands" || input.leverage !== 0)) {
    throw new Error("Somente o mestre pode definir a interação e os ajustes de circunstância.");
  }
}

export function assertEncounterCreationAuthorized(
  isAdministrator: boolean,
): void {
  if (!isAdministrator) {
    throw new Error("somente um administrador pode criar um encontro");
  }
}

export function assertEncounterEventAuthorized({
  tabletop,
  actorId,
  isAdministrator,
  adminId,
  participantUserIds,
  state,
  event,
  gmActiveSheetParticipantId,
  gmReactionSheetParticipantId,
}: EncounterEventAuthorizationInput): void {
  assertEncounterMutationAllowed(state);
  const isReferee = isAdministrator && (tabletop === true || actorId === adminId);
  if (tabletop) {
    assertTabletopEncounterActorAuthorized({ tabletop, actorId, isAdministrator, adminId, participantUserIds, state, event, gmActiveSheetParticipantId, gmReactionSheetParticipantId });
  }
  if (event.type === "set-position-lock") {
    if (!tabletop || !isAdministrator) throw new Error("Só o mestre pode travar posições na mesa.");
    return;
  }
  if (event.type === "approve-second-chance-focus") {
    if (!isReferee) throw new Error("Somente o mestre pode aprovar Segunda Chance.");
    return;
  }

  if (event.type === "basic-create-object" || event.type === "basic-transform-object") {
    if (!isReferee)
      throw new Error("Só o mestre pode confirmar forma, material ou par de Transformação.");
    return;
  }
  if (event.type === "maintain-object-effect" || event.type === "recreate-object") {
    if (actorId && isReferee) return;
    const actor = Object.hasOwn(state.participants, event.participantId) ? state.participants[event.participantId] : undefined;
    if (!actorId || !participantUserIds.includes(actorId) || !actor || actor.kind === "object" ||
        getEncounterParticipantUserId(actor) !== actorId)
      throw new Error("Só o mestre ou o autor do efeito pode manter ou recriar este objeto.");
    return;
  }

  if (event.type === "basic-move-object") {
    if (!isReferee)
      throw new Error("Só o mestre pode adjudicar o destino de Mover Objeto.");
    return;
  }

  if (event.type === "confirm-inanimate-object-mass") {
    if (!isReferee)
      throw new Error("Só o mestre deste encontro pode confirmar a massa de um objeto.");
    return;
  }

  if (event.type === "add-confirmed-movement-zone" || event.type === "remove-confirmed-movement-zone") {
    if (!isReferee)
      throw new Error("Só o mestre do encontro pode confirmar ou remover terreno.");
    return;
  }

  if (event.type === "advance-immortality-scene-clock" || event.type === "clear-immortality-limitation") {
    if (!isReferee)
      throw new Error("Somente o mestre deste encontro pode adjudicar a Imortalidade.");
    return;
  }

  if (event.type === "confirm-imposed-scene-action" || event.type === "manage-scene-transformation") {
    if (!isReferee)
      throw new Error("Somente o mestre deste encontro pode adjudicar a condição.");
    return;
  }

  if (event.type === "recover-in-conflict" || event.type === "slam-attack" || event.type === "finishing-attack") {
    const actor = Object.hasOwn(state.participants, event.participantId) ? state.participants[event.participantId] : undefined;
    if (!state.started || state.activeParticipantId !== event.participantId || !actor?.characterId ||
        actor.kind === "object" || (!(isReferee) &&
          (!participantUserIds.includes(actorId) || getEncounterParticipantUserId(actor) !== actorId)))
      throw new Error("Só o titular ativo ou o mestre deste encontro pode executar esta manobra.");
    if (event.type === "slam-attack" && event.seriesCap !== undefined && !(isReferee))
      throw new Error("Só o mestre do encontro pode confirmar o limite de Dano da série.");
    if (event.type === "finishing-attack" && event.resolution === "lethal" && !(isReferee))
      throw new Error("Só o mestre do encontro pode confirmar o desfecho letal.");
    return;
  }

  if (event.type === "wake-sleeper" || event.type === "roll-wake-hearing") {
    if (!isReferee)
      throw new Error("Só o mestre deste encontro pode confirmar o despertar.");
    return;
  }

  if (event.type === "manage-affliction-concentration" || event.type === "manage-weaken-concentration" || event.type === "manage-nullify-concentration") {
    throw new Error("Concentração de Aflição exige validação da sessão.");
  }
  if (event.type === "resolve-vehicle-collision") {
    if (!isReferee) {
      throw new Error(
        "Somente o mestre deste encontro pode registrar a colisão.",
      );
    }
    return;
  }
  if (isEncounterConstructCommand(event)) {
    throw new Error("comando de Construct exige validação da sessão");
  }
  if (!actorId || !adminId) {
    throw new Error("o encontro exige um usuário autenticado");
  }

  if (isContextualAdvantageCommand(event)) {
    if (tabletop ? !isReferee : actorId !== adminId)
      throw new Error("Somente o mestre do encontro pode adjudicar esta vantagem.");
    return;
  }

  if (event.type === "treatment-revive") {
    if (tabletop ? !isReferee : actorId !== adminId)
      throw new Error("Somente o mestre do encontro pode adjudicar Reviver.");
    return;
  }

  if (event.type === "ready-maneuver" && event.operation === "confirm-adjudicated") {
    if (!isReferee)
      throw new Error("Só o mestre do encontro pode registrar uma ação preparada resolvida.");
    return;
  }

  if (event.type === "feint" && event.setUpAllyIds !== undefined &&
    (!isReferee))
    throw new Error("O mestre precisa confirmar quais aliados percebem Preparar Aliado.");

  if (event.type === "feint" || event.type === "grab-maneuver" || event.type === "ready-maneuver") {
    const participant = state.participants[event.actorId];
    if (
      !state.started ||
      state.activeParticipantId !== event.actorId ||
      !participant ||
      participant.kind === "object" ||
      (!(isReferee) &&
        (!participantUserIds.includes(actorId) ||
          getEncounterParticipantUserId(participant) !== actorId))
    )
      throw new Error(
        event.type === "feint"
          ? "Só o titular ativo ou o mestre do encontro pode fintar."
          : "Só o titular ativo ou o mestre do encontro pode executar esta manobra.",
      );
    return;
  }

  if (event.type === "set-minion-category") {
    if (!isReferee)
      throw new Error("Somente o mestre deste encontro pode classificar capangas.");
    return;
  }

  if (event.type === "takedown-attack") {
    const active = Object.hasOwn(state.participants, event.actorId) ? state.participants[event.actorId] : undefined;
    if (!active || active.kind === "object" || state.activeParticipantId !== event.actorId ||
      (!(isReferee) &&
        (!participantUserIds.includes(actorId) || getEncounterParticipantUserId(active) !== actorId)))
      throw new Error("Só o titular ativo ou o mestre pode continuar Derrubada.");
    return;
  }

  if (event.type === "redirect-attack") {
    const reacting = Object.hasOwn(state.participants, event.tricksterId)
      ? state.participants[event.tricksterId] : undefined;
    if (!reacting || reacting.kind === "object" ||
      (!(isReferee) &&
        (!participantUserIds.includes(actorId) || getEncounterParticipantUserId(reacting) !== actorId)))
      throw new Error("Só o titular da reação ou o mestre pode Redirecionar.");
    return;
  }

  if (event.type === "weapon-defense-reaction") {
    if (!tabletop && !isReferee)
      throw new Error("Somente o mestre deste encontro pode registrar a reação contra a arma.");
    return;
  }

  if (event.type === "aid-maneuver" || event.type === "trip-maneuver" || event.type === "scene-object-attack") {
    if (tabletop) {
      if (!state.started || state.activeParticipantId !== event.participantId) {
        throw new Error("A manobra só pode ser executada no próprio turno.");
      }
      const usesOwnerOptions = !isReferee || gmActiveSheetParticipantId === event.participantId;
      if (usesOwnerOptions && event.type === "trip-maneuver" &&
          (event.defenderSkill !== undefined || event.counterLanding !== undefined)) {
        throw new Error("Somente o mestre pode registrar a defesa ou a reação escolhida em Derrubar.");
      }
      if (usesOwnerOptions && event.type === "scene-object-attack" &&
          !(event.mode === "harmless-thrown" ||
            (event.mode === "improvised-close" && event.baseDamageRank === 0 && event.strengthBased === true))) {
        throw new Error("Somente o mestre pode definir o Dano e o alcance do objeto.");
      }
      return;
    }
    if (!isReferee) {
      throw new Error(event.type === "aid-maneuver"
        ? "Somente o mestre deste encontro pode adjudicar Auxílio."
        : event.type === "trip-maneuver"
          ? "Somente o mestre deste encontro pode resolver Derrubar."
          : "Somente o mestre deste encontro pode adjudicar o uso de um objeto de cena.");
    }
    return;
  }

  if (event.type === "draw-session-weapon" || event.type === "switch-alternate-equipment" || event.type === "move-by-action" || event.type === "terrain-movement") {
    const participant = state.participants[event.participantId];
    if (
      !state.started ||
      state.activeParticipantId !== event.participantId ||
      !participant?.characterId ||
      participant.kind === "object" ||
      (!(isReferee) &&
        (!participantUserIds.includes(actorId) ||
          getEncounterParticipantUserId(participant) !== actorId))
    )
      throw new Error(event.type === "draw-session-weapon"
        ? "Só o titular ativo ou o mestre pode sacar a arma."
        : event.type === "switch-alternate-equipment"
          ? "Só o titular ativo ou o mestre pode trocar o equipamento."
          : "Só o titular ativo ou o mestre pode registrar o deslocamento.");
    return;
  }

  if (event.type === "set-direct-attack-visibility") {
    if (!isReferee)
      throw new Error("Só o mestre deste encontro registra cobertura e ocultação.");
    return;
  }

  if (event.type === "begin-defend" || event.type === "begin-aim" || event.type === "maintain-aim") {
    const participant = state.participants[event.participantId];
    if (
      !state.started ||
      state.activeParticipantId !== event.participantId ||
      !participant ||
      participant.kind === "object" ||
      (!(isReferee) &&
        (!participantUserIds.includes(actorId) ||
          getEncounterParticipantUserId(participant) !== actorId))
    )
      throw new Error(event.type === "begin-defend" ? "Só o titular ativo ou o mestre pode Defender." : "Só o titular ativo ou o mestre do encontro pode mirar.");
    return;
  }

  if (event.type === "disarm-unarmed" || event.type === "disarm-weapon" || event.type === "counter-disarm") {
    if (!tabletop && actorId !== adminId)
      throw new Error(
        "Somente o mestre deste encontro pode adjudicar o desarme.",
      );
    return;
  }

  if (event.type === "manage-scene-summon") {
    if (!isReferee) throw new Error("Somente o mestre deste encontro pode gerir a invocação da campanha.");
    return;
  }

  if (event.type === "manage-scene-variable") {
    if (!isReferee) throw new Error("Somente o mestre deste encontro pode aprovar Variável.");
    return;
  }

  if (event.type === "bestow-hero-point") {
    if (!isReferee) throw new Error("Somente o mestre deste encontro pode confirmar a transferência.");
    return;
  }

  if (event.type === "manage-protection" || event.type === "manage-movement-effect" || event.type === "manage-scene-environment" || event.type === "manage-personal-size" || event.type === "manage-enhanced-trait" || event.type === "manage-personal-form" || event.type === "prepare-deflect") {
    const participant = state.participants[event.participantId];
    if (
      !participant ||
      participant.kind === "object" ||
      !participant.characterId ||
      (!(isReferee) &&
        (!participantUserIds.includes(actorId) ||
          getEncounterParticipantUserId(participant) !== actorId))
    ) {
      throw new Error(
        event.type === "manage-protection"
          ? "Somente o titular da ficha ou o mestre deste encontro pode gerenciar sua Proteção."
          : event.type === "manage-scene-environment" || event.type === "manage-personal-size" || event.type === "manage-enhanced-trait" || event.type === "manage-personal-form" || event.type === "prepare-deflect"
            ? "Somente o titular da ficha ou o mestre deste encontro pode gerenciar o efeito pessoal."
            : "Somente o titular da ficha ou o mestre deste encontro pode gerenciar seu poder de movimento.",
      );
    }
    return;
  }

  if (event.type === "use-extra-effort-action") {
    if (tabletop && isReferee && gmActiveSheetParticipantId === event.participantId &&
        state.activeParticipantId === event.participantId) return;
    if (
      !participantUserIds.includes(actorId) ||
      getActiveEncounterParticipantIdForUser(state, actorId) !==
        event.participantId
    ) {
      throw new Error("Só o dono do personagem ativo pode usar Esforço Extra.");
    }
    return;
  }

  if (event.type === "set-extra-effort-fatigue-recovery") {
    if (tabletop && isReferee && gmReactionSheetParticipantId === event.participantId) return;
    const participant = state.participants[event.participantId];
    if (!state.started || !participantUserIds.includes(actorId) || !participant?.characterId ||
      participant.kind === "object" || getEncounterParticipantUserId(participant) !== actorId) {
      throw new Error("Somente o titular pode escolher usar seu Ponto Heroico.");
    }
    return;
  }

  if (event.type === "recover-hero-point") {
    if (tabletop && isReferee && gmReactionSheetParticipantId === event.participantId) return;
    if (!participantUserIds.includes(actorId)) {
      throw new Error("usuário não é participante deste encontro");
    }
    const participant = state.participants[event.participantId];
    if (
      !participant ||
      participant.kind === "object" ||
      getEncounterParticipantUserId(participant) !== actorId
    ) {
      throw new Error(
        "participante só pode recuperar condição usando Hero Point da própria ficha",
      );
    }
    return;
  }

  if (event.type === "seize-initiative") {
    if (!participantUserIds.includes(actorId)) {
      throw new Error("usuário não é participante deste encontro");
    }
    const participant = state.participants[event.participantId];
    if (
      !participant ||
      participant.kind === "object" ||
      participant.characterId === undefined ||
      getEncounterParticipantUserId(participant) !== actorId
    ) {
      throw new Error(
        "participante só pode gastar Hero Point em sua própria ficha",
      );
    }
    if (participant.canSeizeInitiative !== true) {
      throw new Error("a ficha não possui Tomar a Iniciativa");
    }
    return;
  }

  if (event.type === "extra-effort-affliction-resistance") {
    const participant = Object.prototype.hasOwnProperty.call(
      state.participants,
      event.participantId,
    )
      ? state.participants[event.participantId]
      : undefined;
    if (
      !participant?.characterId ||
      participant.kind === "object" ||
      !participantUserIds.includes(actorId) ||
      getEncounterParticipantUserId(participant) !== actorId
    ) {
      throw new Error("Somente o dono da ficha pode usar este Esforço Extra.");
    }
    if (!state.started || state.activeParticipantId !== event.participantId) {
      throw new Error("O Esforço Extra só pode ser usado no próprio turno.");
    }
    return;
  }

  if (event.type === "teleport") {
    if (!isReferee)
      throw new Error(
        "Somente o mestre deste encontro pode adjudicar Teleporte.",
      );
    return;
  }

  if (event.type === "leap") {
    if (!isReferee)
      throw new Error("Somente o mestre deste encontro pode adjudicar Salto.");
    return;
  }

  if (event.type === "stand-up" || event.type === "drop-prone") {
    const participant = state.participants[event.participantId];
    if (!participant || participant.kind === "object") {
      throw new Error(
        "somente um participante personagem pode mudar de postura",
      );
    }
    if (
      !(
        isAdministrator &&
        (event.type === "stand-up" || actorId === adminId ||
          (tabletop && gmActiveSheetParticipantId === event.participantId))
      ) &&
      (!participantUserIds.includes(actorId) ||
        getEncounterParticipantUserId(participant) !== actorId)
    ) {
      throw new Error("participante só pode mudar a postura da própria ficha");
    }
    if (state.activeParticipantId !== event.participantId) {
      throw new Error("participante só pode agir no próprio turno");
    }
    return;
  }

  if (event.type === "attempt-equipment-repair" || event.type === "manage-device-protection-loan") {
    if (!isReferee) throw new Error("Só o mestre pode adjudicar reparos ou empréstimos.");
    return;
  }

  if (isEncounterSessionEvent(event)) {
    if (!isReferee) {
      throw new Error(
        event.type === "set-regeneration-source"
          ? "somente o administrador do encontro pode controlar a fonte da Regeneração"
          : event.type === "repair-construct"
            ? "somente o administrador do encontro pode adjudicar o reparo do Construct"
            : event.type === "adjudicate-object-damage"
              ? "somente o administrador do encontro pode adjudicar o dano do objeto"
              : event.type === "repair-object"
                ? "somente o administrador do encontro pode adjudicar o reparo do objeto"
                : event.type === "gm-adjudicate-skill-check"
                  ? "somente o administrador do encontro pode adjudicar um teste de perícia"
                  : event.type === "break-entrancement-threat"
                    ? "somente o mestre pode confirmar ameaça óbvia ao personagem em transe"
                    : "somente o administrador do encontro pode adjudicar o ciclo de vida do equipamento",
      );
    }
    if (event.type === "gm-adjudicate-skill-check") {
      if (
        !Object.prototype.hasOwnProperty.call(
          state.participants,
          event.participantId,
        )
      ) {
        throw new Error("participante não pertence a este encontro");
      }
    }
    return;
  }

  if (event.type === "deploy-alternate-vehicle") {
    if (isAdministrator) return;
    if (!participantUserIds.includes(actorId)) {
      throw new Error("usuário não é participante deste encontro");
    }
    const participant = state.participants[event.participantId];
    if (
      !participant ||
      participant.kind === "object" ||
      participant.userId !== actorId
    ) {
      throw new Error("participante só pode chamar veículo da própria ficha");
    }
    return;
  }

  if (event.type === "convert-action") {
    if (!state.surpriseRound || state.activeParticipantId !== event.participantId ||
        !state.surpriseRound.actingIds.includes(event.participantId))
      throw new Error("A troca só está disponível na vez de quem age na rodada de surpresa.");
    if (actorId !== adminId && gmActiveSheetParticipantId !== event.participantId &&
        getActiveEncounterParticipantIdForUser(state, actorId) !== event.participantId)
      throw new Error("Somente o titular ou o mestre pode trocar a ação.");
    return;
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
    (event.type === "spend-action" ||
      event.type === "move-vehicle" ||
      event.type === "vehicle-maneuver" ||
      event.type === "delay-turn") &&
    event.participantId !== activeParticipantId
  ) {
    throw new Error("participante só pode agir no próprio turno");
  }

  if (
    event.type === "resolve-vehicle-pursuit" &&
    event.pursuerParticipantId !== activeParticipantId
  ) {
    throw new Error("participante só pode agir no próprio turno");
  }

  if (
    (event.type === "board-vehicle" || event.type === "leave-vehicle") &&
    event.passengerId !== activeParticipantId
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
