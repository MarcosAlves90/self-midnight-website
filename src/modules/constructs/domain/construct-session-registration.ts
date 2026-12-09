import type {
  BaseAbilityRankSnapshot,
  RegenerationProfile,
  SessionEvent,
} from "@/modules/session-state";
import { getConstructAbilitySemantics } from "./construct-ability-semantics";

export interface ConstructParticipantRegistrationInput {
  participantId: string;
  profile: unknown;
  baseAbilityRanks?: BaseAbilityRankSnapshot;
  regeneration?: RegenerationProfile;
}

type ConstructParticipantRegistrationEvent = Extract<
  SessionEvent,
  { type: "register-participant" }
>;

export function createConstructParticipantRegistrationEvent(
  input: ConstructParticipantRegistrationInput,
): ConstructParticipantRegistrationEvent {
  const semantics = getConstructAbilitySemantics(input.profile);
  if (!semantics) throw new Error("construct profile is invalid");

  return {
    type: "register-participant",
    participantId: input.participantId,
    kind: "character",
    noStamina: true,
    ...(semantics.absentAbilityIds.length < 3 ? { constructBasePair: semantics.basePair } : {}),
    ...(input.baseAbilityRanks === undefined
      ? {}
      : { baseAbilityRanks: input.baseAbilityRanks }),
    ...(input.regeneration === undefined
      ? {}
      : { regeneration: input.regeneration }),
    absentAbilities: [...semantics.absentAbilityIds],
  };
}
