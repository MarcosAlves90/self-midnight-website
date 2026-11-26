import type { CharacterDocument } from "@/lib/types/character";
import { validateCharacterBuild } from "@/modules/character-build";
import { projectCharacterToughness } from "@/modules/character-defense";

const defenses = ["aparar", "esquiva", "fortitude", "resistencia", "vontade"] as const;
export type AdvancementLine = { kind: "ability" | "skill" | "defense"; id: string; ranks: number };

export function validateAdvancementLines(value: unknown): AdvancementLine[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 24) throw new Error("Informe de 1 a 24 avanços.");
  const seen = new Set<string>();
  return value.map((row: unknown) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("Avanço inválido.");
    const { kind, id, ranks, ...rest } = row as Record<string, unknown>;
    if (Object.keys(rest).length || (kind !== "ability" && kind !== "skill" && kind !== "defense") ||
      typeof id !== "string" || !id.trim() || id.length > 128 || typeof ranks !== "number" ||
      !Number.isSafeInteger(ranks) || ranks < 1 || ranks > 20) throw new Error("Graduação ou característica inválida.");
    const key = kind + ":" + id;
    if (seen.has(key)) throw new Error("A mesma característica não pode aparecer duas vezes.");
    seen.add(key);
    return { kind, id, ranks };
  });
}

export function advanceCharacterSheet(character: CharacterDocument, lines: AdvancementLine[], previouslyPaid: number) {
  const next = structuredClone(character);
  const budgetOf = (sheet: CharacterDocument) => ({
    powerLevel: sheet.status.powerLevel, extraPoints: sheet.status.extraPoints,
    awardedPowerPoints: sheet.awardedPowerPoints,
    attributes: sheet.attributes, skills: sheet.skills, advantages: sheet.advantages, powers: sheet.powers, assets: sheet.assets,
    defenses: sheet.defenses ?? { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 },
  });
  const previous = validateCharacterBuild(budgetOf(character));
  for (const line of lines) {
    if (line.kind === "ability") {
      const trait = next.attributes.find(({ id }) => id === line.id);
      if (!trait || !Number.isSafeInteger(trait.value + line.ranks)) throw new Error(`attributes.${line.id}: atributo inválido.`);
      trait.value += line.ranks;
    } else if (line.kind === "skill") {
      const trait = next.skills.find(({ id }) => id === line.id);
      if (!trait || trait.isTemplate || !Number.isSafeInteger((trait.value ?? 0) + line.ranks)) throw new Error(`skills.${line.id}: perícia inválida; selecione uma especialização já criada.`);
      trait.value = (trait.value ?? 0) + line.ranks;
    } else {
      if (!defenses.some((id) => id === line.id)) throw new Error(`defenses.${line.id}: defesa inválida.`);
      next.defenses ??= { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 };
      next.defenses[line.id] = (next.defenses[line.id] ?? 0) + line.ranks;
      if (!Number.isSafeInteger(next.defenses[line.id])) throw new Error(`defenses.${line.id}: valor inválido.`);
    }
  }
  const report = validateCharacterBuild(budgetOf(next));
  // The generic build guard compares raw purchased ranks; validate this rule on the
  // effective sheet below instead. All other build errors remain authoritative.
  const error = report.violations.find(({ code, severity }) =>
    code !== "defense.pair-limit" && (severity === "error" || severity === "not-evaluable"),
  );
  if (error) throw new Error(`${error.path} (${error.code}): ${error.message}`);
  // The Handbook PL cap covers the complete skill modifier, including ability rank.
  const attrs = new Map(next.attributes.map(({ id, value }) => [id, value]));
  const skillLimit = next.status.powerLevel + 10;
  const skill = next.skills.find((entry) => !entry.isTemplate &&
    (attrs.get(entry.attribute) ?? 0) + (entry.value ?? 0) + (entry.others ?? 0) > skillLimit);
  if (skill) throw new Error(`skills.${skill.id}: modificador total excede NP + 10.`);
  // Handbook p. 25 caps final defense ranks, not just the purchased ranks in the budget.
  // With no encounter state, the standard sheet projection includes Protection and Defensive Roll.
  const { defenses: projected, total: toughness } = projectCharacterToughness({
    attributes: next.attributes,
    defenses: next.defenses,
    powers: next.powers,
    advantages: next.advantages,
  });
  const defenseLimit = next.status.powerLevel * 2;
  const defensePairs = [
    ["esquiva+resistencia", projected.esquiva.total + toughness],
    ["aparar+resistencia", projected.aparar.total + toughness],
    ["fortitude+vontade", projected.fortitude.total + projected.vontade.total],
  ] as const;
  for (const [pair, total] of defensePairs) {
    if (total > defenseLimit) {
      throw new Error(`defenses.${pair}: total projetado ${total} excede 2x NP (${defenseLimit}).`);
    }
  }
  const cost = report.budget.totalSpent - previous.budget.totalSpent;
  const available = Math.min(previous.budget.remaining, (character.awardedPowerPoints ?? 0) - previouslyPaid);
  if (!Number.isSafeInteger(cost) || cost < 0 || cost > available) throw new Error("budget.remaining: Power Points concedidos insuficientes.");
  return { sheet: next, cost, availableAfter: available - cost, spentAfter: previouslyPaid + cost };
}
