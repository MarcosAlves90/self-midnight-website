import { CONSTRUCT_BUYBACK_ABILITIES, type CharacterConstructProfile } from "./types";

export interface ConstructProfileValidationViolation {
  code: string;
  path: string;
  severity: "error";
  message: string;
}

const CONSTRUCT_ABSENT_ABILITIES = [
  "intellect-presence",
  "strength-agility",
] as const satisfies readonly CharacterConstructProfile["absentAbilities"][];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getConstructProfileViolations(
  profile: unknown,
  path = "constructProfile",
): ConstructProfileValidationViolation[] {
  const violations: ConstructProfileValidationViolation[] = [];
  if (!isObject(profile)) {
    return [
      {
        code: "construct.profile-invalid",
        path,
        severity: "error",
        message: "deve ser um objeto de perfil de Construct",
      },
    ];
  }

  if (profile.kind !== "construct") {
    violations.push({
      code: "construct.kind-invalid",
      path: `${path}.kind`,
      severity: "error",
      message: "deve ser construct",
    });
  }
  if (!CONSTRUCT_ABSENT_ABILITIES.includes(profile.absentAbilities as never)) {
    violations.push({
      code: "construct.absent-abilities-invalid",
      path: `${path}.absentAbilities`,
      severity: "error",
      message:
        "deve declarar intellect-presence ou strength-agility como o par de habilidades ausente",
    });
  }
  if (profile.restoredAbilities !== undefined) {
    const selected = profile.restoredAbilities;
    const group = CONSTRUCT_ABSENT_ABILITIES.includes(profile.absentAbilities as never)
      ? CONSTRUCT_BUYBACK_ABILITIES[profile.absentAbilities as CharacterConstructProfile["absentAbilities"]] as readonly string[]
      : [];
    if (!Array.isArray(selected) || selected.length > group.length ||
        Array.from(selected).some((id) => typeof id !== "string" || !group.includes(id)) ||
        new Set(selected).size !== selected.length) {
      violations.push({ code: "construct.restore-abilities-invalid", path: `${path}.restoredAbilities`,
        severity: "error", message: "escolha habilidades ausentes distintas; Vigor não pode ser comprado" });
    }
  }
  if (profile.noStamina !== true) {
    violations.push({
      code: "construct.no-stamina-required",
      path: `${path}.noStamina`,
      severity: "error",
      message: "deve ser true porque Construct não possui Stamina",
    });
  }
  if (profile.fortitudeImmunity !== true) {
    violations.push({
      code: "construct.fortitude-immunity-required",
      path: `${path}.fortitudeImmunity`,
      severity: "error",
      message:
        "deve ser true porque Construct é imune a efeitos de Fortitude, salvo efeitos que afetem objetos",
    });
  }
  return violations;
}

/** A zero cost at the missing rank is still absent. A restored trait must buy at least one rank. */
export function getConstructBuybackRankViolations(
  profile: CharacterConstructProfile,
  attributes: readonly { id: string; value: number }[],
  path = "attributes",
): ConstructProfileValidationViolation[] {
  if (getConstructProfileViolations(profile).length) return [];
  return (profile.restoredAbilities ?? []).flatMap((abilityId) => {
    const ranks = attributes.filter((attribute) => attribute.id === abilityId);
    if (ranks.length === 1 && Number.isSafeInteger(ranks[0].value) && ranks[0].value >= -4) return [];
    return [{ code: "construct.restore-rank-invalid", path: `${path}.${abilityId}`, severity: "error",
      message: "uma habilidade restaurada exige uma graduação inteira de -4 ou maior" }];
  });
}
