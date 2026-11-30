import type { CharacterDocument } from "@/lib/types/character";
import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { consumeEncounterAction } from "@/modules/combat-actions/domain/consume-encounter-action";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { checkCommunicationLink, comprehendsLanguage } from "@/modules/encounter-state/domain/sensory-communication";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { readEncounterSensoryProfile, type SensoryEffectId } from "@/modules/power-uses/domain/encounter-sensory-profile";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { INCAPACITATING_CONDITION_IDS } from "@/modules/session-state/domain/condition-implications";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import type { SensoryEncounterCommand } from "./sensory-encounter-command";
import { buildPrivateSensoryReceipt, type PrivateSensoryReceipt } from "./sensory-private-receipt";

type ContactCommand = Extract<SensoryEncounterCommand, { kind: "communicate" | "interpret" }>;
type SensoryEncounter = EncounterDocument & { session: NonNullable<EncounterDocument["session"]> };

function boundCharacter(current: SensoryEncounter, id: string, sheet?: CharacterDocument) {
  const row = Object.hasOwn(current.state.participants, id) ? current.state.participants[id] : undefined;
  if (!sheet || !row || row.kind === "object" || row.characterId !== sheet.id ||
      getEncounterParticipantUserId(row) !== sheet.userId ||
      current.session.participants[id]?.kind !== "character" ||
      (sheet.userId !== current.adminId && !current.participantUserIds.includes(sheet.userId)))
    throw new Error("A ação sensorial exige a ficha vinculada.");
  return row;
}

export function availableSensoryProfiles(current: SensoryEncounter, participantId: string, character: CharacterDocument) {
  boundCharacter(current, participantId, character);
  return character.powers.flatMap((power) => {
    if (character.powers.filter((row) => row.id === power.id).length !== 1 ||
        !isEncounterDevicePowerAvailable(current.state, current.session, participantId, power.id) ||
        hasSuppressedActivePower(current.state.nullifySuppressions, participantId, power.id)) return [];
    const reviewed = readEncounterSensoryProfile(power);
    return reviewed ? [reviewed] : [];
  });
}

export interface EncounterSensoryOptions {
  actorId: string;
  encounterVersion: number;
  powers: readonly { powerId: string; name: string; effect: SensoryEffectId; rank: number; senseId?: string }[];
}

export function selectEncounterSensoryOptions(
  current: SensoryEncounter, actorId: string, character: CharacterDocument,
): EncounterSensoryOptions {
  return {
    actorId, encounterVersion: current.version,
    powers: availableSensoryProfiles(current, actorId, character)
      .map((profile) => ({ powerId: profile.powerId, effect: profile.effect, rank: profile.rank,
        ...(profile.effect === "sentidos" ? { senseId: profile.sense.id } : {}),
        name: character.powers.find((power) => power.id === profile.powerId)?.name ?? profile.effect })),
  };
}

const unaware = new Set<string>([...INCAPACITATING_CONDITION_IDS, "unaware", "inconsciente", "unconscious", "adormecido", "asleep"]);

function canReceiveSignal(current: SensoryEncounter, targetId: string) {
  return !current.session.participants[targetId].conditions.some(({ conditionId }) => unaware.has(conditionId));
}

/** Application engine for the GM-adjudicated point-to-point and comprehension cases.
 * Admission, transaction writes, recipient filtering and archival are caller duties.
 */
export function executeSensoryContact(
  current: SensoryEncounter, command: ContactCommand, actor: CharacterDocument, recipient?: CharacterDocument,
): { state: EncounterDocument["state"]; receipt: PrivateSensoryReceipt } {
  assertEncounterMutationAllowed(current.state);
  if (current.status !== "active" || !current.state.started || current.version !== command.expectedVersion)
    throw new Error("O encontro mudou. Confira a ação sensorial novamente.");
  const caster = boundCharacter(current, command.actorId, actor);
  const powers = availableSensoryProfiles(current, command.actorId, actor);
  const selected = powers.find(({ powerId }) => powerId === command.powerId);
  const version = current.version + 1;
  if (command.kind === "interpret") {
    if (selected?.effect !== "compreender")
      throw new Error("A ficha não tem essa opção de Compreender disponível.");
    const interpretable = comprehendsLanguage({
      rank: selected.languageRank, option: selected.language, direction: command.languageDirection,
      subjectHasLanguage: command.subjectHasLanguage,
    });
    return {
      state: current.state,
      receipt: buildPrivateSensoryReceipt(current, version, command.actorId, undefined, { kind: "comprehend", interpretable }),
    };
  }

  if (selected?.effect !== "comunicacao" || !recipient)
    throw new Error("A ficha não tem essa Comunicação disponível.");
  const target = boundCharacter(current, command.targetId, recipient);
  const targetPowers = availableSensoryProfiles(current, command.targetId, recipient);
  const receiverMediums = targetPowers.flatMap((profile) => {
    if (profile.effect === "sentidos" && profile.sense.id === "radio-reception") return ["radio" as const];
    if (profile.effect === "comunicacao") return [profile.senseType];
    return [];
  });
  const understoodByReceiver = targetPowers.some((profile) =>
    profile.effect === "compreender" && comprehendsLanguage({ rank: profile.languageRank,
      option: profile.language, direction: "understanding", subjectHasLanguage: true }));
  const universalSpeech = powers.some((profile) => profile.effect === "compreender" &&
    profile.language === "universal-language-speech");
  const rank = selected.rank;
  if (rank !== 1 && rank !== 2 && rank !== 3 && rank !== 4 && rank !== 5)
    throw new Error("Graduação de Comunicação indisponível.");
  const canReceive = canReceiveSignal(current, command.targetId);
  const link = checkCommunicationLink({
    rank, senderOrigin: caster.position, recipientOrigin: target.position, medium: selected.senseType,
    receiverMediums, channel: command.channel, confirmedScope: command.scale, recipientConscious: canReceive,
    recipientAccepts: command.accepts && canReceive, sameLanguageOrComprehend: command.sharedLanguage ||
      understoodByReceiver || universalSpeech,
  });
  if (link !== "eligible")
    throw new Error(link === "blocked" ? "A conexão não foi estabelecida." : "Confirme alcance e meio antes de enviar.");
  const state = consumeEncounterAction(current.state, command.actorId, "free", current.session, undefined,
    selected.senseType === "mental" ? "mental" : "physical").encounter;
  return {
    state, receipt: buildPrivateSensoryReceipt(current, version, command.actorId, command.targetId,
      { kind: "communication", text: command.message }),
  };
}
