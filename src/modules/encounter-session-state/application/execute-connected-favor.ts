import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import type { D20Roller } from "@/modules/check-resolution";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { applySessionEvent, getSessionAwareness, type SessionState } from "@/modules/session-state";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import { resolveCharacterSkillCheckOutcome } from "@/modules/skill-resolution";

export type ConnectedFavorCommand = {
  type: "connected-favor"; expectedVersion: number; participantId: string; contactId: string;
  establishedContact: true; sufficientSceneTime: true;
} & (
  | { method: "persuasion"; difficulty: number }
  | { method: "hero-point"; playerAuthorized: true }
);
export interface ConnectedFavorReceipt {
  participantId: string; contactId: string;
  outcome: "secured" | "failed";
  method: ConnectedFavorCommand["method"];
  difficulty?: number; total?: number;
}

/** Deluxe p. 134. The GM identifies the ally and the real opportunity; the app does not fulfill the favor. */
export function executeConnectedFavor(
  encounter: EncounterState, session: SessionState, command: ConnectedFavorCommand,
  actor: CharacterDocument, contact: CharacterDocument, roll: D20Roller,
): { encounter: EncounterState; session: SessionState } {
  assertEncounterMutationAllowed(encounter);
  const { participantId, contactId, method } = command;
  const link = (id: string, sheet: CharacterDocument) => {
    const participant = Object.hasOwn(encounter.participants, id) ? encounter.participants[id] : undefined;
    return participant?.kind !== "object" && participant?.characterId === sheet.id &&
      getEncounterParticipantUserId(participant) === sheet.userId;
  };
  if (participantId === contactId || !link(participantId, actor) || !link(contactId, contact) ||
      !Object.hasOwn(session.participants, participantId))
    throw new Error("Selecione o personagem e um contato já registrado.");
  if (!hasPositiveAdvantage(actor.advantages, "conectado"))
    throw new Error("A ficha não possui a vantagem Conectado.");
  if (command.establishedContact !== true || command.sufficientSceneTime !== true)
    throw new Error("O mestre precisa confirmar o meio de contato e tempo suficiente na cena.");
  assertSessionActionAllowed(session, participantId, "free", "mental");
  if (getSessionAwareness(session, participantId) === "unaware") throw new Error("O personagem não pode pedir um favor agora.");
  const common = { participantId, contactId, method };
  if (method === "hero-point") {
    if (command.playerAuthorized !== true)
      throw new Error("O jogador precisa autorizar o gasto do ponto heroico.");
    const spent = applySessionEvent(session, { type: "spend-hero-point", participantId, purpose: "connected-favor" }).state;
    return { session: spent, encounter: { ...encounter, lastConnectedFavor: { ...common, outcome: "secured" } } };
  }
  if (method !== "persuasion" || !Number.isSafeInteger(command.difficulty) || command.difficulty < 10 || command.difficulty > 100)
    throw new Error("Informe uma CD de Persuasão válida para o favor.");
  const persuasion = actor.skills.find(({ id }) => id === "PERSUASAO") ?? INITIAL_SKILLS.find(({ id }) => id === "PERSUASAO");
  if (!persuasion) throw new Error("Persuasão indisponível.");
  const result = resolveCharacterSkillCheckOutcome({
    skillId: "PERSUASAO", skills: [persuasion], attributes: actor.attributes,
    session, participantId, advantages: actor.advantages,
    target: { kind: "cd", label: "Pedir um favor", value: command.difficulty },
  }, roll);
  const check = result.kind === "resolved" ? result.result.skill.check : undefined;
  return { session, encounter: { ...encounter, lastConnectedFavor: {
    ...common, outcome: check?.outcome === "success" ? "secured" : "failed",
    difficulty: command.difficulty, ...(check ? { total: check.total } : {}),
  } } };
}
