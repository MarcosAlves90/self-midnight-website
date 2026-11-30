import { getInspirationModifier } from "../../session-state/domain/fortune-scene";
import type { D20Roller } from "../../check-resolution";
import {
  createCharacterSavingThrowModifier,
  getCharacterSavingThrowAbsentAbilities,
  getCharacterSavingThrowLabel,
} from "./create-character-saving-throw-modifier";
import { resolveSavingThrow } from "./resolve-combat";
import type {
  CharacterSavingThrowAutomaticFailure,
  CharacterSavingThrowOutcome,
  CharacterSavingThrowRequest,
  SavingThrowRequest,
} from "./types";

function validateRequest(request: CharacterSavingThrowRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("character saving throw request must be an object");
  }
  if (request.modifiers !== undefined && !Array.isArray(request.modifiers)) {
    throw new Error("character saving throw modifiers must be a list");
  }
}

export function buildCharacterSavingThrowRequest(
  request: CharacterSavingThrowRequest,
  sessionEnvelope: "standalone" | "assembled" = "standalone",
): SavingThrowRequest {
  validateRequest(request);
  const characterModifier = createCharacterSavingThrowModifier(request);
  // This standalone builder does not assemble the session check envelope.
  const inspiration = sessionEnvelope === "standalone" && request.session && request.participantId
    ? getInspirationModifier(request.session, request.participantId) : [];

  return {
    attackerId: request.attackerId,
    targetId: request.targetId,
    effectId: request.effectId,
    save: request.save,
    modifiers: [characterModifier, ...inspiration, ...(request.modifiers ?? [])],
    difficulty: request.difficulty,
  };
}

export type CharacterSavingThrowAutomaticFailureDetails = Pick<
  CharacterSavingThrowAutomaticFailure,
  "absentAbilities" | "outcome" | "explanation"
>;

export function getCharacterSavingThrowAutomaticFailureDetails(
  request: CharacterSavingThrowRequest,
): CharacterSavingThrowAutomaticFailureDetails | undefined {
  const absentAbilities = getCharacterSavingThrowAbsentAbilities(request);
  if (absentAbilities.length === 0) return undefined;

  return {
    absentAbilities,
    outcome: "failed",
    explanation: `falha automática: salvamento ${getCharacterSavingThrowLabel(request.save)} requer habilidades ausentes ${absentAbilities.join(", ")}`,
  };
}

export function resolveCharacterSavingThrowOutcome(
  request: CharacterSavingThrowRequest,
  rollD20?: D20Roller,
  sessionEnvelope: "standalone" | "assembled" = "standalone",
): CharacterSavingThrowOutcome {
  const savingThrow = buildCharacterSavingThrowRequest(request, sessionEnvelope);
  const automaticFailure =
    getCharacterSavingThrowAutomaticFailureDetails(request);

  if (automaticFailure !== undefined) {
    return {
      kind: "automatic-failure",
      request,
      savingThrow,
      ...automaticFailure,
    };
  }

  return {
    kind: "resolved",
    result: {
      request,
      savingThrow: resolveSavingThrow(savingThrow, rollD20),
    },
  };
}
