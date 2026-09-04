import type { Attribute, CharacterDocument } from "@/lib/types/character";
import {
  projectCharacterDefenses,
  type CharacterDefenseId,
} from "../../character-defense";
import type { SessionState } from "../../session-state";
import type { CheckModifier } from "../../check-resolution";
import type { SavingThrowKind } from "./types";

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
  character: {
    attributes: readonly Pick<Attribute, "id" | "value">[];
    defenses?: CharacterDocument["defenses"];
  };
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

  const projection = projectCharacterDefenses({
    attributes: request.character.attributes,
    defenses: request.character.defenses,
    session: request.session,
    participantId: request.participantId,
  });
  return {
    label: SAVE_LABELS[request.save],
    value: projection[SAVE_TO_DEFENSE[request.save]].total,
  };
}
