import type { CharacterDocument } from "@/lib/types/character";
import { getBenefitSelections, isBenefitKind, type BenefitKind } from "@/modules/advantages/domain/benefit-profile";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";

export interface AdjudicateBenefitCommand {
  type: "adjudicate-benefit";
  expectedVersion: number;
  participantId: string;
  benefitKind: BenefitKind;
  decision: "accepted" | "not-applicable";
  publicSummary: string;
}

export interface BenefitAdjudication {
  participantId: string;
  benefitKind: BenefitKind;
  ranks: number;
  round: number;
  adjudicatorId: string;
  decision: AdjudicateBenefitCommand["decision"];
  publicSummary: string;
}

/** Deluxe p. 134: a table ruling, never an automatic award of resources or powers. */
export function adjudicateBenefit(
  encounter: EncounterState,
  command: AdjudicateBenefitCommand,
  sheet: CharacterDocument,
  adjudicatorId: string,
): EncounterState {
  assertEncounterMutationAllowed(encounter);
  const { participantId, benefitKind, decision } = command;
  const participant = Object.hasOwn(encounter.participants, participantId) ? encounter.participants[participantId] : undefined;
  if (!participant || participant.kind === "object" || participant.characterId !== sheet.id ||
      getEncounterParticipantUserId(participant) !== sheet.userId)
    throw new Error("Benefício exige a ficha vinculada do personagem.");
  const entries = sheet.advantages.filter((entry) => entry.advantageId === "beneficio");
  const choices = entries.length === 1 ? getBenefitSelections(entries[0]) : [];
  const chosen = choices.find((option) => option.kind === benefitKind);
  if (!isBenefitKind(benefitKind) || !chosen)
    throw new Error("O benefício selecionado não está definido na ficha.");
  if (decision !== "accepted" && decision !== "not-applicable")
    throw new Error("Decisão de benefício inválida.");
  const publicSummary = typeof command.publicSummary === "string" ? command.publicSummary.trim() : "";
  if (publicSummary.length < 1 || publicSummary.length > 240)
    throw new Error("Informe uma justificativa pública de até 240 caracteres.");
  const history = encounter.benefitAdjudications ?? [];
  if (history.length >= 100) throw new Error("Este encontro atingiu o limite de registros de Benefício.");
  return {
    ...encounter,
    benefitAdjudications: [...history, {
      participantId, benefitKind, ranks: chosen.ranks, adjudicatorId, round: encounter.round, decision, publicSummary,
    }],
  };
}
