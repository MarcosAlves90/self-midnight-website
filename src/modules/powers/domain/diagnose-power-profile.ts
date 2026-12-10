import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { getAdvantageDefinition, getAdvantageRankLimit } from "@/modules/advantages/catalog";
import { ENHANCED_TRAIT_ID, findBuildTrait, readEnhancedBuildRows } from "./enhanced-trait-build";
import { getHandbookEffect } from "./handbook-effect-catalog";
import { auditHandbookRankPrice } from "./handbook-price-breakdown";
import { getHandbookModifierDefinition, getHandbookModifierRuntime } from "./handbook-modifier-catalog";
import { getPowerEffectProfile } from "./power-effect-profile";
import { evaluatePowerEffectLimit } from "./power-validation";
import { doesModifierApplyToEffectDomain, getPowerModifierPricingDomain } from "./power-cost";
import { reviewDirectDamageMember, reviewStaticDamageArray } from "./static-array-readiness";
import type { Power } from "./types";

export interface PowerProfileDiagnostic {
  state: "verified" | "partial" | "gm" | "not-evaluable";
  component: string;
  message: string;
  source: string;
  configurationProblem?: true;
}

// These entries have one unambiguous flat point for each purchased modifier rank.
const fixedFlatModifierPages = new Map([["acurado", 188], ["alcance", 195], ["penetrante", 195]]);

const runtimePaths = new Set(["aflicao", "cura", "dano", "enfraquecer", "nulificar"]);

export function diagnosePowerProfile(power: Power, powerLevel?: number): readonly PowerProfileDiagnostic[] {
  return diagnoseProfile(power, powerLevel, true);
}

function diagnoseProfile(
  power: Power,
  powerLevel: number | undefined,
  includeAlternatives: boolean,
): PowerProfileDiagnostic[] {
  if (!power || !Array.isArray(power.effects) || !Array.isArray(power.modifiers) ||
    power.effects.some((effect) => !effect || typeof effect.id !== "string") ||
    power.modifiers.some((entry) => !entry || !entry.modifier || typeof entry.modifierId !== "string")
  ) {
    return [{ state: "not-evaluable", configurationProblem: true, component: "Perfil do poder",
      source: "cap. 6, pp. 143–147", message: "O formato salvo não permite verificar o perfil. Nenhum dado foi alterado." }];
  }
  const result: PowerProfileDiagnostic[] = [];
  const knownEffects = new Set(power.effects.map(({ id }) => id));
  if (knownEffects.size !== power.effects.length) result.push({
    state: "not-evaluable", configurationProblem: true, component: "Efeitos", source: "cap. 6, pp. 143–147",
    message: "IDs repetidos não identificam efeitos distintos com segurança.",
  });
  for (const effect of power.effects) {
    const entry = getHandbookEffect(effect.id);
    const source = entry ? `${entry.heading}, p. ${entry.descriptionPage}; quadro p. ${entry.page}` : "Cap. 6, pp. 146–147";
    const emit = (state: PowerProfileDiagnostic["state"], message: string) =>
      result.push({ state, component: effect.name, message, source,
        ...(state === "not-evaluable" ? { configurationProblem: true as const } : {}),
      });
    if (!entry) {
      emit("not-evaluable", "Efeito sem correspondência no catálogo-base. A ficha original foi preservada.");
      continue;
    }
    let profile: ReturnType<typeof getPowerEffectProfile>;
    try {
      profile = getPowerEffectProfile(power, effect.id);
    } catch {
      emit("not-evaluable", "Graduação, ação, alcance ou duração não reconhecidos.");
      continue;
    }
    const { rank } = profile;
    if (!Number.isSafeInteger(rank) || rank < 1) {
      emit("not-evaluable", "Graduação precisa ser inteira e positiva.");
      continue;
    }
    if (typeof powerLevel === "number" && Number.isSafeInteger(powerLevel) && powerLevel > 0) {
      const cap = evaluatePowerEffectLimit(power, effect.id, profile.range, rank, powerLevel);
      if (cap.status === "within" || cap.status === "exceeded") {
        result.push({
          state: cap.status === "exceeded" ? "not-evaluable" : "partial",
          component: "NP · " + effect.name,
          source: "Power Level: Attack & Effect, p. 25",
          message: "Graduação " + rank + (cap.status === "exceeded" ? " ultrapassa" : " não ultrapassa") +
            " NP " + cap.limit + ". Este limite é só do efeito sem teste de ataque; não valida a composição.",
        });
      } else if (cap.status === "not-evaluable") {
        result.push({
          state: "partial",
          component: "NP · " + effect.name,
          source: "Power Level: Attack & Effect, p. 25",
          message: cap.reason === "attack-profile"
            ? "Ataque mais graduação do efeito não pode exceder 2× o NP. Confira o perfil vinculado."
            : cap.reason === "defense-profile"
              ? "A Deflexão é limitada pela Resistência e pelo NP do personagem protegido no encontro."
              : "A aplicação do limite de NP depende de como este efeito é usado.",
        });
      }
    }
    if (effect.id === ENHANCED_TRAIT_ID && power.effectOptions?.[effect.id]?.enhancedTraitRows !== undefined) {
      const rows = readEnhancedBuildRows(power.effectOptions[effect.id]);
      if (!rows) {
        emit("not-evaluable", "Confira características, graduações e especialidades, sem repetir a mesma perda.");
      } else {
        emit("partial", "Cada aumento tem seu próprio custo e suas reduções vinculadas.");
        for (const row of rows) {
          if (findBuildTrait(row.traitId)?.kind !== "advantage") continue;
          const definition = getAdvantageDefinition(row.traitId);
          const cap = definition && getAdvantageRankLimit(definition, powerLevel);
          if (cap !== undefined && row.rank > cap)
            emit("not-evaluable", `${definition?.name ?? row.traitId} excede o limite de ${cap} graduações.`);
        }
        if (power.modifiers.length || power.effects.length > 1 || power.alternatives?.length ||
            power.primaryArrangementName !== undefined || rows.some((row) => row.specialty !== undefined || findBuildTrait(row.traitId)?.kind === "advantage" ||
              row.reductions.some((change) => findBuildTrait(change.traitId)?.kind === "advantage")))
          emit("gm", "Este conjunto exige aplicação manual na Mesa. Uma condição como Limitado precisa de decisão do mestre.");
      }
      continue;
    }
    const pricing = entry.price;
    const chosenCost = power.effectOptions?.[effect.id]?.ppCost;
    if (pricing.kind === "fixed-rate" && (effect.baseCost !== pricing.pointsPerRank ||
      (chosenCost !== undefined && chosenCost !== pricing.pointsPerRank))) {
      emit("not-evaluable", `Custo-base armazenado é diferente do valor de referência (${pricing.pointsPerRank} PP/graduação). Não foi recalculado.`);
      continue;
    }
    if (pricing.kind !== "fixed-rate") {
      const effectiveBaseCost = typeof chosenCost === "number" ? chosenCost : effect.baseCost;
      if (pricing.kind === "option-rate" && pricing.exhaustiveBaseRate &&
        !pricing.allowedRates.includes(effectiveBaseCost)) {
        emit("not-evaluable", `A taxa-base salva (${effectiveBaseCost} PP/graduação) não corresponde às opções do livro (${pricing.allowedRates.join(", ")}). Nenhum valor foi alterado.`);
        continue;
      }
      emit("gm", pricing.kind === "trait-rate"
        ? "O custo vem do traço melhorado. O valor padrão do catálogo não o confirma."
        : pricing.exhaustiveBaseRate
          ? "A taxa-base está entre as opções do livro. Confirme se corresponde ao tipo de transformação escolhido."
          : "O custo depende dos componentes escolhidos. Os valores por componente não validam o preço total.");
      continue;
    }
    emit("partial", runtimePaths.has(effect.id)
      ? "Custo-base compatível; a execução depende da combinação delimitada de alcance, duração e modificadores."
      : "Custo-base compatível; a execução deste efeito não está certificada neste diagnóstico.");
  }
  for (const instance of power.modifiers) {
    const definition = getHandbookModifierDefinition(instance.modifierId);
    const component = instance.modifier.name;
    const fixedPage = fixedFlatModifierPages.get(instance.modifierId);
    const source = fixedPage
      ? `Extras, p. ${fixedPage}`
      : definition?.type === "falha" ? "Flaws, pp. 197–203" : "Modifiers, pp. 187–197";
    if (!definition || instance.modifierId !== instance.modifier.id || instance.modifier.type !== definition.type) {
      result.push({ state: "not-evaluable", configurationProblem: true, component, source, message: "Definição do modificador não corresponde ao catálogo." });
      continue;
    }
    // An absent or empty saved scope is unrestricted in the real pricing engine.
    // An intact embedded definition is not: it can name eligible but absent effects.
    const eligible = definition.appliesTo;
    const saved = instance.modifier.appliesTo;
    const explicit = instance.appliesTo;
    const chosen = explicit ?? saved;
    const matchesCatalogDefault = explicit === undefined && Array.isArray(saved) &&
      eligible !== undefined && saved.length === eligible.length &&
      eligible.every((id) => saved.includes(id));
    if (chosen !== undefined && (!Array.isArray(chosen) || chosen.some((id) =>
      typeof id !== "string" || (!matchesCatalogDefault && !knownEffects.has(id)) ||
      (eligible && !eligible.includes(id))))) {
      result.push({ state: "not-evaluable", configurationProblem: true, component, source,
        message: "O modificador se refere a um efeito ausente ou incompatível no editor." });
      continue;
    }
    const applied = power.effects.filter(({ id }) => doesModifierApplyToEffectDomain(instance, id));
    if (eligible && (applied.length === 0 || applied.some(({ id }) => !eligible.includes(id)))) {
      result.push({ state: "not-evaluable", configurationProblem: true, component, source,
        message: applied.length === 0
          ? "O escopo salvo não alcança um efeito compatível no poder."
          : "O escopo salvo também aplica o modificador a um efeito incompatível." });
      continue;
    }
    if (!Number.isFinite(instance.modifier.costPerRank) ||
      (instance.options?.rank !== undefined && (typeof instance.options.rank !== "number" || !Number.isSafeInteger(instance.options.rank) || instance.options.rank < 1)) ||
      (instance.options?.costPerRank !== undefined && !Number.isFinite(instance.options.costPerRank))
    ) {
      result.push({ state: "not-evaluable", configurationProblem: true, component, source,
        message: "O modificador tem valor ou graduação incompatíveis com um orçamento verificável." });
      continue;
    }
    const fixedRanks = typeof instance.options?.rank === "number" ? instance.options.rank : 1;
    if (fixedPage && applied.some((effect) => {
      const price = getPowerModifierPricingDomain(effect, instance);
      // The budgeting engine adds a flat instance once. An override here is
      // the charge for the entire instance, not a rate it multiplies by ranks.
      return price.costPerRank !== fixedRanks || !price.isFlat || price.rankBasis !== "modifier";
    })) {
      result.push({ state: "not-evaluable", configurationProblem: true, component, source,
        message: `O livro cobra 1 PP fixo por graduação deste modificador. A instância de graduação ${fixedRanks} deve cobrar ${fixedRanks} PP no total. Confira o valor e a base de cálculo salvos; nada foi alterado.` });
      continue;
    }
    const runtime = getHandbookModifierRuntime(instance.modifierId)
      .find(({ effect }) => applied.some(({ id }) => id === effect));
    result.push({ state: "partial", component, source,
      message: runtime
        ? `Exemplo de uso no encontro: ${runtime.surface}. As condições específicas ainda precisam ser conferidas.`
        : "Escopo reconhecido no editor. Não há caminho de execução comprovado para esta combinação na matriz." });
  }
  const descriptorSource = "Power Descriptors, pp. 204–207";
  const scopes = [power.descriptors, ...(power.primaryArrangementDescriptors === undefined ? [] : [power.primaryArrangementDescriptors]),
    ...Object.values(power.effectDescriptors ?? {})];
  if (scopes.some((descriptors) => !Array.isArray(descriptors) || descriptors.some((value) => typeof value !== "string" || value.trim() === ""))) {
    result.push({ state: "not-evaluable", configurationProblem: true, component: "Descritores",
      source: descriptorSource, message: "Há um descritor vazio ou inválido no formato importado. Ele não foi alterado." });
  } else if (!power.effects.some(({ id }) => getEffectDescriptors(power, id).length) && !power.descriptors.length) {
    result.push({ state: "gm", component: "Descritores", source: descriptorSource,
      message: "Defina com o mestre o que origina ou caracteriza o poder. A ausência de tags não modifica a ficha automaticamente." });
  } else {
    result.push({ state: "partial", component: "Descritores", source: descriptorSource,
      message: knownEffects.has("nulificar")
        ? "Nulificar usa a compatibilidade de descritores no encontro. A ficha não pode confirmar se o descritor serve contra um alvo específico."
        : "A ficha guarda os descritores; a relevância de cada um depende da situação e da avaliação do mestre." });
  }
  const base = { component: "Perfil do poder", source: "cap. 6, pp. 143–147, 188–190" };
  if (includeAlternatives && Array.isArray(power.alternatives)) {
    power.alternatives.forEach((member, index) => {
      const label = `Alternativo ${index + 1}`;
      for (const entry of diagnoseProfile(member, powerLevel, false)) {
        if (entry.component === "Perfil do poder" && !entry.configurationProblem) continue;
        result.push({ ...entry, component: `${label} · ${entry.component}` });
      }
    });
  }
  const malformed = result.some((row) => row.state === "not-evaluable");
  const array = includeAlternatives ? reviewStaticDamageArray(power) : { status: "not-an-array" } as const;
  const ordinary = array.status === "not-an-array" ? reviewDirectDamageMember(power) : undefined;
  if (!malformed && (array.status === "eligible" || ordinary)) {
    const cost = array.status === "eligible" ? array.constructionCost : ordinary!.cost;
    let comparison = "";
    // Only the same data that the narrowly scoped Damage resolver already verified.
    // Do not infer partial coverage or overrides from an imported modifier.
    if (ordinary && ordinary.rank <= 10000) {
      const flat = power.modifiers.map(() => 1);
      const price = auditHandbookRankPrice(ordinary.rank, [
        { ranks: ordinary.rank, baseStep: 1, rankAdjustments: [] },
      ], flat);
      if (price.points === ordinary.cost) {
        comparison = ` São ${price.groups[0].points} PP pelas graduações e ${price.flatPoints} PP de ajustes fixos.`;
      }
    }
    result.push({ ...base, state: "verified",
      message: array.status === "eligible"
        ? `Os membros verificados do arranjo custam ${cost} PP.`
        : `O recorte de Dano de perto custa ${cost} PP.${comparison}` });
  } else {
    result.push({ ...base, state: "not-evaluable",
      message: "reason" in array
        ? array.reason
        : "Esta combinação ainda não foi conferida por completo. Poder salvá-la não confirma que funciona no encontro." });
  }
  return result;
}
