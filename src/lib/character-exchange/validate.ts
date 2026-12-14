import { withoutUntrustedAppearance } from "@/modules/character-card-appearance/domain/appearance-storage-field";
import { isDefenseManualBonuses } from "@/modules/character-defense/domain/manual-bonuses";
import { FASCINATE_SKILLS, isFascinateFocusSelection } from "@/modules/advantages/domain/fascinate-focus";
import { parseFavoredEnvironmentFocus } from "@/modules/advantages/domain/favored-environment";
import { parseFavoredFoeFocus } from "@/modules/advantages/domain/favored-foe";
import { isBenefitSelection } from "@/modules/advantages/domain/benefit-profile";
import { isAfflictionContextualNature } from "@/modules/advantages/domain/affliction-advantage-context";
import { isSecondChanceFocusSelection } from "@/modules/advantages/domain/second-chance";
import { isDazeFocusSelection } from "@/modules/advantages/domain/daze-focus";
import { isUltimateEffortFocusSelection } from "@/modules/advantages/domain/fortune-advantage-profile";
import { isImprovedCriticalAttack, isPreciseAttackFocusSelection } from "@/modules/advantages/domain/combat-advantage-profile";
import { isLanguageSelectionList } from "@/modules/advantages";
import { serializeOpaqueExtensions } from "./opaque-extensions";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { Attribute, Skill } from "@/lib/types/character";
import type { Power } from "@/modules/powers/domain/types";
import { getAdvantageDefinition } from "@/modules/advantages";
import { getCharacterAssetOperationalProfileViolations } from "@/modules/character-assets";
import { getConstructBuybackRankViolations, getConstructProfileViolations } from "@/modules/constructs";
import { checkedAdd, PrecisionOverflowError } from "@/lib/checked-arithmetic";
import { calculatePowerPointBreakdown } from "@/modules/character-build/domain/economy";
import type {
  CharacterImportFields,
  CharacterImportPlan,
  CharacterPack,
  PortableCharacter,
} from "./types";

export interface CharacterPackError {
  path: string;
  message: string;
}

export type CharacterPackValidationResult =
  | { ok: true; pack: CharacterPack }
  | { ok: false; errors: CharacterPackError[] };

type JsonObject = Record<string, unknown>;
const MAX_VALUE = 9999;
const DEFENSE_KEYS = [
  "aparar",
  "esquiva",
  "fortitude",
  "resistencia",
  "vontade",
] as const;
const IDENTITY_STRING_KEYS = [
  "name",
  "heroName",
  "alternateIdentity",
  "gender",
  "age",
  "height",
  "weight",
  "eyes",
  "hair",
  "groupAffiliation",
  "baseOfOperations",
  "powerOrigin",
  "motivation",
  "placeOfBirth",
  "occupation",
  "favoriteColor",
  "history",
] as const;

function validateAdvantages(
  value: unknown,
  path: string,
  skillIds: ReadonlySet<string>,
  fascinateSkillIds: ReadonlySet<string>,
  attackKeys: ReadonlySet<string>,
  errors: CharacterPackError[],
): void {
  if (!Array.isArray(value)) {
    add(errors, path, "deve ser uma lista");
    return;
  }
  const ids = new Set<string>();
  const advantageIds = new Set<string>();
  const criticalRanks = new Map<string, number>();
  value.forEach((item, index) => {
    const itemPath = `${path}[${index}]`;
    if (!isObject(item)) {
      add(errors, itemPath, "deve ser uma vantagem válida");
      return;
    }
    if (typeof item.id !== "string" || item.id.trim() === "")
      add(errors, `${itemPath}.id`, "é obrigatório");
    else if (ids.has(item.id)) add(errors, `${itemPath}.id`, "deve ser único");
    else ids.add(item.id);
    if (
      typeof item.advantageId !== "string" ||
      item.advantageId.trim() === ""
    ) {
      add(errors, `${itemPath}.advantageId`, "é obrigatório");
      return;
    }
    if (advantageIds.has(item.advantageId) && item.advantageId !== "critico_aprimorado")
      add(errors, `${itemPath}.advantageId`, "deve ser único");
    else advantageIds.add(item.advantageId);
    const extension =
      typeof item.extension === "string" &&
      item.extension.trim() !== "" &&
      item.advantageId.startsWith(`${item.extension}:`);
    const definition = getAdvantageDefinition(item.advantageId);
    if (!definition && !extension)
      add(errors, `${itemPath}.advantageId`, "vantagem desconhecida");
    if (
      !isBoundedNumber(item.ranks) ||
      !Number.isInteger(item.ranks) ||
      item.ranks < 1
    )
      add(
        errors,
        `${itemPath}.ranks`,
        "deve ser um número inteiro entre 1 e 9999",
      );
    if (definition) {
      if (!definition.ranked && item.ranks !== 1)
        add(
          errors,
          `${itemPath}.ranks`,
          "vantagem não graduada deve ter exatamente 1 grau",
        );
      if (
        definition.maxRanks !== undefined &&
        typeof item.ranks === "number" &&
        item.ranks > definition.maxRanks
      )
        add(
          errors,
          `${itemPath}.ranks`,
          `não pode exceder ${definition.maxRanks} graus`,
        );
    }
    if (item.notes !== undefined && typeof item.notes !== "string")
      add(errors, `${itemPath}.notes`, "deve ser um texto");
    if (
      item.additionalLanguages !== undefined &&
      (item.advantageId !== "linguista" ||
        !isLanguageSelectionList(item.additionalLanguages))
    ) {
      add(
        errors,
        `${itemPath}.additionalLanguages`,
        "deve ser uma lista de nomes de idiomas não vazios da vantagem Idiomas",
      );
    }
    if (item.improvedCriticalAttack !== undefined) {
      const attack = item.improvedCriticalAttack;
      const fieldPath = `${itemPath}.improvedCriticalAttack`;
      if (item.advantageId !== "critico_aprimorado" || !isImprovedCriticalAttack(attack)) {
        add(errors, fieldPath, "deve identificar o ataque de Crítico Aprimorado");
      } else {
        const key = JSON.stringify([attack.powerId, attack.effectId]);
        if (!attackKeys.has(key)) add(errors, fieldPath, "deve referenciar um ataque da ficha");
        if (typeof item.ranks === "number" && Number.isInteger(item.ranks)) {
          const total = (criticalRanks.get(key) ?? 0) + item.ranks;
          criticalRanks.set(key, total);
          if (total > 4) add(errors, fieldPath, "um ataque admite até quatro graus no total");
        }
      }
    }
    if (item.preciseAttackFocuses !== undefined &&
        (item.advantageId !== "ataque_preciso" || typeof item.ranks !== "number" ||
         !isPreciseAttackFocusSelection(item.preciseAttackFocuses, item.ranks))) {
      add(errors, `${itemPath}.preciseAttackFocuses`, "use combinações únicas até o número de graus");
    }
    if (item.ultimateEffortFocuses !== undefined &&
        (item.advantageId !== "esforco_supremo" || typeof item.ranks !== "number" ||
          !isUltimateEffortFocusSelection(item.ultimateEffortFocuses, item.ranks, skillIds))) {
      add(errors, `${itemPath}.ultimateEffortFocuses`, "selecione testes distintos que existam na ficha");
    }
    if (item.favoredEnvironmentFocus !== undefined &&
        (item.advantageId !== "ambiente_favorito" || !parseFavoredEnvironmentFocus(item.favoredEnvironmentFocus))) {
      add(errors, `${itemPath}.favoredEnvironmentFocus`, "defina um ambiente específico");
    }
    if (item.favoredFoeFocus !== undefined &&
        (item.advantageId !== "inimigo_favorito" || !parseFavoredFoeFocus(item.favoredFoeFocus))) {
      add(errors, `${itemPath}.favoredFoeFocus`, "defina uma categoria específica de Inimigo Favorito");
    }
    if (item.benefitSelections !== undefined &&
        (item.advantageId !== "beneficio" || !isBenefitSelection(item.benefitSelections, item.ranks))) {
      add(errors, `${itemPath}.benefitSelections`, "distribua os graus entre benefícios distintos, sem exceder a compra na ficha");
    }
    if (item.secondChanceFocuses !== undefined &&
        (item.advantageId !== "segunda_chance" || !isSecondChanceFocusSelection(item.secondChanceFocuses, item.ranks) ||
          item.secondChanceFocuses.some((focus) => focus.kind === "skill" && !skillIds.has(focus.skillId)))) {
      add(errors, `${itemPath}.secondChanceFocuses`, "selecione focos distintos existentes até o número de graus");
    }
    if (item.fascinateSkillIds !== undefined &&
        (item.advantageId !== "fascinar" || !isFascinateFocusSelection(item.fascinateSkillIds, item.ranks, fascinateSkillIds))) {
      add(errors, `${itemPath}.fascinateSkillIds`, "escolha perícias diferentes da ficha até o número de graus");
    }
    if (item.dazeSkillIds !== undefined &&
        (item.advantageId !== "atordoar" || !isDazeFocusSelection(item.dazeSkillIds, item.ranks))) {
      add(errors, `${itemPath}.dazeSkillIds`, "selecione Enganação ou Intimidação, uma vez cada, sem exceder os graus");
    }
    if (item.masteredSkillIds !== undefined) {
      const masteredSkillIds = item.masteredSkillIds;
      const selectedIds = Array.isArray(masteredSkillIds)
        ? masteredSkillIds.filter(
            (skillId): skillId is string => typeof skillId === "string",
          )
        : [];
      if (
        item.advantageId !== "maestria_em_pericia" ||
        !Array.isArray(masteredSkillIds) ||
        (typeof item.ranks === "number" &&
          masteredSkillIds.length > item.ranks) ||
        masteredSkillIds.some(
          (skillId) =>
            skillId !== null &&
            (typeof skillId !== "string" ||
              skillId.trim() === "" ||
              !skillIds.has(skillId)),
        ) ||
        new Set(selectedIds).size !== selectedIds.length
      ) {
        add(
          errors,
          `${itemPath}.masteredSkillIds`,
          "deve conter IDs de perícia existentes e únicas, sem exceder os graus",
        );
      }
    }
  });
}

function validateAssets(
  value: unknown,
  path: string,
  powerIds: ReadonlySet<string>,
  errors: CharacterPackError[],
): void {
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    add(errors, path, "deve ser uma lista de ativos");
    return;
  }

  const ids = new Set<string>();
  value.forEach((item, index) => {
    const itemPath = `${path}[${index}]`;
    if (!isObject(item)) {
      add(errors, itemPath, "deve ser um ativo válido");
      return;
    }
    if (typeof item.id !== "string" || item.id.trim() === "") {
      add(errors, `${itemPath}.id`, "é obrigatório");
    } else if (ids.has(item.id)) {
      add(errors, `${itemPath}.id`, "deve ser único");
    } else {
      ids.add(item.id);
    }
    if (typeof item.name !== "string" || item.name.trim() === "") {
      add(errors, `${itemPath}.name`, "é obrigatório");
    }
    if (item.kind !== "equipment" && item.kind !== "device") {
      add(errors, `${itemPath}.kind`, "deve ser equipment ou device");
    }
    if (!isBoundedNumber(item.pointCost) || !Number.isInteger(item.pointCost)) {
      add(
        errors,
        `${itemPath}.pointCost`,
        "deve ser um inteiro entre 0 e 9999",
      );
    }
    if (item.descriptors !== undefined) {
      if (
        !Array.isArray(item.descriptors) ||
        item.descriptors.some(
          (descriptor) =>
            typeof descriptor !== "string" || descriptor.trim() === "",
        ) ||
        new Set(
          item.descriptors.map((descriptor) =>
            typeof descriptor === "string"
              ? descriptor.toLocaleLowerCase()
              : descriptor,
          ),
        ).size !== item.descriptors.length
      ) {
        add(
          errors,
          `${itemPath}.descriptors`,
          "deve ser uma lista de textos únicos",
        );
      }
    }
    if (item.notes !== undefined && typeof item.notes !== "string") {
      add(errors, `${itemPath}.notes`, "deve ser um texto");
    }
    if (
      item.deviceRemovability !== undefined &&
      (item.kind !== "device" ||
        (item.deviceRemovability !== "removable" &&
          item.deviceRemovability !== "easily-removable"))
    ) {
      add(
        errors,
        itemPath + ".deviceRemovability",
        "removibilidade de Device inválida",
      );
    }
    if (
      item.deviceIndestructible !== undefined &&
      (item.kind !== "device" || typeof item.deviceIndestructible !== "boolean")
    ) {
      add(
        errors,
        itemPath + ".deviceIndestructible",
        "indestrutibilidade de Device inválida",
      );
    }
    if (item.linkedPowerIds !== undefined) {
      if (
        !Array.isArray(item.linkedPowerIds) ||
        item.linkedPowerIds.some(
          (powerId) => typeof powerId !== "string" || powerId.trim() === "",
        ) ||
        new Set(item.linkedPowerIds).size !== item.linkedPowerIds.length
      ) {
        add(
          errors,
          `${itemPath}.linkedPowerIds`,
          "deve ser uma lista de IDs únicos",
        );
      }
    }
    if (item.kind === "equipment" && item.linkedPowerIds !== undefined) {
      add(
        errors,
        `${itemPath}.linkedPowerIds`,
        "equipamento não pode vincular poderes",
      );
    }
    if (item.kind === "device") {
      if (
        !Array.isArray(item.linkedPowerIds) ||
        item.linkedPowerIds.length === 0
      ) {
        add(
          errors,
          `${itemPath}.linkedPowerIds`,
          "dispositivo deve vincular um poder",
        );
      } else {
        item.linkedPowerIds.forEach((powerId, powerIndex) => {
          if (typeof powerId === "string" && !powerIds.has(powerId)) {
            add(
              errors,
              `${itemPath}.linkedPowerIds[${powerIndex}]`,
              "referencia um poder inexistente",
            );
          }
        });
      }
    }
    getCharacterAssetOperationalProfileViolations(item, itemPath).forEach(
      (violation) => add(errors, violation.path, violation.message),
    );
  });
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function add(
  errors: CharacterPackError[],
  path: string,
  message: string,
): void {
  errors.push({ path, message });
}

function isBoundedModifierCost(value: unknown, type: unknown): boolean {
  return isBoundedNumber(value) ||
    (type === "falha" && typeof value === "number" && isBoundedNumber(-value));
}

function isBoundedNumber(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= MAX_VALUE
  );
}

function isValidAbilityRank(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

function validateUrl(
  value: unknown,
  path: string,
  errors: CharacterPackError[],
): void {
  if (value === undefined || value === "") return;
  if (typeof value !== "string") {
    add(errors, path, "deve ser uma URL HTTP ou HTTPS");
    return;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      add(errors, path, "deve usar HTTP ou HTTPS");
    }
  } catch {
    add(errors, path, "deve ser uma URL HTTP ou HTTPS válida");
  }
}

function validatePower(
  power: unknown,
  path: string,
  errors: CharacterPackError[],
  powerIds: Set<string>,
): void {
  if (!isObject(power)) {
    add(errors, path, "deve ser um poder válido");
    return;
  }
  for (const key of ["id", "name"] as const) {
    if (typeof power[key] !== "string" || power[key].trim() === "")
      add(errors, `${path}.${key}`, "é obrigatório");
  }
  if (typeof power.id === "string" && power.id.trim() !== "") {
    if (powerIds.has(power.id))
      add(errors, `${path}.id`, "deve ser único no personagem");
    else powerIds.add(power.id);
  }
  if (!isBoundedNumber(power.rank))
    add(errors, `${path}.rank`, "deve ser um número entre 0 e 9999");
  if (!Array.isArray(power.effects))
    add(errors, `${path}.effects`, "deve ser uma lista");
  if (!Array.isArray(power.modifiers))
    add(errors, `${path}.modifiers`, "deve ser uma lista");
  if (
    !Array.isArray(power.descriptors) ||
    power.descriptors.some((item) => typeof item !== "string")
  ) {
    add(errors, `${path}.descriptors`, "deve ser uma lista de textos");
  }

  const effectIds = new Set<string>();
  if (Array.isArray(power.effects)) {
    power.effects.forEach((effect, index) => {
      const effectPath = `${path}.effects[${index}]`;
      if (!isObject(effect)) {
        add(errors, effectPath, "deve ser um efeito válido");
      } else if (typeof effect.id !== "string" || effect.id.trim() === "") {
        add(errors, `${effectPath}.id`, "é obrigatório");
      } else if (effectIds.has(effect.id)) {
        add(errors, `${effectPath}.id`, "deve ser único no poder");
      } else {
        effectIds.add(effect.id);
      }
      if (isObject(effect)) {
        if (
          typeof effect.name !== "string" ||
          typeof effect.description !== "string"
        )
          add(errors, effectPath, "deve ter nome e descrição em texto");
        if (!isBoundedNumber(effect.baseCost))
          add(
            errors,
            `${effectPath}.baseCost`,
            "deve ser um número entre 0 e 9999",
          );
        if (
          ![
            "ataque",
            "controle",
            "defesa",
            "geral",
            "movimento",
            "sensorial",
          ].includes(effect.category as string)
        )
          add(errors, `${effectPath}.category`, "é inválida");
        if (
          !["padrao", "movimento", "livre", "reacao", "nenhuma"].includes(
            effect.action as string,
          )
        )
          add(errors, `${effectPath}.action`, "é inválida");
        if (
          !["pessoal", "perto", "distancia", "percepcao", "graduacao"].includes(
            effect.range as string,
          )
        )
          add(errors, `${effectPath}.range`, "é inválido");
        if (
          ![
            "instantaneo",
            "concentracao",
            "sustentado",
            "continuo",
            "permanente",
          ].includes(effect.duration as string)
        )
          add(errors, `${effectPath}.duration`, "é inválida");
      }
    });
  }
  if (power.primaryArrangementDescriptors !== undefined &&
      (!Array.isArray(power.primaryArrangementDescriptors) ||
        power.primaryArrangementDescriptors.some((value) => typeof value !== "string"))) {
    add(errors, `${path}.primaryArrangementDescriptors`, "deve ser uma lista de textos");
  }
  if (power.effectDescriptors !== undefined) {
    if (!isObject(power.effectDescriptors)) {
      add(errors, `${path}.effectDescriptors`, "deve ser um objeto com os IDs dos efeitos");
    } else {
      for (const [id, descriptors] of Object.entries(power.effectDescriptors)) {
        if (!effectIds.has(id) || !Array.isArray(descriptors) || descriptors.some((value) => typeof value !== "string"))
          add(errors, `${path}.effectDescriptors.${id}`, "deve referenciar um efeito e conter uma lista de textos");
      }
    }
  }
  if (isObject(power.effectOptions)) {
    for (const effectId of Object.keys(power.effectOptions)) {
      if (!effectIds.has(effectId))
        add(
          errors,
          `${path}.effectOptions.${effectId}`,
          "referencia um efeito inexistente",
        );
      const options = power.effectOptions[effectId];
      if (isObject(options) && options.attackProfileSkillId !== undefined &&
        options.attackProfileSkillId !== null && (typeof options.attackProfileSkillId !== "string" || !options.attackProfileSkillId.trim())) {
        add(errors, `${path}.effectOptions.${effectId}.attackProfileSkillId`,
          "deve ser o identificador de uma especialização ou null para usar apenas o ataque base");
      }
      if (isObject(options) && options.aflicaoContextualNature !== undefined &&
        (effectId !== "aflicao" || !isAfflictionContextualNature(options.aflicaoContextualNature))) {
        add(errors, `${path}.effectOptions.${effectId}.aflicaoContextualNature`, "é uma natureza de Aflição inválida");
      }
    }
  }
  if (Array.isArray(power.modifiers)) {
    power.modifiers.forEach((modifier, index) => {
      const modifierPath = `${path}.modifiers[${index}]`;
      if (
        !isObject(modifier) ||
        typeof modifier.modifierId !== "string" ||
        !isObject(modifier.modifier) ||
        modifier.modifier.id !== modifier.modifierId
      ) {
        add(errors, modifierPath, "deve referenciar o próprio modificador");
      } else if (
        typeof modifier.modifier.name !== "string" ||
        typeof modifier.modifier.description !== "string" ||
        !isBoundedModifierCost(modifier.modifier.costPerRank, modifier.modifier.type) ||
        !["extra", "falha"].includes(modifier.modifier.type as string)
      ) {
        add(
          errors,
          `${modifierPath}.modifier`,
          "deve ser um modificador válido",
        );
      }
      if (
        isObject(modifier) &&
        modifier.options !== undefined
      ) {
        if (!isObject(modifier.options)) {
          add(errors, `${modifierPath}.options`, "deve ser um objeto");
        } else {
          const { costPerRank, removableMode, indestructible } = modifier.options;
          const type = isObject(modifier.modifier) ? modifier.modifier.type : undefined;
          if (costPerRank !== undefined && !isBoundedModifierCost(costPerRank, type)) {
            add(errors, `${modifierPath}.options.costPerRank`, "deve conter um custo válido");
          }
          if (modifier.modifierId === "removivel") {
            if (
              removableMode !== undefined &&
              removableMode !== "normal" &&
              removableMode !== "easy"
            )
              add(
                errors,
                `${modifierPath}.options.removableMode`,
                "deve ser normal ou easy",
              );
            if (
              indestructible !== undefined &&
              typeof indestructible !== "boolean"
            )
              add(
                errors,
                `${modifierPath}.options.indestructible`,
                "deve ser verdadeiro ou falso",
              );
          }
        }
      }
      if (isObject(modifier) && isObject(modifier.modifier)) {
        const { appliesTo, pricingByEffect, type } = modifier.modifier;
        if (appliesTo !== undefined && (!Array.isArray(appliesTo) || appliesTo.some((id) => typeof id !== "string")))
          add(errors, `${modifierPath}.modifier.appliesTo`, "deve ser uma lista de identificadores de efeitos");
        if (pricingByEffect !== undefined && (!isObject(pricingByEffect) ||
          Object.values(pricingByEffect).some((pricing) => !isObject(pricing) ||
            (pricing.costPerRank !== undefined && !isBoundedModifierCost(pricing.costPerRank, type)) ||
            (pricing.isFlat !== undefined && typeof pricing.isFlat !== "boolean") ||
            (pricing.rankBasis !== undefined && pricing.rankBasis !== "modifier" && pricing.rankBasis !== "effect"))))
          add(errors, `${modifierPath}.modifier.pricingByEffect`, "deve conter custos válidos por efeito");
      }
      if (isObject(modifier) && modifier.appliesTo !== undefined) {
        if (!Array.isArray(modifier.appliesTo))
          add(
            errors,
            `${modifierPath}.appliesTo`,
            "deve ser uma lista de efeitos",
          );
        else
          modifier.appliesTo.forEach((effectId, effectIndex) => {
            if (typeof effectId !== "string" || !effectIds.has(effectId))
              add(
                errors,
                `${modifierPath}.appliesTo[${effectIndex}]`,
                "referencia um efeito inexistente",
              );
          });
      }
    });
  }
  if (isObject(power.image))
    validateUrl(power.image.url, `${path}.image.url`, errors);
  if (power.alternatives !== undefined) {
    if (!Array.isArray(power.alternatives))
      add(errors, `${path}.alternatives`, "deve ser uma lista");
    else
      power.alternatives.forEach((alternative, index) =>
        validatePower(
          alternative,
          `${path}.alternatives[${index}]`,
          errors,
          powerIds,
        ),
      );
  }
}

export function validateCharacterPack(
  value: unknown,
): CharacterPackValidationResult {
  const errors: CharacterPackError[] = [];
  if (!isObject(value))
    return {
      ok: false,
      errors: [{ path: "$", message: "deve ser um objeto JSON" }],
    };
  if (value.format !== "midnight.character-pack")
    add(errors, "format", "deve ser midnight.character-pack");
  if (value.version !== 2)
    add(errors, "version", "deve ser a versão 2 após migração");
  if (!Array.isArray(value.folders))
    add(errors, "folders", "deve ser uma lista");
  if (!Array.isArray(value.characters) || value.characters.length === 0)
    add(errors, "characters", "deve conter ao menos um personagem");
  if (errors.length > 0) return { ok: false, errors };

  if (value.extensions !== undefined) {
    try {
      serializeOpaqueExtensions(value.extensions);
    } catch (error) {
      add(
        errors,
        "extensions",
        error instanceof Error ? error.message : "Extensões inválidas.",
      );
    }
  }

  const folderKeys = new Set<string>();
  const folders = value.folders as unknown[];
  folders.forEach((folder, index) => {
    const path = `folders[${index}]`;
    if (!isObject(folder))
      return add(errors, path, "deve ser uma pasta válida");
    if (typeof folder.key !== "string" || folder.key.trim() === "")
      add(errors, `${path}.key`, "é obrigatório");
    else if (folderKeys.has(folder.key))
      add(errors, `${path}.key`, "deve ser único");
    else folderKeys.add(folder.key);
    if (typeof folder.name !== "string" || folder.name.trim() === "")
      add(errors, `${path}.name`, "é obrigatório");
    if (folder.parentKey !== null && typeof folder.parentKey !== "string")
      add(errors, `${path}.parentKey`, "deve ser uma chave ou null");
  });
  folders.forEach((folder, index) => {
    if (
      !isObject(folder) ||
      folder.parentKey === null ||
      typeof folder.parentKey !== "string"
    )
      return;
    if (!folderKeys.has(folder.parentKey))
      add(
        errors,
        `folders[${index}].parentKey`,
        "referencia uma pasta inexistente",
      );
  });
  const parents = new Map(
    folders
      .filter(isObject)
      .map((folder) => [
        folder.key as string,
        folder.parentKey as string | null,
      ]),
  );
  for (const [key] of parents) {
    const seen = new Set<string>();
    let current: string | null | undefined = key;
    while (current) {
      if (seen.has(current)) {
        const index = folders.findIndex(
          (folder) => isObject(folder) && folder.key === current,
        );
        add(errors, `folders[${index}].parentKey`, "não pode formar um ciclo");
        break;
      }
      seen.add(current);
      current = parents.get(current);
    }
  }

  const attributeIds = new Set(
    INITIAL_ATTRIBUTES.map((attribute) => attribute.id),
  );
  const skillIds = new Set(INITIAL_SKILLS.map((skill) => skill.id));
  (value.characters as unknown[]).forEach((character, index) => {
    const path = `characters[${index}]`;
    if (!isObject(character))
      return add(errors, path, "deve ser um personagem válido");
    if (
      character.folderKey !== undefined &&
      (typeof character.folderKey !== "string" ||
        !folderKeys.has(character.folderKey))
    )
      add(errors, `${path}.folderKey`, "referencia uma pasta inexistente");
    const identity = character.identity;
    if (!isObject(identity))
      add(errors, `${path}.identity`, "deve ser uma identidade válida");
    else {
      IDENTITY_STRING_KEYS.forEach((key) => {
        if (typeof identity[key] !== "string")
          add(errors, `${path}.identity.${key}`, "deve ser um texto");
      });
      for (const key of ["name", "heroName"] as const)
        if (typeof identity[key] !== "string" || identity[key].trim() === "")
          add(errors, `${path}.identity.${key}`, "é obrigatório");
      if (
        !Array.isArray(identity.complications) ||
        identity.complications.some(
          (item) =>
            !isObject(item) ||
            typeof item.name !== "string" ||
            typeof item.description !== "string",
        )
      )
        add(
          errors,
          `${path}.identity.complications`,
          "deve ser uma lista de complicações válidas",
        );
      validateUrl(
        identity.profileImage,
        `${path}.identity.profileImage`,
        errors,
      );
      if (
        identity.imagePosition !== undefined &&
        (!isBoundedNumber(identity.imagePosition) ||
          identity.imagePosition > 100)
      )
        add(
          errors,
          `${path}.identity.imagePosition`,
          "deve ser um número entre 0 e 100",
        );
    }
    if (!isObject(character.attributes))
      add(errors, `${path}.attributes`, "deve ser um objeto");
    else
      for (const [attributeId, score] of Object.entries(character.attributes)) {
        if (!attributeIds.has(attributeId))
          add(
            errors,
            `${path}.attributes.${attributeId}`,
            "referencia um atributo desconhecido",
          );
        else if (!isValidAbilityRank(score))
          add(
            errors,
            `${path}.attributes.${attributeId}`,
            "deve ser um número inteiro seguro",
          );
      }
    if (!Array.isArray(character.skills))
      add(errors, `${path}.skills`, "deve ser uma lista");
    else
      character.skills.forEach((skill, skillIndex) => {
        const skillPath = `${path}.skills[${skillIndex}]`;
        if (!isObject(skill))
          return add(errors, skillPath, "deve ser uma perícia válida");
        const known = typeof skill.id === "string" && skillIds.has(skill.id);
        const specialization =
          typeof skill.parentId === "string" &&
          skillIds.has(skill.parentId) &&
          typeof skill.specialization === "string" &&
          skill.specialization.trim() !== "";
        if (!known && !specialization)
          add(errors, `${skillPath}.id`, "referencia uma perícia desconhecida");
        for (const key of ["value", "others"] as const) {
          // both value and others can be negative (penalties); accept any finite number
          if (
            typeof skill[key] !== "number" ||
            !Number.isFinite(skill[key]) ||
            Math.abs(skill[key]) > Number.MAX_SAFE_INTEGER
          )
            add(
              errors,
              `${skillPath}.${key}`,
              "deve ser um número finito seguro",
            );
        }
      });
    const powerIds = new Set<string>();
    if (!Array.isArray(character.powers))
      add(errors, `${path}.powers`, "deve ser uma lista");
    else
      character.powers.forEach((power, powerIndex) =>
        validatePower(power, `${path}.powers[${powerIndex}]`, errors, powerIds),
      );
    validateAssets(character.assets, `${path}.assets`, powerIds, errors);
    if (character.constructProfile !== undefined)
      getConstructProfileViolations(
        character.constructProfile,
        `${path}.constructProfile`,
      ).forEach((violation) => add(errors, violation.path, violation.message));
    const characterSkillIds = new Set([
      ...INITIAL_SKILLS.filter((skill) => !skill.isTemplate).map(
        (skill) => skill.id,
      ),
      ...(Array.isArray(character.skills)
        ? character.skills.flatMap((skill) => {
            if (!isObject(skill) || typeof skill.id !== "string") return [];
            const isTemplate = INITIAL_SKILLS.some(
              (candidate) => candidate.id === skill.id && candidate.isTemplate,
            );
            return isTemplate ? [] : [skill.id];
          })
        : []),
    ]);
    const attackKeys = new Set(
      Array.isArray(character.powers) ? character.powers.flatMap((power) => {
        if (!isObject(power) || typeof power.id !== "string" || !Array.isArray(power.effects)) return [];
        return power.effects.flatMap((effect) =>
          isObject(effect) && typeof effect.id === "string" && effect.category === "ataque"
            ? [JSON.stringify([power.id, effect.id])] : [],
        );
      }) : [],
    );
    const fascinateSkillIds = new Set([
      ...Object.keys(FASCINATE_SKILLS),
      ...(Array.isArray(character.skills) ? character.skills.flatMap((skill) =>
        isObject(skill) && typeof skill.id === "string" && skill.parentId === "ESPECIALIDADE" &&
         typeof skill.specialization === "string" && skill.specialization.trim() && characterSkillIds.has(skill.id)
          ? [skill.id] : [],
      ) : []),
    ]);
    validateAdvantages(
      character.advantages,
      `${path}.advantages`,
      characterSkillIds,
      fascinateSkillIds,
      attackKeys,
      errors,
    );
    if (!isObject(character.status))
      add(errors, `${path}.status`, "deve ser um objeto");
    else
      for (const key of ["powerLevel", "extraPoints"] as const)
        if (!isBoundedNumber(character.status[key]))
          add(
            errors,
            `${path}.status.${key}`,
            "deve ser um número entre 0 e 9999",
          );
    if (character.defenses !== undefined) {
      const defenses = character.defenses;
      if (!isObject(defenses))
        add(errors, `${path}.defenses`, "deve ser um objeto");
      else {
        if (defenses.manualBonuses !== undefined && !isDefenseManualBonuses(defenses.manualBonuses)) {
          add(errors, `${path}.defenses.manualBonuses`, "deve conter apenas bônus inteiros de defesa entre -9999 e 9999");
        }
        DEFENSE_KEYS.forEach((key) => {
          if (defenses[key] !== undefined && !isBoundedNumber(defenses[key]))
            add(
              errors,
              `${path}.defenses.${key}`,
              "deve ser um número entre 0 e 9999",
            );
        });
      }
    }
    if (
      !Array.isArray(character.customDescriptors) ||
      character.customDescriptors.some((item) => typeof item !== "string")
    )
      add(errors, `${path}.customDescriptors`, "deve ser uma lista de textos");
  });
  // Validate for potential overflow in downstream calculations
  if (errors.length === 0 && value.characters) {
    const characters = value.characters as PortableCharacter[];
    for (const [charIndex, character] of characters.entries()) {
      const charPath = `characters[${charIndex}]`;

      // Check skill total rank: attr + value + others step-by-step (fraction-safe)
      for (const [skillIndex, skill] of character.skills.entries()) {
        if (
          typeof skill.value !== "number" ||
          !Number.isFinite(skill.value) ||
          typeof skill.others !== "number" ||
          !Number.isFinite(skill.others)
        )
          continue;
        const baseSkill =
          INITIAL_SKILLS.find((c) => c.id === skill.id) ??
          INITIAL_SKILLS.find((c) => c.id === skill.parentId);
        const attrValue = baseSkill
          ? (character.attributes[baseSkill.attribute] ?? 0)
          : 0;
        try {
          checkedAdd(attrValue, skill.value, skill.others);
        } catch (error) {
          if (error instanceof PrecisionOverflowError) {
            add(
              errors,
              `${charPath}.skills[${skillIndex}].value`,
              "estouro de precisão no total de perícia",
            );
            add(
              errors,
              `${charPath}.skills[${skillIndex}].others`,
              "estouro de precisão no total de perícia",
            );
            break;
          }
        }
      }

      // Reconstruct effective data (mirrors toCharacterImportPlan) for full PP budget check
      const effectiveAttrs = INITIAL_ATTRIBUTES.map((base) => ({
        id: base.id,
        value: character.attributes[base.id] ?? 0,
      }));
      const effectiveSkills: Array<{
        id: string;
        value: number;
        isTemplate: boolean;
        attribute: string;
      }> = INITIAL_SKILLS.filter((skill) => !skill.isTemplate).map((base) => {
        const imported = character.skills.find((s) => s.id === base.id);
        return {
          id: base.id,
          value: imported?.value ?? 0,
          isTemplate: false,
          attribute: base.attribute,
        };
      });
      for (const skill of character.skills) {
        if (skill.parentId && skill.specialization) {
          const template = INITIAL_SKILLS.find((c) => c.id === skill.parentId);
          if (template) {
            effectiveSkills.push({
              id: skill.id,
              value: skill.value,
              isTemplate: false,
              attribute: template.attribute,
            });
          }
        }
      }

      // Check attribute + skill combinations via INITIAL_SKILLS linkage (step-by-step including others)
      for (const skill of effectiveSkills) {
        const attrValue =
          effectiveAttrs.find((a) => a.id === skill.attribute)?.value ?? 0;
        const imported = character.skills.find((s) => s.id === skill.id);
        const others =
          typeof imported?.others === "number" ? imported.others : 0;
        try {
          checkedAdd(attrValue, skill.value, others);
        } catch (error) {
          if (error instanceof PrecisionOverflowError) {
            add(
              errors,
              `${charPath}.skills`,
              "estouro de precisão na combinação atributo-perícia",
            );
            break;
          }
        }
      }

      // Full PP budget check catches cross-category sum overflow
      const powerLevel =
        typeof character.status?.powerLevel === "number"
          ? character.status.powerLevel
          : 0;
      const extraPoints =
        typeof character.status?.extraPoints === "number"
          ? character.status.extraPoints
          : 0;
      if (character.constructProfile !== undefined)
        getConstructBuybackRankViolations(character.constructProfile, effectiveAttrs, `${charPath}.attributes`)
          .forEach((violation) => add(errors, violation.path, violation.message));
      try {
        calculatePowerPointBreakdown({
          powerLevel,
          extraPoints,
          awardedPowerPoints:
            typeof character.status?.awardedPowerPoints === "number"
              ? character.status.awardedPowerPoints
              : undefined,
          attributes: effectiveAttrs,
          constructProfile: character.constructProfile,
          defenses: {
            aparar: character.defenses?.aparar ?? 0,
            esquiva: character.defenses?.esquiva ?? 0,
            fortitude: character.defenses?.fortitude ?? 0,
            resistencia: character.defenses?.resistencia ?? 0,
            vontade: character.defenses?.vontade ?? 0,
          },
          skills: effectiveSkills.map((s) => ({
            value: s.value,
            isTemplate: s.isTemplate,
          })),
          advantages: character.advantages,
          powers: character.powers,
          assets: character.assets ?? [],
        });
      } catch (error) {
        if (error instanceof PrecisionOverflowError) {
          add(
            errors,
            `${charPath}`,
            "estouro de precisão no orçamento de pontos de poder",
          );
        }
      }
    }
  }

  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, pack: structuredClone(value) as unknown as CharacterPack };
}

export function toCharacterImportPlan(
  pack: CharacterPack,
): CharacterImportPlan {
  const packExtensionsJson =
    pack.extensions === undefined
      ? undefined
      : serializeOpaqueExtensions(pack.extensions);
  return {
    folders: pack.folders.map((folder) => ({
      key: folder.key,
      name: folder.name,
      parentKey: folder.parentKey,
    })),
    characters: pack.characters.map((character) => ({
      ...(character.folderKey === undefined
        ? {}
        : { folderKey: character.folderKey }),
      data: {
        ...toCharacterImportFields(character),
        ...(packExtensionsJson === undefined ? {} : { packExtensionsJson }),
      },
    })),
  };
}

function toCharacterImportFields(
  character: PortableCharacter,
): CharacterImportFields {
  const {
    folderKey: _folderKey,
    identity: _identity,
    attributes: _attributes,
    skills: _skills,
    powers: _powers,
    advantages: _advantages,
    assets: _assets,
    constructProfile: _constructProfile,
    status: _status,
    defenses: _defenses,
    customDescriptors: _customDescriptors,
    packExtensionsJson: _untrustedPackExtensions,
    ...unknownFields
  } = character;
  const attributes: Attribute[] = INITIAL_ATTRIBUTES.map((base) => ({
    ...base,
    value: character.attributes[base.id] ?? 0,
  }));
  const staticSkills: Skill[] = INITIAL_SKILLS.map((base) => {
    const imported = character.skills.find((skill) => skill.id === base.id);
    return {
      ...base,
      value: imported?.value ?? 0,
      others: imported?.others ?? 0,
    };
  });
  const specializations: Skill[] = character.skills.flatMap((skill) => {
    if (!skill.parentId || !skill.specialization) return [];
    const template = INITIAL_SKILLS.find(
      (candidate) => candidate.id === skill.parentId,
    );
    return template
      ? [
          {
            ...template,
            id: skill.id,
            parentId: skill.parentId,
            specialization: skill.specialization,
            name: `${template.abbreviation || template.name}: ${skill.specialization}`,
            value: skill.value,
            others: skill.others,
            isTemplate: false,
          },
        ]
      : [];
  });
  const defenses: CharacterImportFields["defenses"] = {
    aparar: character.defenses?.aparar ?? 0,
    esquiva: character.defenses?.esquiva ?? 0,
    fortitude: character.defenses?.fortitude ?? 0,
    resistencia: character.defenses?.resistencia ?? 0,
    vontade: character.defenses?.vontade ?? 0,
    ...(character.defenses?.manualBonuses === undefined ? {} : { manualBonuses: { ...character.defenses.manualBonuses } }),
  };
  return {
    ...structuredClone(withoutUntrustedAppearance(unknownFields)),
    identity: toImportIdentity(character),
    attributes,
    skills: [...staticSkills, ...specializations],
    powers: character.powers.map(toImportPower),
    advantages: structuredClone(character.advantages ?? []),
    ...(character.assets === undefined
      ? {}
      : { assets: structuredClone(character.assets) }),
    ...(character.constructProfile === undefined
      ? {}
      : { constructProfile: structuredClone(character.constructProfile) }),
    status: structuredClone(
      character.status,
    ) as CharacterImportFields["status"],
    defenses,
    customDescriptors: [...character.customDescriptors],
  };
}

function toImportIdentity(
  character: PortableCharacter,
): CharacterImportFields["identity"] {
  const identity = character.identity;
  const {
    id: _id,
    userId: _userId,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    profileImage: _profileImage,
    ...unknownIdentityFields
  } = identity as typeof identity & Record<string, unknown>;
  return {
    ...structuredClone(withoutUntrustedAppearance(unknownIdentityFields)),
    name: identity.name,
    heroName: identity.heroName,
    alternateIdentity: identity.alternateIdentity,
    gender: identity.gender,
    age: identity.age,
    height: identity.height,
    weight: identity.weight,
    eyes: identity.eyes,
    hair: identity.hair,
    groupAffiliation: identity.groupAffiliation,
    baseOfOperations: identity.baseOfOperations,
    powerOrigin: identity.powerOrigin,
    motivation: identity.motivation,
    placeOfBirth: identity.placeOfBirth,
    occupation: identity.occupation,
    favoriteColor: identity.favoriteColor,
    ...(identity.profileImage === undefined || identity.profileImage === ""
      ? {}
      : { profileImage: identity.profileImage }),
    ...(identity.imagePosition === undefined
      ? {}
      : { imagePosition: identity.imagePosition }),
    history: identity.history,
    complications: identity.complications.map((complication, index) => ({
      id: `complication-${index + 1}`,
      name: complication.name,
      description: complication.description,
    })),
  };
}

function toImportPower(power: Power): Power {
  const { image: _image, alternatives, ...portablePower } = power;
  return {
    ...structuredClone(portablePower),
    ...(alternatives === undefined
      ? {}
      : { alternatives: alternatives.map(toImportPower) }),
  };
}
