import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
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

export interface PowerSavingThrowWithSessionResult extends PowerSavingThrowUseResult {
  session: SessionState;
  events: readonly SessionEvent[];
}

export function executePowerSavingThrowWithSession(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowUseRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithSessionResult {
  const temporary = consumeTemporaryModifiersForCheck(
    session,
    request.targetId,
    "salvamento",
    request.power.descriptors,
  );
  const use = executePowerSavingThrow(
    encounter,
    {
      ...request,
      modifiers: [...request.modifiers, ...temporary.modifiers],
    },
    rollD20,
  );

  return {
    ...use,
    session: temporary.state,
    events: temporary.events,
  };
}
