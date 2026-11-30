import type { CharacterDocument } from "@/lib/types/character";
import { projectCharacterToughness } from "@/modules/character-defense";
import { consumeEncounterAction } from "@/modules/combat-actions/domain/consume-encounter-action";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { getEffectiveCharacterSizeRank } from "@/modules/encounter-state/domain/character-size";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { clonePersonalSizeSnapshot, hasActivePersonalSizeSource, readBasicPersonalSizeSource } from "@/modules/power-uses/domain/maintained-personal-size";
import { canSustainPersonalSize, reconcileSessionPersonalSize, setPersonalSizeSnapshot } from "@/modules/power-uses/domain/personal-size-session";
import { assertPersonalDefenseProjectionFitsPowerLevel, resolvePersonalSizeProjection } from "@/modules/power-uses/domain/personal-size-profile";
import type { SessionState } from "@/modules/session-state";

export interface PersonalSizeCommand {
  type: "manage-personal-size";
  participantId: string;
  powerId: string;
  operation: "activate" | "maintain" | "end";
  expectedVersion: number;
}

/** Revalidate the exact source against the live sheet before changing session state. */
export function executePersonalSize(
  encounter: EncounterState, session: SessionState, version: number,
  command: PersonalSizeCommand, character: CharacterDocument,
): { encounter: EncounterState; session: SessionState } {
  assertEncounterMutationAllowed(encounter);
  if (version !== command.expectedVersion || !Number.isSafeInteger(version) || version < 1)
    throw new Error("O encontro mudou. Confira o poder novamente.");
  const { participantId, powerId, operation } = command;
  const actor = Object.hasOwn(encounter.participants, participantId) ? encounter.participants[participantId] : undefined;
  if (!encounter.started || encounter.activeParticipantId !== participantId || !actor?.characterId ||
    actor.kind === "object" || actor.characterId !== character.id ||
    getEncounterParticipantUserId(actor) !== character.userId ||
    session.participants[participantId]?.kind !== "character")
    throw new Error("O efeito de tamanho exige a ficha vinculada no próprio turno.");
  if (operation !== "activate" && operation !== "maintain" && operation !== "end")
    throw new Error("Operação de tamanho inválida.");

  const current = reconcileSessionPersonalSize(session, { currentRound: encounter.round, suppressions: encounter.nullifySuppressions });
  const row = current.participants[participantId];
  const saved = row.activePersonalSize;
  if (operation === "end") {
    if (!saved || saved.powerId !== powerId) throw new Error("O efeito de tamanho não está ativo.");
    const spent = consumeEncounterAction(encounter, participantId, "free", current, undefined, "physical");
    return { encounter: spent.encounter, session: setPersonalSizeSnapshot(current, participantId, undefined) };
  }

  const listed = character.powers.filter(({ id }) => id === powerId);
  const source = listed.length === 1 ? readBasicPersonalSizeSource(listed[0]) : undefined;
  if (!source || !canSustainPersonalSize(current, participantId, powerId, encounter.nullifySuppressions) ||
      row.absentAbilities?.includes("FOR"))
    throw new Error("A fonte verificável do efeito de tamanho não está disponível.");
  if (operation === "activate" && saved)
    throw new Error("Encerre o efeito de tamanho ativo antes de usar outro.");
  if (operation === "maintain" && (!hasActivePersonalSizeSource(saved, { currentRound: encounter.round, sourceReady: true }) ||
    saved.powerId !== source.powerId || saved.effect !== source.effect || saved.rank !== source.rank))
    throw new Error("A fonte ativa mudou ou não foi mantida.");

  const normalSizeRank = getEffectiveCharacterSizeRank(actor.sizeRank);
  resolvePersonalSizeProjection({ ...source, normalSizeRank, constructWithoutStamina: row.noStamina === true });
  const snapshot = clonePersonalSizeSnapshot({ ...source, maintainedRound: encounter.round, normalSizeRank })!;
  const planned = setPersonalSizeSnapshot(current, participantId, snapshot);

  // PL is based on the effective purchased pairs, not a current vulnerable,
  // weakened or attacking stance that would hide a persistent over-cap build.
  const neutral = { ...planned, participants: { ...planned.participants, [participantId]: {
    ...planned.participants[participantId], conditions: [], temporaryModifiers: [],
    weakenedTraits: [], attackTradeoffStance: undefined,
  } } };
  const resistance = projectCharacterToughness({ ...character, powerLevel: character.status.powerLevel,
    participantId, session: neutral });
  assertPersonalDefenseProjectionFitsPowerLevel(character.status.powerLevel, {
    dodge: resistance.defenses.esquiva.total, parry: resistance.defenses.aparar.total,
    fortitude: resistance.defenses.fortitude.total, will: resistance.defenses.vontade.total, toughness: resistance.total,
  });

  if (operation === "maintain" && saved?.maintainedRound === encounter.round && saved.normalSizeRank === normalSizeRank)
    return { encounter, session: current };
  const spent = consumeEncounterAction(encounter, participantId, "free", current, undefined, "physical");
  return { encounter: spent.encounter, session: planned };
}
