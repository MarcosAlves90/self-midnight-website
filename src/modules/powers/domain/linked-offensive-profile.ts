import { AFLICAO_GRAU_1_CONDICOES, AFLICAO_GRAU_2_CONDICOES, AFLICAO_GRAU_3_CONDICOES } from "@/lib/powers/effect-constants";
import { getPowerEffectProfile } from "./power-effect-profile";
import type { Power } from "./types";

const linkedId = "ligado";
const rangeIncrease = "distancia-aumentada";
const simpleTraits = new Set([
  "FOR", "VIG", "AGI", "DES", "LUT", "INT", "PRO", "PRE",
  "forca", "vigor", "agilidade", "destreza", "luta", "intelecto", "prontidao", "presenca",
  "esquiva", "aparar", "fortitude", "resistencia", "vontade",
]);
const conditions = [["aflicaoGrau1", AFLICAO_GRAU_1_CONDICOES],
  ["aflicaoGrau2", AFLICAO_GRAU_2_CONDICOES], ["aflicaoGrau3", AFLICAO_GRAU_3_CONDICOES]] as const;
type EffectId = "dano" | "aflicao" | "enfraquecer";
type Defense = "resistencia" | "fortitude" | "vontade";

export interface LinkedOffensiveComponent {
  effectId: EffectId;
  rank: number;
  defense: Defense;
  difficulty: number;
}

export type LinkedOffensiveReview =
  | { status: "ordinary" }
  | { status: "unsupported"; reason: string }
  | {
      status: "verified";
      range: "perto" | "distancia";
      action: "padrao";
      components: readonly LinkedOffensiveComponent[];
      /** Equal defenses share a d20; each component keeps its own DC. */
      resistanceGroups: readonly { defense: Defense; effectIds: readonly EffectId[] }[];
    };

export function hasLinkedOffensiveModifier(power: Power): boolean {
  return power.modifiers.some(({ modifierId }) => modifierId === linkedId);
}

export function assertIndividualOffensiveUseAvailable(power: Power): void {
  if (hasLinkedOffensiveModifier(power))
    throw new Error("Use o poder Ligado como um único ataque; seus componentes não funcionam isoladamente.");
}

function unsupported(reason: string): LinkedOffensiveReview {
  return { status: "unsupported", reason };
}

/** Mortality, condition resolution and how a hit is adjudicated belong to the
 * encounter engine; this is only a conservative purchase/profile boundary.
 * Deluxe Hero's Handbook, p. 194 (Linked), pp. 149–150, 156–157, 186–187. */
export function reviewLinkedOffensivePower(power: Power): LinkedOffensiveReview {
  const links = power.modifiers.filter((entry) => entry.modifierId === linkedId);
  if (!links.length) return { status: "ordinary" };
  if (links.length !== 1 || power.alternatives?.length || power.effects.length < 2 || power.effects.length > 3)
    return unsupported("Ligado exige um único conjunto de efeitos distintos no mesmo poder.");
  const link = links[0];
  const ids = power.effects.map(({ id }) => id);
  const distinct = new Set(ids);
  const scope = link.appliesTo ?? link.modifier.appliesTo;
  if (distinct.size !== ids.length || (scope?.length &&
      (scope.length !== ids.length || new Set(scope).size !== ids.length || !scope.every((id) => distinct.has(id)))))
    return unsupported("Cada efeito do conjunto Ligado deve participar uma única vez.");
  if (link.modifier.id !== linkedId || link.modifier.type !== "extra" ||
      link.modifier.costPerRank !== 0 || link.modifier.isFlat !== true ||
      Object.keys(link.options ?? {}).length || Object.keys(link.modifier.pricingByEffect ?? {}).length)
    return unsupported("O custo do vínculo Ligado precisa ser fixo e igual a zero.");
  if (power.modifiers.some(({ modifierId }) => modifierId !== linkedId && modifierId !== rangeIncrease))
    return unsupported("O recorte Ligado não combina outros modificadores ofensivos.");
  let range: "perto" | "distancia" | undefined;
  const components: LinkedOffensiveComponent[] = [];
  const declaredSkills = new Set(power.effects.map(({ id }) => power.effectOptions?.[id]?.attackProfileSkillId).filter((id) => id !== undefined));
  if (declaredSkills.size > 1) return unsupported("Ataques Ligados devem compartilhar o mesmo perfil de ataque.");

  for (const effect of power.effects) {
    if (effect.id !== "dano" && effect.id !== "aflicao" && effect.id !== "enfraquecer")
      return unsupported("Somente Dano, Aflição e Enfraquecer são avaliados.");
    let profile;
    try {
      profile = getPowerEffectProfile(power, effect.id);
    } catch {
      return unsupported("Perfil de efeito Ligado não reconhecido.");
    }
    if (profile.action !== "padrao" || profile.duration !== "instantaneo" ||
        (profile.range !== "perto" && profile.range !== "distancia") ||
        !Number.isSafeInteger(profile.rank) || profile.rank < 1)
      return unsupported("Cada efeito deve ser instantâneo, de ação padrão e contra um único alvo.");
    if (range !== undefined && profile.range !== range)
      return unsupported("Todos os efeitos Ligados devem ter o mesmo alcance.");
    range = profile.range;
    if (effect.category !== "ataque" || effect.baseCost !== 1 || effect.range !== "perto" ||
        effect.duration !== "instantaneo" || effect.action !== "padrao")
      return unsupported("O perfil Ligado exige efeitos básicos de origem canônica.");
    const options = power.effectOptions?.[effect.id] ?? {};
    const ranged = power.modifiers.filter((item) => {
      const scope = item.appliesTo ?? item.modifier.appliesTo;
      return item.modifierId === rangeIncrease && (!scope?.length || scope.includes(effect.id));
    });
    if (profile.range === "distancia" ? ranged.length !== 1 : ranged.length !== 0)
      return unsupported("Alcance à distância exige uma compra para cada efeito.");
    if (ranged.some((item) => item.modifier.id !== rangeIncrease || item.modifier.type !== "extra" ||
          item.modifier.costPerRank !== 1 || item.modifier.isFlat === true ||
          Object.keys(item.modifier.pricingByEffect ?? {}).length ||
          Object.keys(item.options ?? {}).some((key) => key !== "rank") ||
          (item.options?.rank !== undefined && item.options.rank !== profile.rank)))
      return unsupported("Distância Aumentada precisa cobrir toda a graduação de cada efeito.");
    const fields = new Set(["rank", "customName", "description", "action", "range", "duration", "attackProfileSkillId"]);
    if (effect.id === "enfraquecer") {
      fields.add("enfraquecerAlvo");
      fields.add("enfraquecerResistencia");
      if (options.enfraquecerResistencia !== undefined && options.enfraquecerResistencia !== "fortitude")
        return unsupported("Enfraquecer no recorte Ligado mantém Fortitude.");
      if (typeof options.enfraquecerAlvo !== "string" || !simpleTraits.has(options.enfraquecerAlvo))
        return unsupported("Escolha um atributo ou defesa individual para Enfraquecer.");
    }
    if (effect.id === "aflicao") {
      fields.add("aflicaoResistencia");
      for (const [key, choices] of conditions) {
        fields.add(key);
        if (options[key] !== undefined && !choices.some((choice) => choice.id === options[key]))
          return unsupported("Configure condições verificadas para a Aflição.");
      }
    }
    if (Object.keys(options).some((key) => !fields.has(key)))
      return unsupported("Há opções de efeito fora do recorte Ligado.");

    const save = effect.id === "aflicao" ? options?.aflicaoResistencia :
      effect.id === "enfraquecer" ? options?.enfraquecerResistencia : undefined;
    if (save !== undefined && save !== "fortitude" && save !== "vontade")
      return unsupported("Defesa de resistência não reconhecida para Ligado.");
    const defense: Defense = effect.id === "dano" ? "resistencia" : save === "vontade" ? "vontade" : "fortitude";
    const difficulty = profile.rank + (effect.id === "dano" ? 15 : 10);
    if (!Number.isSafeInteger(difficulty)) return unsupported("Graduação de efeito Ligado inválida.");
    components.push({ effectId: effect.id, rank: profile.rank, defense, difficulty });
  }

  const groups = new Map<Defense, EffectId[]>();
  for (const { defense, effectId } of components)
    groups.set(defense, [...(groups.get(defense) ?? []), effectId]);
  return {
    status: "verified", range: range!, action: "padrao", components,
    resistanceGroups: [...groups].map(([defense, effectIds]) => ({ defense, effectIds })),
  };
}
