import type { CharacterDocument } from "@/lib/types/character";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { projectCharacterDefenses } from "@/modules/character-defense";
import type { D20Roller } from "@/modules/check-resolution";
import { consumeEncounterAction } from "@/modules/combat-actions/domain/consume-encounter-action";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { canEndMindReadingContact, resolveMindReadingAttempt, type MindReadingContact } from "@/modules/encounter-state/domain/mind-reading-contact";
import { resolveIllusionRecognition, type IllusionRecognition } from "@/modules/encounter-state/domain/sensory-illusion";
import { isSessionSenseUnavailable } from "@/modules/session-state/domain/session-sense-availability";
import { applySessionEvent, type SessionState } from "@/modules/session-state";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { availableSensoryProfiles } from "./execute-sensory-contact";
import type { SensoryEncounterCommand } from "./sensory-encounter-command";
import { buildPrivateSensoryReceipt, type PrivateSensoryReceipt } from "./sensory-private-receipt";
import { assessEncounterSensoryPath, encounterSenses, reconcilePrivateSensoryEffects, type PrivateSensoryEffect } from "./sensory-scene-state";

type Encounter = EncounterDocument & { session: SessionState };
type Command = Extract<SensoryEncounterCommand, { kind: "read-mind" | "settle-mind-reading" | "maintain-mind-reading" | "observe-illusion" }>;
type MindSnapshot = { kind: "mind"; contact: MindReadingContact | "resisted"; retry: boolean; rank: number; lastTargetTurn: number; maintainedRound: number };
type IllusionSnapshot = { kind: "illusion"; recognition: IllusionRecognition; warned: boolean; effectEdition: number };
export type PrivateChallengeState = MindSnapshot | IllusionSnapshot;

export function executeSensoryChallenge(
  current: Encounter, command: Command, actor: CharacterDocument, target: CharacterDocument,
  effects: readonly PrivateSensoryEffect[], prior: PrivateChallengeState | undefined,
  informant: PrivateChallengeState | undefined, roll: D20Roller,
): { state: EncounterDocument["state"]; session: SessionState; receipt: PrivateSensoryReceipt; challenge: PrivateChallengeState } {
  assertEncounterMutationAllowed(current.state);
  if (current.version !== command.expectedVersion || current.status !== "active" || !current.state.started)
    throw new Error("O encontro mudou. Confira a ação sensorial novamente.");
  const profiles = availableSensoryProfiles(current, command.actorId, actor);
  const targetProfiles = availableSensoryProfiles(current, command.targetId, target);
  const purchased = profiles.find((row) => row.powerId === command.powerId);
  const live = reconcilePrivateSensoryEffects(current, effects);
  const receipt = (outcome: PrivateSensoryReceipt["outcome"]) =>
    buildPrivateSensoryReceipt(current, current.version + 1, command.actorId, command.targetId, outcome);

  if (command.kind === "observe-illusion") {
    const active = live.find((row) => row.kind === "illusion" && row.actorId === command.actorId && row.powerId === command.powerId);
    if (purchased?.effect !== "ilusao" || active?.kind !== "illusion" ||
        active.type !== purchased.senseType || active.rank !== purchased.rank)
      throw new Error("A Ilusão selecionada não está ativa.");
    const edition = active.edition;
    const existing = prior?.kind === "illusion" && prior.effectEdition === edition ? prior : undefined;
    const warned = !!command.informedById && informant?.kind === "illusion" &&
      informant.effectEdition === edition && informant.recognition === "recognized" && !existing?.warned;
    if (command.informedById && !warned) throw new Error("Não há um aviso confirmado e disponível para este observador.");
    const skill = target.skills.find(({ id }) => id === "INTUICAO") ?? INITIAL_SKILLS.find(({ id }) => id === "INTUICAO");
    if (!skill) throw new Error("Intuição não consta na ficha.");
    const insight = getCharacterSkillCheckModifiers({ skill, attributes: target.attributes, session: current.session,
      participantId: command.targetId }).reduce((total, row) => total + row.value, 0);
    const observerSenses = encounterSenses(targetProfiles)
      .filter(({ type }) => !isSessionSenseUnavailable(current.session, command.targetId, type));
    const countersIllusion = observerSenses.some((sense) => sense.type === active.type && sense.countersIllusion);
    const status = existing?.recognition;
    const recognition = status === "recognized" || (status === "believed" && !command.proof && !warned && !countersIllusion)
      ? status : resolveIllusionRecognition({
        rank: active.rank, illusionSenses: [active.type], observerSenses: observerSenses.map((row) => row.type),
        interacting: command.interacting, proof: command.proof, countersIllusion,
        informedBySuccessfulObserver: warned, insight,
      }, roll);
    return { state: current.state, session: current.session, receipt: receipt({ kind: "illusion", recognition }),
      challenge: { kind: "illusion", recognition, warned: !!existing?.warned || warned, effectEdition: edition } };
  }

  if (purchased?.effect !== "leitura-mental") throw new Error("A ficha não tem essa Leitura Mental disponível.");
  const { rank } = purchased;
  const targetWill = projectCharacterDefenses({ attributes: target.attributes, defenses: target.defenses,
    participantId: command.targetId, session: current.session }).vontade.total;
  const rounds = current.state.completedTurnRoundByParticipant;
  const lastTargetTurn = rounds && Object.hasOwn(rounds, command.targetId) ? rounds[command.targetId] : 0;
  const last = prior?.kind === "mind" ? prior : undefined;
  const lastOwnTurn = rounds && Object.hasOwn(rounds, command.actorId) ? rounds[command.actorId] : 0;
  const maintained = !!last && last.contact !== "resisted" && last.rank === rank &&
    last.maintainedRound >= lastOwnTurn && current.state.round <= last.maintainedRound + 1;
  const link = (contact: MindReadingContact | "resisted", retry: boolean): MindSnapshot => ({
    kind: "mind", contact, retry, rank, lastTargetTurn, maintainedRound: current.state.round,
  });
  if (command.kind === "maintain-mind-reading") {
    if (!last || !maintained || lastTargetTurn > last.lastTargetTurn)
      throw new Error("O contato não está ativo ou ainda exige a Vontade do alvo.");
    const state = last.maintainedRound === current.state.round ? current.state :
      consumeEncounterAction(current.state, command.actorId, "free", current.session, undefined, "mental").encounter;
    return { state, session: current.session, receipt: receipt({ kind: "mind-reading", contact: last.contact }),
      challenge: { ...last, maintainedRound: current.state.round } };
  }
  if (command.kind === "settle-mind-reading") {
    if (!last || !maintained || lastTargetTurn <= last.lastTargetTurn)
      throw new Error("Ainda não há uma nova resistência ao fim do turno do alvo.");
    const contact = canEndMindReadingContact(rank, targetWill, roll()) ? "resisted" : last.contact;
    return { state: current.state, session: current.session, receipt: receipt({ kind: "mind-reading", contact }),
      challenge: { ...last, contact, lastTargetTurn } };
  }
  if (command.kind !== "read-mind") throw new Error("A opção de Leitura Mental não está disponível.");
  const sight = encounterSenses(profiles).find((row) => row.id === command.observedSenseId);
  const measured = sight && assessEncounterSensoryPath(current, effects, command.actorId, command.targetId, sight, command.path);
  if (!measured || measured.remote || !measured.lineOfEffect || measured.observation.state !== "pinpointed")
    throw new Error("Confirme um sentido preciso e linha de efeito. Leitura Mental remota exige adjudicação.");
  if (last && maintained && lastTargetTurn > last.lastTargetTurn)
    throw new Error("Resolva primeiro a resistência do último turno do alvo.");
  let session = current.session;
  if (last?.retry) {
    if (command.useExtraEffort !== true) throw new Error("Tentar novamente exige Esforço Extra.");
    session = applySessionEvent(session, {
      type: "use-extra-effort", benefit: "mind-reading-retry", participantId: command.actorId,
      turnKey: `${current.state.round}:${command.actorId}`,
    }).state;
  }
  const state = consumeEncounterAction(current.state, command.actorId, "standard", session, undefined, "mental").encounter;
  const opposed = resolveMindReadingAttempt({
    rank, targetWill, perception: measured.observation, lineOfEffect: measured.lineOfEffect,
    previousRetryRequiresExtraEffort: !!last?.retry, retryEffortSpent: command.useExtraEffort === true && !!last?.retry,
  }, roll);
  if (opposed.kind === "blocked") throw new Error("Não foi possível iniciar a Leitura Mental.");
  const contact = opposed.kind === "resisted" ? "resisted" : opposed.contact;
  return { state, session, receipt: receipt({ kind: "mind-reading", contact }),
    challenge: link(contact, opposed.kind === "resisted" && opposed.retryRequiresExtraEffort) };
}
