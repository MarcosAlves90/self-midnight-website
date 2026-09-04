import type { D20Roller } from "../../check-resolution";
import {
  applyAfflictionStage,
  type AfflictionStage,
  type AfflictionStageResult,
} from "../../combat-consequences";
import type { SavingThrowKind } from "../../combat-resolution";
import type { EncounterState } from "../../encounter-state";
import {
  getPowerEffectProfile,
  type EffectOptions,
  type Power,
} from "../../powers";
import type { SessionState } from "../../session-state";
import {
  type PowerSavingThrowRule,
  type PowerSavingThrowUseRequest,
} from "./execute-power-saving-throw";
import {
  executePowerSavingThrowWithSession,
  type PowerSavingThrowWithSessionResult,
} from "./execute-power-saving-throw-with-session";
import {
  AFLICAO_GRAU_1_CONDICOES,
  AFLICAO_GRAU_2_CONDICOES,
  AFLICAO_GRAU_3_CONDICOES,
} from "@/lib/powers/effect-constants";

export type PowerAfflictionUseRequest = Omit<
  PowerSavingThrowUseRequest,
  "rule"
> & {
  rule: Omit<PowerSavingThrowRule, "save">;
};

export interface PowerSavingThrowWithAfflictionRequest {
  use: PowerAfflictionUseRequest;
  conditionInstanceIdPrefix: string;
}

export interface PowerSavingThrowWithAfflictionResult {
  request: PowerSavingThrowWithAfflictionRequest;
  use: PowerSavingThrowWithSessionResult;
  stages: readonly AfflictionStage[];
  application: AfflictionStageResult;
}

const STAGE_OPTIONS = [
  { failureDegree: 1, key: "aflicaoGrau1", options: AFLICAO_GRAU_1_CONDICOES },
  { failureDegree: 2, key: "aflicaoGrau2", options: AFLICAO_GRAU_2_CONDICOES },
  { failureDegree: 3, key: "aflicaoGrau3", options: AFLICAO_GRAU_3_CONDICOES },
] as const;
const CUMULATIVE_MODIFIER_ID = "cumulativo";

type AfflictionResistance = Extract<SavingThrowKind, "fortitude" | "vontade">;

function assertNonEmpty(
  value: unknown,
  message: string,
): asserts value is string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertOwnProperties(
  value: object,
  fields: readonly string[],
  message: string,
): void {
  if (
    fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))
  ) {
    throw new Error(message);
  }
}

function validateRequest(request: PowerSavingThrowWithAfflictionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power saving affliction request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "conditionInstanceIdPrefix"],
    "power saving affliction request fields must be own properties",
  );
  assertNonEmpty(
    request.conditionInstanceIdPrefix,
    "condition instance id prefix must not be empty",
  );
}

function getEffectOptions(power: Power, effectId: string): EffectOptions {
  return power.effectOptions?.[effectId] ?? {};
}

function hasPowerModifier(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return power.modifiers.some((modifier) => {
    if (modifier.modifierId !== modifierId) return false;
    const appliesTo = modifier.appliesTo ?? modifier.modifier.appliesTo;
    return appliesTo === undefined || appliesTo.includes(effectId);
  });
}

function readResistance(options: EffectOptions): AfflictionResistance {
  const resistance = options.aflicaoResistencia;
  if (resistance === undefined) return "fortitude";
  if (resistance === "fortitude" || resistance === "vontade") {
    return resistance;
  }
  throw new Error("affliction resistance option is invalid");
}

function readConditionId(
  options: EffectOptions,
  key: string,
  choices: readonly { id: string; label: string }[],
): { id: string; label: string } {
  const selected = options[key];
  if (selected === undefined) return choices[0];
  if (typeof selected !== "string") {
    throw new Error("affliction condition option is invalid");
  }
  const choice = choices.find((item) => item.id === selected);
  if (choice === undefined) {
    throw new Error("affliction condition option is invalid");
  }
  return choice;
}

function createStages(
  power: Power,
  effectId: string,
  targetId: string,
  conditionInstanceIdPrefix: string,
): { save: AfflictionResistance; stages: AfflictionStage[] } {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "aflicao") {
    throw new Error("power effect is not an affliction");
  }

  const options = getEffectOptions(power, effectId);
  const save = readResistance(options);
  const stages = STAGE_OPTIONS.map(
    ({ failureDegree, key, options: choices }) => {
      const choice = readConditionId(options, key, choices);
      return {
        failureDegree,
        condition: {
          id: `${conditionInstanceIdPrefix}:degree-${failureDegree}`,
          participantId: targetId,
          conditionId: choice.id,
          label: choice.label,
          components: ["condition"],
          source: `power:${power.id}:effect:${effectId}`,
          stage: failureDegree,
        },
      };
    },
  );

  return { save, stages };
}

export function executePowerSavingThrowWithAffliction(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowWithAfflictionRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithAfflictionResult {
  validateRequest(request);
  const { save, stages } = createStages(
    request.use.power,
    request.use.rule.effectId,
    request.use.targetId,
    request.conditionInstanceIdPrefix,
  );
  const use = executePowerSavingThrowWithSession(
    encounter,
    session,
    {
      ...request.use,
      rule: { ...request.use.rule, save },
    },
    rollD20,
  );
  const application = applyAfflictionStage(
    use.session,
    use.execution.resolution,
    stages,
    {
      cumulative: hasPowerModifier(
        request.use.power,
        request.use.rule.effectId,
        CUMULATIVE_MODIFIER_ID,
      ),
    },
  );

  return { request, use, stages, application };
}
