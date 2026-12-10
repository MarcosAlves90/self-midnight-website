import { getDefensePairLimitExcesses, projectCharacterToughness } from "@/modules/character-defense";
import { isUltimateEffortFocusSelection } from "@/modules/advantages/domain/fortune-advantage-profile";
import { diagnosePowerProfile, type PowerProfileDiagnostic } from "@/modules/powers/domain/diagnose-power-profile";
import { isImprovedCriticalAttack, isPreciseAttackFocusSelection } from "@/modules/advantages/domain/combat-advantage-profile";
import {
  getAdvantageDefinition,
  getAdditionalLanguageCapacity,
  getLanguageSelectionKey,
  isLanguageSelectionList,
  getAdvantageRankLimit,
  validateAdvantageDefinition,
} from "@/modules/advantages";
import {
  calculateEquipmentPointBreakdown,
  getCharacterAssetValidationViolations,
  type EquipmentPointBreakdown,
} from "@/modules/character-assets";
import {
  getPowerLimitEvaluations,
  getPowerReactionActionViolations,
  getPowerReactionTriggerViolations,
} from "@/modules/powers/domain/power-validation";
import { getSheetAttackProfileBonus } from "@/modules/powers/domain/sheet-attack-profile";
import type { Power } from "@/modules/powers/domain/types";
import { getConstructProfileViolations, getConstructBuybackRankViolations } from "@/modules/constructs";
import { calculatePowerPointBreakdown } from "./economy";
import { PrecisionOverflowError } from "@/lib/checked-arithmetic";
import type { CharacterBudgetInput, PowerPointBreakdown } from "./types";

export interface RuleViolation {
  code: string;
  path: string;
  severity: "error" | "warning" | "not-evaluable";
  message: string;
  actual?: number;
  limit?: number;
}

export interface CharacterBuildReport {
  budget: PowerPointBreakdown;
  equipmentBudget: EquipmentPointBreakdown;
  violations: RuleViolation[];
  /** Informational: does not change budgets, approval, or legacy data. */
  powerProfileDiagnostics: {
    powerId: string;
    findings: readonly PowerProfileDiagnostic[];
  }[];
}

type PartialBudgetInput = Partial<CharacterBudgetInput>;

const toNumber = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

const normalizeInput = (input: CharacterBudgetInput): CharacterBudgetInput => {
  const partial = input as PartialBudgetInput;

  return {
    powerLevel: toNumber(partial.powerLevel),
    extraPoints: toNumber(partial.extraPoints),
    awardedPowerPoints: toNumber(partial.awardedPowerPoints),
    constructProfile: partial.constructProfile,
    attributes: Array.isArray(partial.attributes) ? partial.attributes : [],
    defenses: {
      aparar: toNumber(partial.defenses?.aparar),
      esquiva: toNumber(partial.defenses?.esquiva),
      fortitude: toNumber(partial.defenses?.fortitude),
      resistencia: toNumber(partial.defenses?.resistencia),
      vontade: toNumber(partial.defenses?.vontade),
      ...("manualBonuses" in (partial.defenses ?? {}) ? { manualBonuses: partial.defenses?.manualBonuses } : {}),
    },
    skills: Array.isArray(partial.skills) ? partial.skills : [],
    advantages: Array.isArray(partial.advantages) ? partial.advantages : [],
    powers: Array.isArray(partial.powers) ? partial.powers : [],
    assets: Array.isArray(partial.assets) ? partial.assets : [],
  };
};

const makeViolation = (
  code: string,
  path: string,
  severity: RuleViolation["severity"],
  message: string,
  values: Pick<RuleViolation, "actual" | "limit"> = {},
): RuleViolation => ({ code, path, severity, message, ...values });

const validateBudget = (budget: PowerPointBreakdown): RuleViolation[] => {
  if (budget.remaining >= 0) return [];

  return [
    makeViolation(
      "budget.exceeded",
      "budget.remaining",
      "error",
      "Gastos excedem os pontos de poder disponíveis.",
      { actual: budget.remaining, limit: 0 },
    ),
  ];
};

const validateIncompleteInput = (
  input: CharacterBudgetInput,
): RuleViolation[] => {
  const partial = input as PartialBudgetInput;
  const violations: RuleViolation[] = [];

  if (!partial.defenses) {
    violations.push(
      makeViolation(
        "input.incomplete",
        "defenses",
        "not-evaluable",
        "Defesas ausentes impedem a avaliação completa da ficha.",
      ),
    );
  }

  return violations;
};

// Deluxe Hero's Handbook, p. 138. Keep legacy notes and report capacity
// separately from the number of entries actually recorded.
const validateLanguageChoices = (
  advantage: CharacterBudgetInput["advantages"][number],
  index: number,
): RuleViolation[] => {
  const path = `advantages[${index}].additionalLanguages`;
  const { additionalLanguages: selections = [] } = advantage;
  if (!isLanguageSelectionList(selections)) {
    return [
      makeViolation(
        "advantage.languages-invalid",
        path,
        "error",
        "Informe uma lista de nomes de idiomas não vazios.",
      ),
    ];
  }

  const violations: RuleViolation[] = [];
  const limit = getAdditionalLanguageCapacity(advantage.ranks);
  const distinct = new Set(selections.map(getLanguageSelectionKey)).size;
  if (selections.length > distinct) {
    violations.push(
      makeViolation(
        "advantage.languages-duplicate",
        path,
        "error",
        "Cada idioma adicional deve aparecer apenas uma vez.",
      ),
    );
  }
  if (selections.length > limit) {
    violations.push(
      makeViolation(
        "advantage.languages-excess",
        path,
        "error",
        "A quantidade de idiomas adicionais excede a capacidade desta graduação.",
        { actual: selections.length, limit },
      ),
    );
  }
  if (distinct < limit) {
    violations.push(
      makeViolation(
        "advantage.languages-incomplete",
        path,
        "not-evaluable",
        "Nem todos os idiomas adicionais foram registrados.",
        { actual: distinct, ...(Number.isFinite(limit) ? { limit } : {}) },
      ),
    );
  }
  return violations;
};

// Deluxe Hero's Handbook, pp. 131 and 140: each purchase selects a different
// skill. This reports incomplete/stale choices; it never rewrites the sheet.
const validateSkillMasteryChoices = (
  input: CharacterBudgetInput,
  mastery: CharacterBudgetInput["advantages"][number],
  index: number,
): RuleViolation[] => {
  const path = `advantages[${index}].masteredSkillIds`;
  const raw = mastery.masteredSkillIds;
  if (raw !== undefined && !Array.isArray(raw)) {
    return [
      makeViolation(
        "advantage.skill-mastery-selection-unknown",
        path,
        "not-evaluable",
        "As escolhas de Maestria em Perícia não estão em um formato avaliável.",
      ),
    ];
  }
  const selections = raw ?? [];
  const validSkills = new Set(
    input.skills.flatMap((skill) =>
      !skill.isTemplate && typeof skill.id === "string" ? [skill.id] : [],
    ),
  );
  const seen = new Set<string>();
  const violations: RuleViolation[] = [];
  if (selections.length > mastery.ranks) {
    violations.push(
      makeViolation(
        "advantage.skill-mastery-excess",
        path,
        "error",
        "Cada grau de Maestria em Perícia permite somente uma escolha.",
        { actual: selections.length, limit: mastery.ranks },
      ),
    );
  }
  let filled = 0;
  for (const [slot, skillId] of selections.slice(0, mastery.ranks).entries()) {
    if (typeof skillId !== "string" || skillId.trim() === "") continue;
    filled++;
    const slotPath = `${path}[${slot}]`;
    if (seen.has(skillId)) {
      violations.push(
        makeViolation(
          "advantage.skill-mastery-duplicate",
          slotPath,
          "error",
          "Cada escolha de Maestria precisa ser uma perícia diferente.",
        ),
      );
    } else if (!validSkills.has(skillId)) {
      violations.push(
        makeViolation(
          "advantage.skill-mastery-selection-unknown",
          slotPath,
          "not-evaluable",
          "Não foi possível localizar a perícia escolhida na ficha atual.",
        ),
      );
    }
    seen.add(skillId);
  }
  if (filled < mastery.ranks) {
    violations.push(
      makeViolation(
        "advantage.skill-mastery-selection-missing",
        path,
        "not-evaluable",
        "Escolha uma perícia para cada grau de Maestria em Perícia.",
        { actual: filled, limit: mastery.ranks },
      ),
    );
  }
  return violations;
};

const validateAdvantages = (input: CharacterBudgetInput): RuleViolation[] => {
  const violations: RuleViolation[] = [];
  const firstByAdvantageId = new Map<string, number>();
  const criticalRanks = new Map<string, number>();

  input.advantages.forEach((advantage, index) => {
    const definition = getAdvantageDefinition(advantage.advantageId);
    const firstIndex = firstByAdvantageId.get(advantage.advantageId);
    if (firstIndex === undefined) {
      firstByAdvantageId.set(advantage.advantageId, index);
    } else if (advantage.advantageId !== "critico_aprimorado") {
      violations.push(
        makeViolation(
          "advantage.duplicate",
          `advantages[${index}].advantageId`,
          "error",
          `Vantagem duplicada; acumule os graus na primeira ocorrência em advantages[${firstIndex}].`,
        ),
      );
    }

    if (!definition) {
      violations.push(
        makeViolation(
          "advantage.unknown",
          `advantages[${index}].advantageId`,
          "warning",
          "Vantagem não encontrada no catálogo; a instância foi preservada para revisão e não entra no custo automático.",
        ),
      );
    }

    if (!Number.isInteger(advantage.ranks) || advantage.ranks < 1) {
      violations.push(
        makeViolation(
          "advantage.ranks-invalid",
          `advantages[${index}].ranks`,
          "error",
          "Vantagem deve ter pelo menos 1 grau inteiro.",
          { actual: advantage.ranks, limit: 1 },
        ),
      );
      return;
    }

    if (advantage.advantageId === "critico_aprimorado") {
      const attack = advantage.improvedCriticalAttack;
      const path = `advantages[${index}].improvedCriticalAttack`;
      if (
        !isImprovedCriticalAttack(attack) ||
        !input.powers.some(({ id, effects }) => id === attack.powerId &&
          effects.some((effect) => effect.id === attack.effectId && effect.category === "ataque"))
      ) {
        violations.push(makeViolation("advantage.critical-missing-attack", path, "not-evaluable",
          "Selecione o ataque específico para ampliar a faixa de crítico."));
      } else {
        const key = JSON.stringify([attack.powerId, attack.effectId]);
        const total = (criticalRanks.get(key) ?? 0) + advantage.ranks;
        criticalRanks.set(key, total);
        if (total > 4)
          violations.push(makeViolation("advantage.critical-attack-limit", path, "error",
            "Um mesmo ataque não pode ter mais de quatro graus de Crítico Aprimorado.",
            { actual: total, limit: 4 }));
      }
    }
    if (advantage.advantageId === "ataque_preciso") {
      const path = `advantages[${index}].preciseAttackFocuses`;
      if (!Array.isArray(advantage.preciseAttackFocuses) || advantage.preciseAttackFocuses.length < advantage.ranks) {
        violations.push(makeViolation("advantage.precise-missing-selection", path, "not-evaluable",
          "Selecione uma combinação distinta de alcance e penalidade por grau."));
      }
      if (advantage.preciseAttackFocuses !== undefined &&
          !isPreciseAttackFocusSelection(advantage.preciseAttackFocuses, advantage.ranks)) {
        violations.push(makeViolation("advantage.precise-invalid-selection", path, "error",
          "As combinações devem ser únicas e não exceder os graus adquiridos."));
      }
    }
    if (advantage.advantageId === "esforco_supremo") {
      const path = `advantages[${index}].ultimateEffortFocuses`;
      const selected = advantage.ultimateEffortFocuses;
      const skills = new Set(input.skills.filter((entry) => entry.isTemplate !== true).map(({ id }) => id).filter((id): id is string => typeof id === "string"));
      if (selected !== undefined && !isUltimateEffortFocusSelection(selected, advantage.ranks, skills)) {
        violations.push(makeViolation("advantage.ultimate-effort-invalid-focus", path, "error",
          "Cada teste de Esforço Supremo precisa ser distinto e fazer parte da ficha."));
      } else if (selected?.length !== advantage.ranks) {
        violations.push(makeViolation("advantage.ultimate-effort-missing-focus", path, "not-evaluable",
          "Selecione um teste distinto para cada grau de Esforço Supremo."));
      }
    }
    if (!definition) return;

    const definitionValidation = validateAdvantageDefinition(definition);
    if (!definitionValidation.valid) {
      violations.push(
        makeViolation(
          "advantage.definition-invalid",
          `advantages[${index}].advantageId`,
          "not-evaluable",
          `Definição de vantagem inválida: ${definitionValidation.reason}.`,
        ),
      );
      return;
    }

    if (!definition.ranked && advantage.ranks !== 1) {
      violations.push(
        makeViolation(
          "advantage.unranked-ranks",
          `advantages[${index}].ranks`,
          "error",
          "Vantagem não graduada deve ter exatamente 1 grau.",
          { actual: advantage.ranks, limit: 1 },
        ),
      );
    }

    if (advantage.advantageId === "maestria_em_pericia") {
      violations.push(...validateSkillMasteryChoices(input, advantage, index));
    }

    if (advantage.advantageId === "linguista") {
      violations.push(...validateLanguageChoices(advantage, index));
    }

    const rankLimit = getAdvantageRankLimit(definition, input.powerLevel);
    if (rankLimit !== undefined && advantage.ranks > rankLimit) {
      violations.push(
        makeViolation(
          "advantage.max-ranks",
          `advantages[${index}].ranks`,
          "error",
          "Graduação excede o máximo da vantagem.",
          { actual: advantage.ranks, limit: rankLimit },
        ),
      );
    }
  });

  return violations;
};

const validateSkills = (input: CharacterBudgetInput): RuleViolation[] => {
  const limit = input.powerLevel + 10;
  const abilities = new Map(input.attributes.map(({ id, value }) => [id, value]));

  return input.skills.flatMap((skill, index) => {
    if (skill.isTemplate) return [];

    // Handbook p. 25: an ability contributes even when the skill has no ranks.
    const ability = skill.attribute === undefined ? 0 : abilities.get(skill.attribute);
    const total = toNumber(ability) + toNumber(skill.value) + toNumber(skill.others);
    if (total <= limit) return [];

    return [
      makeViolation(
        "skill.limit",
        `skills[${index}]`,
        "error",
        "Perícia excede o teto de NP + 10.",
        { actual: total, limit },
      ),
    ];
  });
};

const validateDefensePairs = (input: CharacterBudgetInput): RuleViolation[] => {
  try {
    const projection = projectCharacterToughness(input);
    return getDefensePairLimitExcesses(projection, input.powerLevel).map(({ path, actual, limit }) =>
      makeViolation(
        "defense.pair-limit",
        path,
        "error",
        "Par de defesa excede o limite de 2x NP.",
        { actual, limit },
      ),
    );
  } catch {
    return [makeViolation(
      "defense.projection-not-evaluable",
      "defenses",
      "not-evaluable",
      "Não foi possível projetar todas as defesas a partir das características da ficha.",
    )];
  }
};

const validateManualToughness = (input: CharacterBudgetInput): RuleViolation[] =>
  input.defenses.resistencia > 0
    ? [makeViolation(
        "defense.manual-toughness-adjustment",
        "defenses.resistencia",
        "warning",
        "A ficha tem graduações de Resistência ajustadas manualmente. Pela regra padrão, a Resistência vem de Vigor, Proteção e Rolamento Defensivo.",
        { actual: input.defenses.resistencia },
      )]
    : [];

const getUnknownEffectOptionViolations = (
  power: Power,
  powerIndex: number,
): RuleViolation[] => {
  if (!power.effectOptions) return [];

  const effectIds = new Set(power.effects.map((effect) => effect.id));

  return Object.keys(power.effectOptions)
    .filter((effectId) => !effectIds.has(effectId))
    .map((effectId) =>
      makeViolation(
        "power.effect-option-unknown",
        `powers[${powerIndex}].effectOptions.${effectId}`,
        "not-evaluable",
        "Opções de efeito sem efeito correspondente foram preservadas para revisão.",
      ),
    );
};

const validatePowerLimits = (
  input: CharacterBudgetInput,
): {
  limits: RuleViolation[];
  configurations: RuleViolation[];
  notEvaluable: RuleViolation[];
} => {
  const limits: RuleViolation[] = [];
  const configurations: RuleViolation[] = [];
  const notEvaluable: RuleViolation[] = [];

  input.powers.forEach((power, powerIndex) => {
    getPowerLimitEvaluations(power, input.powerLevel, powerIndex,
      (member, effectId, range) => getSheetAttackProfileBonus(input, member, effectId, range),
    ).forEach(
      (evaluation) => {
        if (evaluation.status === "exceeded") {
          limits.push(
            makeViolation(
              "power.rank-limit",
              evaluation.path,
              "error",
              evaluation.attackTotal === undefined
                ? "Graduação de poder excede o limite calculável para o alcance efetivo."
                : `${power.name}: bônus de ataque + graduação do efeito excedem o limite de NP.`,
              { actual: evaluation.attackTotal ?? evaluation.rank, limit: evaluation.limit },
            ),
          );
        }

        if (evaluation.status === "not-evaluable") {
          notEvaluable.push(
            makeViolation(
              evaluation.reason === "attack-profile"
                ? "power.attack-profile-missing"
                : "power.effect-limit-not-evaluable",
              evaluation.path,
              "not-evaluable",
              evaluation.reason === "attack-profile"
                ? `${power.name}: em Poderes, abra o efeito ${evaluation.effectId} e selecione o perfil de ataque para conferir o limite de NP.`
                : evaluation.reason === "defense-profile"
                  ? "O limite de Deflexão depende da Resistência e do NP do personagem protegido."
                  : "Não foi possível avaliar o limite de NP sem identificar o efeito e seu modo de uso.",
            ),
          );
        }
      },
    );

    getPowerReactionActionViolations(power, powerIndex).forEach((violation) => {
      configurations.push(
        makeViolation(
          "power.reaction-action-invalid",
          violation.path,
          "error",
          "Extra Reaction só pode alterar uma ação padrão ou livre.",
        ),
      );
    });

    getPowerReactionTriggerViolations(power, powerIndex).forEach(
      (violation) => {
        configurations.push(
          makeViolation(
            "power.reaction-trigger-missing",
            violation.path,
            "error",
            "Efeito Reaction exige uma circunstância de gatilho configurada.",
          ),
        );
      },
    );

    notEvaluable.push(...getUnknownEffectOptionViolations(power, powerIndex));
  });

  return { limits, configurations, notEvaluable };
};

export function validateCharacterBuild(
  input: CharacterBudgetInput,
): CharacterBuildReport {
  const normalized = normalizeInput(input);
  let budget: PowerPointBreakdown;
  let budgetViolations: RuleViolation[] = [];
  let skipBudgetValidation = false;

  try {
    budget = calculatePowerPointBreakdown(normalized);
  } catch (error) {
    if (error instanceof PrecisionOverflowError) {
      budget = {
        initial: NaN,
        spentByCategory: {
          attributes: NaN,
          defenses: NaN,
          skills: NaN,
          advantages: NaN,
          powers: NaN,
        },
        totalSpent: NaN,
        remaining: NaN,
      };
      budgetViolations.push(
        makeViolation(
          "budget.precision-overflow",
          "budget",
          "not-evaluable",
          "Cálculo de orçamento excedeu a precisão numérica segura; valores indisponíveis.",
        ),
      );
      skipBudgetValidation = true;
    } else {
      throw error;
    }
  }
  const equipmentBudget = calculateEquipmentPointBreakdown(
    normalized.advantages,
    normalized.assets,
  );
  const powerViolations = validatePowerLimits(normalized);
  const assetViolations = getCharacterAssetValidationViolations(
    normalized.assets,
    new Set(normalized.powers.map((power) => power.id)),
  );
  const assetRuleViolations: RuleViolation[] = assetViolations.map(
    (violation) => ({
      code: violation.code,
      path: violation.path,
      severity: violation.severity,
      message: violation.message,
    }),
  );
  if (equipmentBudget.remaining < 0) {
    assetRuleViolations.unshift({
      code: "asset.equipment-budget.exceeded",
      path: "assets.equipmentBudget.remaining",
      severity: "error",
      message:
        "Equipamentos excedem os pontos concedidos pela vantagem Equipamento.",
      actual: equipmentBudget.remaining,
      limit: 0,
    });
  }

  return {
    budget,
    equipmentBudget,
    powerProfileDiagnostics: normalized.powers.map((power) => ({
      powerId: power.id,
      findings: diagnosePowerProfile(power, normalized.powerLevel),
    })),
    violations: [
      ...(skipBudgetValidation ? [] : validateBudget(budget)),
      ...budgetViolations,
      ...(normalized.constructProfile ? [
        ...getConstructProfileViolations(normalized.constructProfile),
        ...getConstructBuybackRankViolations(normalized.constructProfile, normalized.attributes),
      ] : []),
      ...validateAdvantages(normalized),
      ...validateSkills(normalized),
      ...validateDefensePairs(normalized),
      ...validateManualToughness(normalized),
      ...powerViolations.limits,
      ...powerViolations.configurations,
      ...validateIncompleteInput(input),
      ...powerViolations.notEvaluable,
      ...assetRuleViolations,
    ],
  };
}
