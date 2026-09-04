import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import {
  createCharacterSavingThrowModifier,
  type CharacterSavingThrowModifierRequest,
} from "../../combat-resolution";
import {
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import {
  executePowerSavingThrow,
  type PowerSavingThrowUseRequest,
  type PowerSavingThrowUseResult,
} from "./execute-power-saving-throw";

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
    request.power.descriptors,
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

  return {
    ...use,
    request: enrichedRequest,
    session: temporary.state,
    events: temporary.events,
  };
}
