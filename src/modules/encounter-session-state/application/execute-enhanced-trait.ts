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
import { assertPersonalDefenseProjectionFitsPowerLevel } from "@/modules/power-uses/domain/personal-size-profile";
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

/** The activation gate uses purchased ratings and the proposed session, not
 * circumstantial reductions or a client-provided total. */
function validatePowerLevel(
  character: CharacterDocument, planned: SessionState, participantId: string,
) {
  const powerLevel = character.status.powerLevel;
  const neutralized = (session: SessionState): SessionState => ({ ...session, fortuneScene: undefined, participants: {
    ...session.participants, [participantId]: { ...session.participants[participantId], conditions: [], temporaryModifiers: [],
      weakenedTraits: [], attackTradeoffStance: undefined },
  } });
  const neutral = neutralized(planned);
  const resistance = projectCharacterToughness({ ...character, powerLevel, participantId, session: neutral });
  assertPersonalDefenseProjectionFitsPowerLevel(powerLevel, {
    dodge: resistance.defenses.esquiva.total, parry: resistance.defenses.aparar.total,
    fortitude: resistance.defenses.fortitude.total, will: resistance.defenses.vontade.total, toughness: resistance.total,
  });
  const rank = (key: "LUT" | "DES" | "FOR") => {
    const base = character.attributes.find(({ id }) => id === key)?.value;
    if (base === undefined || !Number.isSafeInteger(base)) throw new Error("A ficha não informa a habilidade usada para o limite de NP.");
    return base + getEnhancedTraitRank(neutral, participantId, "ability", key);
  };
  const size = getSessionPersonalSizeProjection(neutral, participantId);
  if (rank("LUT") + Math.max(0, rank("FOR") + (size?.strength ?? 0)) +
      unarmedSkill(character, undefined, participantId) + (getGeneralAttackAdvantage(character.advantages, "close")?.value ?? 0) > 2 * powerLevel)
    throw new Error("O aumento excede o Nível de Poder do ataque desarmado.");
  for (const power of character.powers) {
    for (const effect of power.effects) {

      const profile = getPowerEffectProfile(power, effect.id);
      if (profile.range !== "perto" && profile.range !== "distancia") continue;
      const limit = evaluatePowerEffectLimit(power, effect.id, profile.range, profile.rank, powerLevel);
      if (limit.status !== "not-evaluable" || limit.reason !== "attack-profile") continue;
      const ability = profile.range === "perto" ? "LUT" : "DES";
      const specialty = getSheetAttackSpecialty(character, power, effect.id, profile.range);
      const enhancedSkill = specialty ? getEnhancedTraitRank(neutral, participantId, "skill", specialty.id) : 0;
      if (getEnhancedTraitRank(neutral, participantId, "ability", ability) === 0 && enhancedSkill === 0) continue;
      const accurate = countModifierApplications(power.modifiers, effect.id, "acurado") * 2;
      const general = getGeneralAttackAdvantage(character.advantages, profile.range === "perto" ? "close" : "ranged");
      if (rank(ability) + profile.rank + accurate + (general?.value ?? 0) + (specialty?.value ?? 0) + enhancedSkill > 2 * powerLevel)
        throw new Error("O aumento excede o Nível de Poder de um ataque direto da ficha.");
    }
  }
  const skills = [...character.skills.filter((skill) => skill.isTemplate !== true),
    ...INITIAL_SKILLS.filter((skill) => !character.skills.some((bought) => bought.id === skill.id))];
  for (const { id, attribute, ...rest } of skills) {
    if (getEnhancedTraitRank(neutral, participantId, "skill", id) === 0 &&
      getEnhancedTraitRank(neutral, participantId, "ability", attribute) === 0) continue;
    const total = getCharacterSkillCheckModifiers({ skill: { id, attribute, ...rest, onlyTrained: false },
      attributes: character.attributes, session: neutral, participantId }).reduce((sum, { value }) => sum + value, 0);
    if (total > powerLevel + 10) throw new Error("O aumento excede o Nível de Poder de uma perícia.");
  }
}

/** Each complete source may end independently on a later turn or reload.
 * Every cap is monotone in its component traits. If a loss-bearing source
 * stays, keep its own linked loss but ignore every other optional loss.
 * If none stay, only the additive sources remain. Together these envelopes
 * dominate all subsets without testing an exponential number of subsets.
 */
export function planStableTraitSources(encounter: EncounterState, session: SessionState,
  participantId: string, character: CharacterDocument, sources: readonly ActiveEnhancedTraitSource[]) {
  const withSources = (base: SessionState, values: readonly ActiveEnhancedTraitSource[]) =>
    setEnhancedTraitSources(base, participantId, values);
  const validate = (state: SessionState) =>
    validatePowerLevel(projectEncounterPowerOptions(encounter, state, participantId, character), state, participantId);
  const planned = withSources(session, sources);
  validate(planned);
  const withLoss = sources.filter(({ additions }) => additions.some(({ rank }) => rank < 0));
  const hasSize = getSessionPersonalSizeProjection(session, participantId) !== undefined;
  const optionalSizeBase = hasSize ? setPersonalSizeSnapshot(session, participantId, undefined) : undefined;
  try {
    // Size may end independently too, including if its own penalties currently
    // offset an enhancement elsewhere on the sheet.
    if (optionalSizeBase) validate(withSources(optionalSizeBase, sources));
    if (withLoss.length && (sources.length > 1 || hasSize)) {
      const additive = sources.filter((source) => !withLoss.includes(source));
      for (const base of [session, ...(optionalSizeBase ? [optionalSizeBase] : [])]) {
        validate(withSources(base, additive));
        if (withLoss.length > 1) for (const keep of withLoss) {
          validate(withSources(base, sources.map((source) => source === keep || !withLoss.includes(source) ? source : {
            ...source, additions: source.additions.filter(({ rank }) => rank > 0),
          }).filter(({ additions }) => additions.length > 0)));
        }
      }
    }
  } catch {
    throw new Error("O aumento excederia o Nível de Poder se outra redução temporária terminasse.");
  }
  return planned;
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
    if (!remaining.length) return spend(setEnhancedTraitSources(current, participantId, []));
    let next: SessionState;
    try {
      next = planStableTraitSources(encounter, current, participantId, character, remaining);
    } catch {
      // Never keep a loss active to stabilize a different effect. Recover
      // stale snapshots or intervening sheet edits by retaining legal sources.
      const legal: ActiveEnhancedTraitSource[] = [];
      for (const candidate of remaining) {
        try {
          planStableTraitSources(encounter, current, participantId, character, [...legal, candidate]);
          legal.push(candidate);
        } catch {
          // A stale source cannot stay active at these purchased values.
        }
      }
      next = setEnhancedTraitSources(current, participantId, legal);
    }
    return spend(next);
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
