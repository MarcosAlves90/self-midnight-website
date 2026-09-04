import { getWeakenedTraitPoints, type SessionState } from "../../session-state";
import {
  CHARACTER_DEFENSE_IDS,
  type CharacterDefenseId,
  type CharacterDefenseProjection,
  type CharacterDefenseProjectionInput,
} from "./types";

const DEFENSE_ATTRIBUTE_IDS: Readonly<Record<CharacterDefenseId, string>> = {
  aparar: "LUT",
  esquiva: "AGI",
  fortitude: "VIG",
  resistencia: "VIG",
  vontade: "PRO",
};

function assertSessionPair(
  session: SessionState | undefined,
  participantId: string | undefined,
): void {
  if ((session === undefined) !== (participantId === undefined)) {
    throw new Error("defense projection requires session and participant id");
  }
}

function getWeakenedPoints(
  session: SessionState | undefined,
  participantId: string | undefined,
  attributeId: string,
): number {
  if (session === undefined || participantId === undefined) return 0;
  return getWeakenedTraitPoints(session, participantId, attributeId);
}

function getAttributeValue(
  input: CharacterDefenseProjectionInput,
  attributeId: string,
): number {
  const attribute = input.attributes.find(
    (candidate) => candidate.id === attributeId,
  );
  return attribute?.value ?? 0;
}

export function projectCharacterDefenses(
  input: CharacterDefenseProjectionInput,
): CharacterDefenseProjection {
  if (typeof input !== "object" || input === null) {
    throw new Error("defense projection input must be an object");
  }
  if (!Array.isArray(input.attributes)) {
    throw new Error("defense projection attributes must be a list");
  }
  for (const attribute of input.attributes) {
    if (
      typeof attribute.id !== "string" ||
      attribute.id.trim() === "" ||
      !Number.isFinite(attribute.value)
    ) {
      throw new Error("defense projection attributes are invalid");
    }
  }
  if (
    input.defenses !== undefined &&
    (typeof input.defenses !== "object" || input.defenses === null)
  ) {
    throw new Error("defense projection defenses must be an object");
  }
  for (const defenseId of CHARACTER_DEFENSE_IDS) {
    const invested = input.defenses?.[defenseId] ?? 0;
    if (!Number.isFinite(invested)) {
      throw new Error("defense projection investment must be finite");
    }
  }
  assertSessionPair(input.session, input.participantId);

  const projection = Object.fromEntries(
    CHARACTER_DEFENSE_IDS.map((id) => {
      const attributeId = DEFENSE_ATTRIBUTE_IDS[id];
      const base = getAttributeValue(input, attributeId);
      const invested = input.defenses?.[id] ?? 0;
      const weakened = getWeakenedPoints(
        input.session,
        input.participantId,
        attributeId,
      );
      return [
        id,
        {
          id,
          attributeId,
          base,
          invested,
          weakened,
          total: base - weakened + invested,
        },
      ];
    }),
  );

  return projection as CharacterDefenseProjection;
}
