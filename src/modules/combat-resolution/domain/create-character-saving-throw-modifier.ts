import { getInspirationModifier } from "../../session-state/domain/fortune-scene";
import {
  projectCharacterDefenses,
  projectCharacterToughness,
  type CharacterDefenseId,
} from "../../character-defense";
import type { AbsentAbilityId, SessionState } from "../../session-state";
import type { CheckModifier } from "../../check-resolution";
import type { CharacterSavingThrowCharacter, SavingThrowKind } from "./types";

const SAVING_THROW_KINDS: readonly SavingThrowKind[] = [
  "fortitude",
  "resistencia",
  "vontade",
];

const SAVE_TO_DEFENSE: Readonly<Record<SavingThrowKind, CharacterDefenseId>> = {
  fortitude: "fortitude",
  resistencia: "resistencia",
  vontade: "vontade",
};

const SAVE_LABELS: Readonly<Record<SavingThrowKind, string>> = {
  fortitude: "Fortitude",
  resistencia: "Resistência",
  vontade: "Vontade",
};

export interface CharacterSavingThrowModifierRequest {
  character: CharacterSavingThrowCharacter;
  save: SavingThrowKind;
  session?: SessionState;
  participantId?: string;
}

function isSavingThrowKind(value: unknown): value is SavingThrowKind {
  return (
    typeof value === "string" &&
    (SAVING_THROW_KINDS as readonly string[]).includes(value)
  );
}

export function getCharacterSavingThrowLabel(save: SavingThrowKind): string {
  return SAVE_LABELS[save];
}

export function getCharacterSavingThrowAbsentAbilities(
  request: CharacterSavingThrowModifierRequest,
): readonly AbsentAbilityId[] {
  if (request.save === "resistencia") return [];

  const projectionInput = {
    attributes: request.character.attributes,
    defenses: request.character.defenses,
    powers: request.character.powers,
    advantages: request.character.advantages,
    session: request.session,
    participantId: request.participantId,
  };
  const defenseId = SAVE_TO_DEFENSE[request.save];
  return (
    projectCharacterDefenses(projectionInput)[defenseId].absentAbilities ?? []
  );
}

export function createCharacterSavingThrowModifier(
  request: CharacterSavingThrowModifierRequest,
): CheckModifier {
  if (typeof request !== "object" || request === null) {
    throw new Error("saving modifier request must be an object");
  }
  if (!isSavingThrowKind(request.save)) {
    throw new Error("save is invalid");
  }
  if (typeof request.character !== "object" || request.character === null) {
    throw new Error("saving modifier character must be an object");
  }

  const projectionInput = {
    attributes: request.character.attributes,
    defenses: request.character.defenses,
    powers: request.character.powers,
    advantages: request.character.advantages,
    session: request.session,
    participantId: request.participantId,
  };
  const value =
    request.save === "resistencia"
      ? projectCharacterToughness({
          ...projectionInput,
          powerLevel: request.character.status?.powerLevel,
        }).total
      : projectCharacterDefenses(projectionInput)[SAVE_TO_DEFENSE[request.save]]
          .total;
  const inspiration = request.session && request.participantId
    ? getInspirationModifier(request.session, request.participantId)[0] : undefined;
  const label = getCharacterSavingThrowLabel(request.save);
  return { label: inspiration ? label + " + Inspiração" : label, value: value + (inspiration?.value ?? 0) };
}
