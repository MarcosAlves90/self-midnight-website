import { planStableTraitSources, pruneUnstableTraitSources } from "./execute-enhanced-trait";
import { getEnhancedTraitRank } from "@/modules/power-uses/domain/enhanced-trait-session";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";
import { unarmedSkill } from "./execute-unarmed-disarm";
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
    actor.kind === "object" || actor.ridingVehicleParticipantId ||
    (actor.vehicleAssetId && actor.vehicleControlMode !== "remote") || actor.characterId !== character.id ||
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
    return { encounter: spent.encounter, session: pruneUnstableTraitSources(encounter, setPersonalSizeSnapshot(current, participantId, undefined), participantId, character) };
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
  const size = resolvePersonalSizeProjection({ ...source, normalSizeRank, constructWithoutStamina: row.noStamina === true });
  if ((size.strength !== 0 && getEnhancedTraitRank(current, participantId, "ability", "FOR")) ||
      (size.stamina !== 0 && getEnhancedTraitRank(current, participantId, "ability", "VIG")) ||
      (size.dodge !== 0 && getEnhancedTraitRank(current, participantId, "defense", "ESQUIVA")) ||
      (size.parry !== 0 && getEnhancedTraitRank(current, participantId, "defense", "APARAR")) ||
      (size.stealth !== 0 && getEnhancedTraitRank(current, participantId, "skill", "FURTIVIDADE")) ||
      (size.intimidation !== 0 && getEnhancedTraitRank(current, participantId, "skill", "INTIMIDACAO")))
    throw new Error("Esse traço já está sob uma Característica Aumentada.");
  const snapshot = clonePersonalSizeSnapshot({ ...source, maintainedRound: encounter.round, normalSizeRank })!;
  const planned = setPersonalSizeSnapshot(current, participantId, snapshot);
  if (row.activeEnhancedTraits?.length)
    planStableTraitSources(encounter, planned, participantId, character, row.activeEnhancedTraits);

  // PL is based on the effective purchased pairs, not a current vulnerable,
  // weakened or attacking stance that would hide a persistent over-cap build.
  const neutral = { ...planned, fortuneScene: undefined, participants: { ...planned.participants, [participantId]: {
    ...planned.participants[participantId], conditions: [], temporaryModifiers: [],
    weakenedTraits: [], attackTradeoffStance: undefined,
  } } };
  const resistance = projectCharacterToughness({ ...character, powerLevel: character.status.powerLevel,
    participantId, session: neutral });
  assertPersonalDefenseProjectionFitsPowerLevel(character.status.powerLevel, {
    dodge: resistance.defenses.esquiva.total, parry: resistance.defenses.aparar.total,
    fortitude: resistance.defenses.fortitude.total, will: resistance.defenses.vontade.total, toughness: resistance.total,
  });

  const strength = character.attributes.find(({ id }) => id === "FOR")?.value;
  const fighting = character.attributes.find(({ id }) => id === "LUT")?.value;
  if (strength === undefined || fighting === undefined || !Number.isSafeInteger(strength) || !Number.isSafeInteger(fighting) ||
      strength + size.strength + fighting + getEnhancedTraitRank(neutral, participantId, "ability", "LUT") + unarmedSkill(character, undefined, participantId) > character.status.powerLevel * 2)
    throw new Error("O Dano de Força e o ataque desarmado ultrapassam o Nível de Poder.");
  for (const id of ["ATLETISMO", "FURTIVIDADE", "INTIMIDACAO"] as const) {
    const skill = character.skills.find((row) => row.id === id) ?? INITIAL_SKILLS.find((row) => row.id === id);
    if (!skill) continue;
    const bonus = getCharacterSkillCheckModifiers({ skill, attributes: character.attributes, session: neutral, participantId })
      .reduce((total, { value }) => total + value, 0);
    if (bonus > character.status.powerLevel + 10) throw new Error("O efeito excede o limite de perícia do Nível de Poder.");
  }

  if (operation === "maintain" && saved?.maintainedRound === encounter.round && saved.normalSizeRank === normalSizeRank)
    return { encounter, session: current };
  const spent = consumeEncounterAction(encounter, participantId, "free", current, undefined, "physical");
  return { encounter: spent.encounter, session: planned };
}
