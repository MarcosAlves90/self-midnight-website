import { calculatePowerCostDomain } from "./power-cost";
import { getPowerEffectProfile } from "./power-effect-profile";
import type { Power } from "./types";

export interface VerifiedStaticDamageProfile {
  id: string;
  name: string;
  rank: number;
  cost: number;
  action: "padrao";
  range: "perto";
  duration: "instantaneo";
  resistance: "Resistência";
  resistanceDC: number;
  target: "um alvo";
}

export type StaticArrayReview =
  | { status: "not-an-array" }
  | { status: "not-evaluable" | "ineligible"; reason: string }
  | {
      status: "eligible";
      primaryBudget: number;
      constructionCost: number;
      members: readonly VerifiedStaticDamageProfile[];
    };

const verifiedFlatExtras = new Set(["acurado", "alcance", "penetrante"]);
const displayOptions = new Set([
  "rank",
  "customName",
  "description",
  "action",
  "range",
  "duration",
  "ppCost",
]);

export function reviewDirectDamageMember(
  power: Power,
): VerifiedStaticDamageProfile | undefined {
  try {
    if (power.effects.length !== 1 || power.effects[0].id !== "dano") return;
    const effect = power.effects[0];
    const profile = getPowerEffectProfile(power, effect.id);
    const options = power.effectOptions?.[effect.id] ?? {};
    if (
      Object.keys(power.effectOptions ?? {}).some((id) => id !== effect.id) ||
      Object.keys(options).some((key) => !displayOptions.has(key)) ||
      (options.ppCost !== undefined && options.ppCost !== 1) ||
      effect.baseCost !== 1 ||
      effect.category !== "ataque" ||
      profile.action !== "padrao" ||
      profile.range !== "perto" ||
      profile.duration !== "instantaneo" ||
      !Number.isSafeInteger(profile.rank) ||
      profile.rank < 1 ||
      !Number.isSafeInteger(profile.rank + 15)
    )
      return;

    // Limit to known +1 flat entries with one rank per application. The
    // general builder interprets configured rank/cost differently in some
    // profiles; never treat a guessed price as a verified array budget.
    let flatCost = 0;
    let penetratingRank = 0;
    for (const entry of power.modifiers) {
      const modifier = entry.modifier;
      const targets = entry.appliesTo ?? modifier.appliesTo;
      if (
        !verifiedFlatExtras.has(entry.modifierId) ||
        entry.modifierId !== modifier.id ||
        modifier.type !== "extra" ||
        modifier.costPerRank !== 1 ||
        modifier.isFlat !== true ||
        (modifier.pricingByEffect &&
          Object.keys(modifier.pricingByEffect).length > 0) ||
        (targets && (targets.length !== 1 || targets[0] !== effect.id)) ||
        Object.keys(entry.options ?? {}).some(
          (key) => key !== "rank" && key !== "costPerRank",
        ) ||
        (entry.options?.rank !== undefined && entry.options.rank !== 1) ||
        (entry.options?.costPerRank !== undefined &&
          entry.options.costPerRank !== 1)
      )
        return;
      flatCost += 1;
      if (entry.modifierId === "penetrante") penetratingRank += 1;
    }
    const cost = profile.rank + flatCost;
    if (
      penetratingRank > profile.rank ||
      !Number.isSafeInteger(cost) ||
      calculatePowerCostDomain(
        power.effects,
        power.modifiers,
        power.effectOptions ?? {},
        power.rank,
      ) !== cost
    )
      return;

    return {
      id: power.id,
      name: power.name,
      rank: profile.rank,
      cost,
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
      resistance: "Resistência",
      resistanceDC: 15 + profile.rank,
      target: "um alvo",
    };
  } catch {
    return undefined;
  }
}

export function reviewStaticDamageArray(power: Power): StaticArrayReview {
  if (
    power.alternatives === undefined ||
    (Array.isArray(power.alternatives) && power.alternatives.length === 0)
  ) {
    return { status: "not-an-array" };
  }
  if (
    !Array.isArray(power.alternatives) ||
    [power, ...power.alternatives].some(
      (member) =>
        !member ||
        typeof member.id !== "string" ||
        !member.id.trim() ||
        !Array.isArray(member.effects) ||
        !Array.isArray(member.modifiers) ||
        member.modifiers.some((entry) => !entry || typeof entry !== "object"),
    )
  ) {
    return {
      status: "not-evaluable",
      reason: "Estrutura de arranjo não reconhecida.",
    };
  }
  const members = [power, ...power.alternatives];
  if (
    members.some((member) =>
      member.modifiers.some(
        (modifier) => modifier.modifierId === "efeito-alternativo-dinamico",
      ),
    )
  ) {
    return {
      status: "not-evaluable",
      reason: "Arranjo dinâmico exige validação e reserva próprias.",
    };
  }
  if (
    power.alternatives.some(
      (member) =>
        member.alternatives !== undefined &&
        !Array.isArray(member.alternatives),
    )
  ) {
    return {
      status: "not-evaluable",
      reason: "Estrutura de arranjo não reconhecida.",
    };
  }
  if (power.alternatives.some((member) => member.alternatives?.length)) {
    return {
      status: "not-evaluable",
      reason: "Arranjos aninhados não são avaliados aqui.",
    };
  }
  if (new Set(members.map(({ id }) => id)).size !== members.length) {
    return {
      status: "ineligible",
      reason: "Cada membro precisa de identificador único.",
    };
  }
  for (const member of members) {
    try {
      if (
        member.effects.some(
          (effect) =>
            getPowerEffectProfile(member, effect.id).duration === "permanente",
        )
      ) {
        return {
          status: "ineligible",
          reason:
            "Efeitos Permanentes não podem participar de um Arranjo Alternativo.",
        };
      }
    } catch {
      return {
        status: "not-evaluable",
        reason: "Configuração de efeito inválida ou sem perfil verificável.",
      };
    }
  }

  const profiles = members.map(reviewDirectDamageMember);
  if (profiles.some((profile) => profile === undefined)) {
    return {
      status: "not-evaluable",
      reason:
        "Só Dano Direto simples de perto e extras auditados são avaliados nesta etapa.",
    };
  }
  const [primary, ...alternatives] = profiles as VerifiedStaticDamageProfile[];
  if (alternatives.some((member) => member.cost > primary.cost)) {
    return {
      status: "ineligible",
      reason:
        "Um alternativo custa mais que o arranjo principal, antes da tarifa do Alternativo.",
    };
  }
  const constructionCost = primary.cost + alternatives.length;
  if (!Number.isSafeInteger(constructionCost)) {
    return {
      status: "not-evaluable",
      reason: "Custo do arranjo excede a precisão segura.",
    };
  }
  return {
    status: "eligible",
    primaryBudget: primary.cost,
    constructionCost,
    members: [primary, ...alternatives],
  };
}

export function selectVerifiedStaticPreview(
  review: StaticArrayReview,
  memberId: string,
) {
  return review.status === "eligible"
    ? review.members.find((member) => member.id === memberId)
    : undefined;
}
