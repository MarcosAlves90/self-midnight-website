import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import type { D20Roller } from "../../check-resolution";
import {
  type EncounterEvent,
  type EncounterState,
} from "../../encounter-state";
import {
  assertEncounterActionAllowed,
  consumeEncounterAction,
  validateEncounterActionType,
} from "../../combat-actions/domain/consume-encounter-action";
import {
  createCharacterSavingThrowModifier,
  getCharacterSavingThrowAutomaticFailureDetails,
  type CharacterSavingThrowModifierRequest,
  type CharacterSavingThrowRequest,
  type SavingThrowRequest,
} from "../../combat-resolution";
import {
  createPowerSavingThrowRequest,
  getPowerSavingThrowEffect,
  executePowerSavingThrow,
  type PowerSavingThrowUseRequest,
  type PowerSavingThrowUseResult,
} from "./execute-power-saving-throw";
import {
  consumeTemporaryModifiersForCheck,
  wakeAfterEffectResistance,
  type AbsentAbilityId,
  type SessionEvent,
  type SessionState,
} from "../../session-state";

export interface PowerSavingThrowWithSessionRequest extends PowerSavingThrowUseRequest {
  targetCharacter?: CharacterSavingThrowModifierRequest["character"];
}

export interface PowerSavingThrowWithSessionResult extends Omit<
  PowerSavingThrowUseResult,
  "request"
> {
  request: PowerSavingThrowWithSessionRequest;
  session: SessionState;
  events: readonly SessionEvent[];
}

export interface PowerSavingThrowWithSessionAutomaticFailureResult extends Omit<
  PowerSavingThrowUseResult,
  "request" | "execution"
> {
  kind: "automatic-failure";
  request: PowerSavingThrowWithSessionRequest;
  savingThrow: SavingThrowRequest;
  absentAbilities: readonly AbsentAbilityId[];
  outcome: "failed";
  explanation: string;
  encounter: EncounterState;
  action: EncounterEvent;
  session: SessionState;
  events: readonly SessionEvent[];
}

export type PowerSavingThrowWithSessionOutcomeResult =
  | { kind: "resolved"; use: PowerSavingThrowWithSessionResult }
  | PowerSavingThrowWithSessionAutomaticFailureResult;

export function executePowerSavingThrowWithSession(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowWithSessionRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithSessionResult {
  const temporary = consumeTemporaryModifiersForCheck(
    session,
    request.targetId,
    "salvamento",
    getEffectDescriptors(request.power, request.rule.effectId),
  );
  const characterModifiers =
    request.targetCharacter === undefined
      ? []
      : [
          createCharacterSavingThrowModifier({
            character: request.targetCharacter,
            save: request.rule.save,
            session,
            participantId: request.targetId,
          }),
        ];
  const enrichedRequest: PowerSavingThrowWithSessionRequest = {
    ...request,
    modifiers: [
      ...characterModifiers,
      ...request.modifiers,
      ...temporary.modifiers,
    ],
  };
  const use = executePowerSavingThrow(
    encounter,
    enrichedRequest,
    rollD20,
    session,
  );

  const wake = wakeAfterEffectResistance(temporary.state, request.targetId);
  return {
    ...use,
    request: enrichedRequest,
    session: wake.session,
    events: [...temporary.events, ...wake.events],
  };
}

export function executePowerSavingThrowWithSessionOutcome(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowWithSessionRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithSessionOutcomeResult {
  if (request.targetCharacter === undefined) {
    return {
      kind: "resolved",
      use: executePowerSavingThrowWithSession(
        encounter,
        session,
        request,
        rollD20,
      ),
    };
  }

  const effect = getPowerSavingThrowEffect(request);
  validateEncounterActionType(
    request.rule.actionType,
    "saving throw action type is invalid",
  );
  assertEncounterActionAllowed(
    encounter,
    request.actorId,
    request.rule.actionType,
    session,
    request.rule.reactionTrigger,
    request.actionNature,
  );
  const preflightSavingThrow = createPowerSavingThrowRequest(request, effect);
  const preflight: CharacterSavingThrowRequest = {
    ...preflightSavingThrow,
    character: request.targetCharacter,
    session,
    participantId: request.targetId,
  };
  const automaticFailure =
    getCharacterSavingThrowAutomaticFailureDetails(preflight);

  if (automaticFailure === undefined) {
    return {
      kind: "resolved",
      use: executePowerSavingThrowWithSession(
        encounter,
        session,
        request,
        rollD20,
      ),
    };
  }

  const temporary = consumeTemporaryModifiersForCheck(
    session,
    request.targetId,
    "salvamento",
    getEffectDescriptors(request.power, request.rule.effectId),
  );
  const characterModifier = createCharacterSavingThrowModifier({
    character: request.targetCharacter,
    save: request.rule.save,
    session,
    participantId: request.targetId,
  });
  const enrichedRequest: PowerSavingThrowWithSessionRequest = {
    ...request,
    modifiers: [
      characterModifier,
      ...request.modifiers,
      ...temporary.modifiers,
    ],
  };
  const savingThrow = createPowerSavingThrowRequest(enrichedRequest, effect);
  const consumed = consumeEncounterAction(
    encounter,
    request.actorId,
    request.rule.actionType,
    session,
    request.rule.reactionTrigger,
    request.actionNature,
  );

  return {
    kind: "automatic-failure",
    request: enrichedRequest,
    powerId: request.power.id,
    effectId: request.rule.effectId,
    effect,
    savingThrow,
    ...automaticFailure,
    encounter: consumed.encounter,
    action: consumed.action,
    session: temporary.state,
    events: temporary.events,
  };
}
