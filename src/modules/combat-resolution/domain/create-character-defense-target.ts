import { getFavoredEnvironmentBonus } from "../../session-state/domain/favored-environment-stance";
import { getInspirationModifier } from "../../session-state/domain/fortune-scene";
import type { Attribute, CharacterDocument } from "@/lib/types/character";
import {
  CHARACTER_DEFENSE_IDS,
  getActiveDefenseCondition,
  projectCharacterDefenses,
  type CharacterDefenseId,
} from "../../character-defense";
import { getEquippedSessionShield } from "@/modules/character-assets/domain/session-equipment";
import { projectCharacterToughness } from "@/modules/character-defense/domain/project-character-toughness";
import type { SessionState } from "../../session-state";
import type { AttackTarget } from "./types";
import { getDefenseClass } from "./defense-class";

const DEFENSE_LABELS: Readonly<Record<CharacterDefenseId, string>> = {
  aparar: "Aparar",
  esquiva: "Esquiva",
  fortitude: "Fortitude",
  resistencia: "Resistência",
  vontade: "Vontade",
};

export interface CharacterDefenseTargetRequest {
  character: {
    attributes: readonly Pick<Attribute, "id" | "value">[];
    defenses?: CharacterDocument["defenses"];
    advantages?: CharacterDocument["advantages"];
    powers?: CharacterDocument["powers"];
    status?: Pick<CharacterDocument["status"], "powerLevel">;
  };
  defense: CharacterDefenseId;
  session?: SessionState;
  participantId?: string;
  /** Aid applies only against the specific opponent named when it was granted. */
  opponentId?: string;
  encounterVulnerable?: boolean;
  encounterDefenseless?: boolean;
  encounterDefending?: boolean;
}

function isDefenseId(value: unknown): value is CharacterDefenseId {
  return (
    typeof value === "string" &&
    (CHARACTER_DEFENSE_IDS as readonly string[]).includes(value)
  );
}

export function createCharacterDefenseTarget(
  request: CharacterDefenseTargetRequest,
): AttackTarget {
  if (typeof request !== "object" || request === null) {
    throw new Error("defense target request must be an object");
  }
  if (!isDefenseId(request.defense)) {
    throw new Error("defense is invalid");
  }
  if (typeof request.character !== "object" || request.character === null) {
    throw new Error("defense target character must be an object");
  }

  const { session, participantId, opponentId } = request;
  const aidBonus = session && participantId && opponentId && Object.hasOwn(session.participants, participantId)
    ? (session.participants[participantId].temporaryModifiers ?? [])
      .filter((modifier) => modifier.source === "aid" && modifier.appliesTo?.includes("defesa") &&
        modifier.appliesToDescriptors?.includes(opponentId))
      .reduce((best, modifier) => Math.max(best, modifier.value), 0)
    : 0;
  const projectionInput = {
    attributes: request.character.attributes,
    defenses: request.character.defenses,
    session: request.session,
    participantId: request.participantId,
    encounterVulnerable: request.encounterVulnerable,
    encounterDefenseless: request.encounterDefenseless,
    activeDefenseCircumstance: getFavoredEnvironmentBonus(request.session, request.participantId, "active-defense") + aidBonus,
  };
  const isActiveDefense = request.defense === "aparar" || request.defense === "esquiva";
  const projection = isActiveDefense && request.character.status && Array.isArray(request.character.powers) &&
    getEquippedSessionShield(session, participantId)
    ? projectCharacterToughness({
      ...projectionInput, powerLevel: request.character.status.powerLevel,
      powers: request.character.powers, advantages: request.character.advantages,
    }).defenses
    : projectCharacterDefenses(projectionInput);
  const defenseless =
    isActiveDefense &&
    (request.encounterDefenseless === true ||
      getActiveDefenseCondition(request.session, request.participantId) ===
        "indefeso");
  return {
    label: DEFENSE_LABELS[request.defense],
    value: getDefenseClass(projection[request.defense].total),
    kind: "defesa",
    ...(defenseless ? { defenseless: true } : {}),
    ...(isActiveDefense && !defenseless && request.encounterDefending === true
      ? {
          defendCheck: {
            rank: projection[request.defense].total + (request.session && request.participantId
              ? getInspirationModifier(request.session, request.participantId)[0]?.value ?? 0
              : 0),
            improved: request.character.advantages?.some(
              ({ advantageId, ranks }) => advantageId === "defesa_aprimorada" && ranks === 1,
            ) ?? false,
          },
        }
      : {}),
  };
}
