import type { CharacterConstructProfile } from "./types";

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
