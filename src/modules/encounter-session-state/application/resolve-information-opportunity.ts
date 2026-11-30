import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import type { D20Roller } from "@/modules/check-resolution";
import type { SessionState } from "@/modules/session-state";
import { getSessionAwareness } from "@/modules/session-state";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import { resolveCharacterSkillCheckOutcome } from "@/modules/skill-resolution";

export interface InformationOpportunityLedger {
  investigated: boolean;
  wellInformed?: { encounterId: string; round: number };
}

export type InformationOpportunity = {
  difficulty: number;
  sceneConfirmed: true;
} & (
  | { method: "contacts" | "investigate"; elapsedSeconds: number; networkAccess: true }
  | { method: "well-informed"; skill: "INVESTIGACAO" | "PERSUASAO"; significantTimePassed?: true }
);

export type InformationOpportunityResult = {
  outcome: "learned" | "no-information";
  total?: number;
  degree?: number;
  tier?: "general" | "specific" | "restricted" | "protected";
};

const tierByDegree = ["general", "specific", "restricted", "protected"] as const;

/** Deluxe pp. 123, 134, 141. Only adjudicate a check; never generate actual information. */
export function resolveInformationOpportunity(input: {
  character: CharacterDocument;
  participantId: string;
  session: SessionState;
  encounterId: string;
  round: number;
  prior?: InformationOpportunityLedger;
  request: InformationOpportunity;
  roll: D20Roller;
}): { ledger: InformationOpportunityLedger; result: InformationOpportunityResult } {
  const { character, participantId, session, encounterId, round, request, roll } = input;
  const prior = input.prior ?? { investigated: false };
  if (!request.sceneConfirmed || !Object.hasOwn(session.participants, participantId) ||
      !Number.isSafeInteger(request.difficulty) || request.difficulty < 10 || request.difficulty > 100)
    throw new Error("Confirme a oportunidade de cena e uma dificuldade válida.");
  assertSessionActionAllowed(session, participantId, "free", "mental");
  if (getSessionAwareness(session, participantId) === "unaware")
    throw new Error("O personagem não pode fazer a consulta agora.");

  let ledger = prior;
  let skill: "INVESTIGACAO" | "PERSUASAO" = "INVESTIGACAO";
  if (request.method === "well-informed") {
    if (!hasPositiveAdvantage(character.advantages, "bem_informado") ||
        (request.skill !== "INVESTIGACAO" && request.skill !== "PERSUASAO"))
      throw new Error("Bem-Informado exige a vantagem, com Investigação ou Persuasão.");
    if (prior.wellInformed && (request.significantTimePassed !== true ||
        (prior.wellInformed.encounterId === encounterId && prior.wellInformed.round >= round)))
      throw new Error("Este assunto já foi consultado; o mestre só pode liberar depois de tempo significativo.");
    if (!prior.wellInformed && request.significantTimePassed)
      throw new Error("Confirme a primeira oportunidade antes de indicar um reencontro.");
    ledger = { ...prior, wellInformed: { encounterId, round } };
    skill = request.skill;
  } else {
    if (request.method !== "contacts" && request.method !== "investigate")
      throw new Error("Método de consulta inválido.");
    if (request.method === "contacts" && (!hasPositiveAdvantage(character.advantages, "contatos") || prior.investigated))
      throw new Error("Contatos reduz apenas o primeiro teste de Investigação sobre este assunto.");
    if (!request.networkAccess || !Number.isSafeInteger(request.elapsedSeconds) ||
        request.elapsedSeconds < (request.method === "contacts" ? 60 : 3_600))
      throw new Error("Confirme o meio de consulta e o tempo de cena necessário.");
    ledger = { ...prior, investigated: true };
  }

  const definition = character.skills.find(({ id }) => id === skill) ?? INITIAL_SKILLS.find(({ id }) => id === skill);
  if (!definition) throw new Error("Perícia indisponível.");
  const checked = resolveCharacterSkillCheckOutcome({
    skillId: skill, skills: [definition], attributes: character.attributes, advantages: character.advantages,
    session, participantId,
    target: { kind: "cd", label: "Obter informação", value: request.difficulty },
  }, roll);
  const check = checked.kind === "resolved" ? checked.result.skill.check : undefined;
  return { ledger, result: {
    outcome: check?.outcome === "success" ? "learned" : "no-information",
    ...(check ? { total: check.total, degree: check.degree } : {}),
    ...(check?.outcome === "success" ? { tier: tierByDegree[Math.min(4, Math.max(1, check.degree)) - 1] } : {}),
  } };
}
