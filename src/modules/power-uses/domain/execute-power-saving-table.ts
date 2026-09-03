import type { D20Roller } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import {
  applySavingThrowConsequences,
  selectSavingThrowConsequences,
  type SavingThrowConsequenceRule,
  type SavingThrowConsequenceSelection,
  type SavingThrowConsequencesResult,
  validateSavingThrowConsequenceRules,
} from "../../combat-consequences";
import type { SessionState } from "../../session-state";
import {
  executePowerSavingThrow,
  type PowerSavingThrowUseRequest,
  type PowerSavingThrowUseResult,
} from "./execute-power-saving-throw";

export interface PowerSavingThrowWithConsequenceTableRequest {
  use: PowerSavingThrowUseRequest;
  rules: readonly SavingThrowConsequenceRule[];
}

export interface PowerSavingThrowWithConsequenceTableResult {
  request: PowerSavingThrowWithConsequenceTableRequest;
  use: PowerSavingThrowUseResult;
  selection: SavingThrowConsequenceSelection;
  application: SavingThrowConsequencesResult | null;
}

function assertOwnProperties(
  value: object,
  fields: readonly string[],
  message: string,
): void {
  if (fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))) {
    throw new Error(message);
  }
}

function validateRequest(
  request: PowerSavingThrowWithConsequenceTableRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power saving consequence table request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "rules"],
    "power saving consequence table request fields must be own properties",
  );
  validateSavingThrowConsequenceRules(request.rules);
}

export function executePowerSavingThrowWithConsequenceTable(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowWithConsequenceTableRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithConsequenceTableResult {
  validateRequest(request);
  const use = executePowerSavingThrow(encounter, request.use, rollD20);
  const selection = selectSavingThrowConsequences(
    use.execution.resolution,
    request.rules,
  );
  const application =
    selection.rule === null
      ? null
      : applySavingThrowConsequences(
          session,
          use.execution.resolution,
          selection.consequences,
        );

  return { request, use, selection, application };
}
