import type {
  BaseAbilityRankSnapshot,
  SessionEvent,
} from "@/modules/session-state";
import { getConstructAbilitySemantics } from "./construct-ability-semantics";

export interface ConstructParticipantRegistrationInput {
  participantId: string;
  profile: unknown;
  baseAbilityRanks?: BaseAbilityRankSnapshot;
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
    ...(input.baseAbilityRanks === undefined
      ? {}
      : { baseAbilityRanks: input.baseAbilityRanks }),
    absentAbilities: [...semantics.absentAbilityIds],
  };
}
