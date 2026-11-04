import {
  applyEncounterEvent,
  type EncounterEvent,
  type EncounterState,
} from "../../encounter-state";

export interface ActionConversionResult {
  encounter: EncounterState;
  action: Extract<EncounterEvent, { type: "convert-action" }>;
}

export function convertEncounterAction(
  encounter: EncounterState,
  participantId: string,
): ActionConversionResult {
  const action: Extract<EncounterEvent, { type: "convert-action" }> = {
    type: "convert-action",
    participantId,
    from: "standard",
    to: "move",
  };
  const applied = applyEncounterEvent(encounter, action);

  return { encounter: applied.state, action };
}
