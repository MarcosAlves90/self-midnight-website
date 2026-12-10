import { projectEncounterPowerOptions } from "./project-encounter-power-options";
import { getGeneralAttackAdvantage } from "@/modules/advantages/domain/combat-advantage-profile";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
import { projectCharacterToughness } from "@/modules/character-defense";
import { consumeEncounterAction } from "@/modules/combat-actions/domain/consume-encounter-action";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { getSheetAttackSpecialty } from "@/modules/powers/domain/sheet-attack-profile";
import { evaluatePowerEffectLimit } from "@/modules/powers/domain/power-validation";
import { countModifierApplications, getPowerEffectProfile } from "@/modules/powers";
import { equalEnhancedTraitAllocation, readBasicEnhancedTraitSource } from "@/modules/power-uses/domain/enhanced-trait-profile";
import { type ActiveEnhancedTraitSource, canSustainEnhancedTrait, getEnhancedTraitRank, reconcileSessionEnhancedTraits, setEnhancedTraitSources } from "@/modules/power-uses/domain/enhanced-trait-session";
import { getSessionPersonalSizeProjection, setPersonalSizeSnapshot } from "@/modules/power-uses/domain/personal-size-session";
import type { SessionState } from "@/modules/session-state";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";
import { unarmedSkill } from "./execute-unarmed-disarm";

export interface EnhancedTraitCommand {
  type: "manage-enhanced-trait";
  participantId: string;
  powerId: string;
  operation: "activate" | "maintain" | "end";
  expectedVersion: number;
}

type PowerLevelCheck = { total: number; limit: number; message: string; affectedOnly?: true };

function powerLevelChecks(character: CharacterDocument, planned: SessionState, participantId: string): PowerLevelCheck[] {
  const powerLevel = character.status.powerLevel;
  const cap = powerLevel * 2;
  if (!Number.isSafeInteger(powerLevel) || powerLevel < 1 || !Number.isSafeInteger(cap))
    throw new Error("A ficha não fornece valores confiáveis para os limites de NP.");
  const neutral = { ...planned, fortuneScene: undefined, participants: {
    ...planned.participants, [participantId]: { ...planned.participants[participantId], conditions: [], temporaryModifiers: [],
      weakenedTraits: [], attackTradeoffStance: undefined, recoverDefenseGuard: undefined },
  } };
  // Armor already independently checks the cap before being applied. Omitting
  // its conditional fallback keeps the purchased-defense cap affine.
  const defense = projectCharacterToughness({ ...character, powerLevel: undefined, participantId, session: neutral });
  const defenseMessage = "O efeito excede um par de defesas permitido pelo Nível de Poder.";
  const checks: PowerLevelCheck[] = [
    { total: defense.defenses.esquiva.total + defense.total, limit: cap, message: defenseMessage },
    { total: defense.defenses.aparar.total + defense.total, limit: cap, message: defenseMessage },
    { total: defense.defenses.fortitude.total + defense.defenses.vontade.total, limit: cap, message: defenseMessage },
  ];
  const rank = (key: "LUT" | "DES" | "FOR") => {
    const base = character.attributes.find(({ id }) => id === key)?.value;
    if (base === undefined || !Number.isSafeInteger(base)) throw new Error("A ficha não informa a habilidade usada para o limite de NP.");
    return base + getEnhancedTraitRank(neutral, participantId, "ability", key);
  };
  const size = getSessionPersonalSizeProjection(neutral, participantId);
  const attack = rank("LUT") + unarmedSkill(character, undefined, participantId) +
    (getGeneralAttackAdvantage(character.advantages, "close")?.value ?? 0);
  const unarmedMessage = "O aumento excede o Nível de Poder do ataque desarmado.";
  // attack + max(0, strength) <= cap iff both affine checks pass.
  checks.push({ total: attack, limit: cap, message: unarmedMessage },
    { total: attack + rank("FOR") + (size?.strength ?? 0), limit: cap, message: unarmedMessage });
  for (const power of character.powers) {
    for (const effect of power.effects) {
      const profile = getPowerEffectProfile(power, effect.id);
      if (profile.range !== "perto" && profile.range !== "distancia") continue;
      const limit = evaluatePowerEffectLimit(power, effect.id, profile.range, profile.rank, powerLevel);
      if (limit.status !== "not-evaluable" || limit.reason !== "attack-profile") continue;
      const specialty = getSheetAttackSpecialty(character, power, effect.id, profile.range);
      const enhancedSkill = specialty ? getEnhancedTraitRank(neutral, participantId, "skill", specialty.id) : 0;
      const accurate = countModifierApplications(power.modifiers, effect.id, "acurado") * 2;
      const general = getGeneralAttackAdvantage(character.advantages, profile.range === "perto" ? "close" : "ranged");
      checks.push({ total: rank(profile.range === "perto" ? "LUT" : "DES") + profile.rank + accurate +
        (general?.value ?? 0) + (specialty?.value ?? 0) + enhancedSkill, limit: cap, affectedOnly: true,
        message: "O aumento excede o Nível de Poder de um ataque direto da ficha." });
    }
  }
  const skills = [...character.skills.filter((skill) => skill.isTemplate !== true),
    ...INITIAL_SKILLS.filter((skill) => !character.skills.some((bought) => bought.id === skill.id))];
  for (const { id, attribute, ...rest } of skills) {
    const total = getCharacterSkillCheckModifiers({ skill: { id, attribute, ...rest, onlyTrained: false },
      attributes: character.attributes, session: neutral, participantId }).reduce((sum, { value }) => sum + value, 0);
    checks.push({ total, limit: powerLevel + 10, affectedOnly: true, message: "O aumento excede o Nível de Poder de uma perícia." });
  }
  return checks;
}

/** For an affine cap the maximum over all subsets is attained by keeping
 * each whole source with a positive net contribution to that cap. No linked
 * reduction is detached from its own increase. Evaluate with and without
 * personal size, which is one other independently maintained effect.
 */
export function planStableTraitSources(encounter: EncounterState, session: SessionState,
  participantId: string, character: CharacterDocument, sources: readonly ActiveEnhancedTraitSource[]) {
  const planned = setEnhancedTraitSources(session, participantId, sources);
  const sheet = projectEncounterPowerOptions(encounter, planned, participantId, character);
  const hasSize = getSessionPersonalSizeProjection(session, participantId) !== undefined;
  for (const base of [session, ...(hasSize ? [setPersonalSizeSnapshot(session, participantId, undefined)] : [])]) {
    const empty = powerLevelChecks(sheet, setEnhancedTraitSources(base, participantId, []), participantId);
    const wholeSources = sources.map((source) =>
      powerLevelChecks(sheet, setEnhancedTraitSources(base, participantId, [source]), participantId));
    for (const [index, { total, limit, message, affectedOnly }] of empty.entries()) {
      const changes = wholeSources.map((checks) => checks[index].total - total);
      if (affectedOnly && changes.every((change) => change <= 0)) continue;
      const actual = changes.reduce((sum, change) => sum + change, total);
      const maximum = changes.reduce((sum, change) => sum + Math.max(0, change), total);
      if (!Number.isSafeInteger(maximum)) throw new Error("A ficha não fornece valores confiáveis para os limites de NP.");
      if (actual > limit && base === session) throw new Error(message);
      if (maximum > limit) throw new Error("O aumento excederia o Nível de Poder se outra redução temporária terminasse.");
    }
  }
  return planned;
}

export function pruneUnstableTraitSources(
  encounter: EncounterState, session: SessionState, participantId: string, character: CharacterDocument,
): SessionState {
  const sources = session.participants[participantId]?.activeEnhancedTraits ?? [];
  if (!sources.length) return session;
  try {
    planStableTraitSources(encounter, session, participantId, character, sources);
    return session;
  } catch {
    const legal: ActiveEnhancedTraitSource[] = [];
    for (const candidate of sources) {
      try {
        planStableTraitSources(encounter, session, participantId, character, [...legal, candidate]);
        legal.push(candidate);
      } catch {
        // A stale source cannot stay active at these purchased values.
      }
    }
    return setEnhancedTraitSources(session, participantId, legal);
  }
}

export function executeEnhancedTrait(
  encounter: EncounterState, session: SessionState, version: number, command: EnhancedTraitCommand, character: CharacterDocument,
): { encounter: EncounterState; session: SessionState } {
  assertEncounterMutationAllowed(encounter);
  if (version !== command.expectedVersion || !Number.isSafeInteger(version) || version < 1)
    throw new Error("O encontro mudou. Confira o poder novamente.");
  const { participantId, powerId, operation } = command;
  const actor = Object.hasOwn(encounter.participants, participantId) ? encounter.participants[participantId] : undefined;
  if (!encounter.started || encounter.activeParticipantId !== participantId || actor?.kind === "object" ||
      actor?.characterId !== character.id || getEncounterParticipantUserId(actor) !== character.userId ||
      session.participants[participantId]?.kind !== "character")
    throw new Error("Característica Aumentada exige a ficha vinculada no próprio turno.");
  if (operation !== "activate" && operation !== "maintain" && operation !== "end")
    throw new Error("Operação de Característica Aumentada inválida.");

  const current = reconcileSessionEnhancedTraits(session, { currentRound: encounter.round, suppressions: encounter.nullifySuppressions });
  const row = current.participants[participantId];
  const effects = row.activeEnhancedTraits ?? [];
  const saved = effects.find((effect) => effect.powerId === powerId);
  const spend = (next: SessionState) => ({
    encounter: consumeEncounterAction(encounter, participantId, "free", current, undefined, "physical").encounter,
    session: next,
  });
  if (operation === "end") {
    if (!saved) throw new Error("A Característica Aumentada não está ativa.");
    const remaining = effects.filter((effect) => effect !== saved);
    return spend(pruneUnstableTraitSources(encounter, setEnhancedTraitSources(current, participantId, remaining), participantId, character));
  }

  const powers = character.powers.filter(({ id }) => id === powerId);
  const source = powers.length === 1 ? readBasicEnhancedTraitSource(powers[0]) : undefined;
  if (!source || !canSustainEnhancedTrait(current, participantId, powerId, encounter.nullifySuppressions))
    throw new Error("A fonte de Característica Aumentada não está disponível.");
  const kindOf = (entry: typeof source.additions[number]) => source.kind === "mixed" ? entry.kind : source.kind;
  if (source.additions.some((entry) => kindOf(entry) === "ability" &&
      row.absentAbilities?.some((ability) => ability === entry.traitId)))
    throw new Error("Este perfil não restaura uma habilidade ausente.");
  const size = getSessionPersonalSizeProjection(current, participantId);
  if (size && source.additions.some((entry) => {
      const { traitId } = entry;
      const kind = kindOf(entry);
      return (kind === "ability" &&
      ((traitId === "FOR" && size.strength !== 0) || (traitId === "VIG" && size.stamina !== 0))) ||
      (kind === "defense" && ((traitId === "ESQUIVA" && size.dodge !== 0) || (traitId === "APARAR" && size.parry !== 0))) ||
      (kind === "skill" && ((traitId === "FURTIVIDADE" && size.stealth !== 0) || (traitId === "INTIMIDACAO" && size.intimidation !== 0)));
  }))
    throw new Error("Esse traço já está sob um efeito de tamanho.");
  if (operation === "activate" && saved) throw new Error("A Característica Aumentada já está ativa.");
  if (operation === "maintain" && (!saved || !equalEnhancedTraitAllocation(saved, source)))
    throw new Error("A fonte ativa mudou ou não foi mantida.");
  for (const change of source.additions) {
    if (change.rank >= 0) continue;
    if (kindOf(change) === "ability" &&
        (character.attributes.find(({ id }) => id === change.traitId)?.value ?? -5) + change.rank < -5)
      throw new Error("Esta redução deixaria uma habilidade ausente. Combine a aplicação com o mestre.");
    if (kindOf(change) === "skill" &&
        (character.skills.find(({ id }) => id === change.traitId)?.value ?? 0) + change.rank < 0)
      throw new Error("A ficha não tem graduações suficientes na perícia reduzida.");
  }
  const planned = planStableTraitSources(encounter, current, participantId, character, [
    ...effects.filter((effect) => effect !== saved), { ...source, maintainedRound: encounter.round },
  ]);
  return operation === "maintain" && saved?.maintainedRound === encounter.round
    ? { encounter, session: current } : spend(planned);
}
