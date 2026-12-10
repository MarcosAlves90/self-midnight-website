import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { isEncounterMinion } from "../../encounter-state/domain/takedown";
import type {
  CheckModifier,
  CheckTarget,
  D20Roller,
} from "../../check-resolution";
import {
  applyAfflictionStage,
  type AfflictionStage,
  type AfflictionStageResult,
} from "../../combat-consequences";
import {
  resolveSavingThrow,
  type SavingThrowKind,
  type SavingThrowRequest,
  type SavingThrowResolution,
} from "../../combat-resolution";
import type { EncounterState } from "../../encounter-state";
import type { Attribute, Skill } from "@/lib/types/character";
import {
  resolveCharacterSkillCheckOutcome,
  type CharacterSkillCheckOutcome,
} from "../../skill-resolution";
import {
  getPowerEffectProfile,
  type EffectOptions,
  type Power,
} from "../../powers";
import {
  applySessionEvent,
  consumeTemporaryModifiersForCheck,
  type ConditionInstance,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import { type PowerSavingThrowRule } from "./execute-power-saving-throw";
import {
  executePowerSavingThrowWithSession,
  executePowerSavingThrowWithSessionOutcome,
  type PowerSavingThrowWithSessionAutomaticFailureResult,
  type PowerSavingThrowWithSessionRequest,
  type PowerSavingThrowWithSessionResult,
} from "./execute-power-saving-throw-with-session";
import {
  AFLICAO_GRAU_1_CONDICOES,
  AFLICAO_GRAU_2_CONDICOES,
  AFLICAO_GRAU_3_CONDICOES,
} from "@/lib/powers/effect-constants";
import {
  countModifierApplications,
  getAfflictionMaximumDegree,
} from "../../powers/domain/modifier-applications";

export type PowerAfflictionUseRequest = Omit<
  PowerSavingThrowWithSessionRequest,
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

export interface PowerSavingThrowWithAfflictionAutomaticFailureResult extends Omit<
  PowerSavingThrowWithAfflictionResult,
  "use" | "application"
> {
  kind: "automatic-failure";
  use: PowerSavingThrowWithSessionAutomaticFailureResult;
  application: null;
  consequence: "not-applied";
  explanation: string;
}

export type PowerSavingThrowWithAfflictionOutcomeResult =
  | { kind: "resolved"; use: PowerSavingThrowWithAfflictionResult }
  | PowerSavingThrowWithAfflictionAutomaticFailureResult;

export interface ProgressiveAfflictionSaveRequest {
  power: Power;
  actorId: string;
  targetId: string;
  effectId: string;
  modifiers: readonly CheckModifier[];
  difficulty?: CheckTarget & { kind: "cd" };
  conditionInstanceIdPrefix: string;
}

export interface ProgressiveAfflictionSaveResult {
  request: ProgressiveAfflictionSaveRequest;
  powerId: string;
  effectId: string;
  effect: ReturnType<typeof getPowerEffectProfile>;
  resolution: SavingThrowResolution;
  session: SessionState;
  events: readonly SessionEvent[];
  status: "ended" | "progressed" | "maintained";
  stage: AfflictionStage | null;
}

export interface AfflictionRecoverySaveRequest {
  power: Power;
  actorId: string;
  targetId: string;
  effectId: string;
  modifiers: readonly CheckModifier[];
  difficulty?: CheckTarget & { kind: "cd" };
}

export interface AfflictionRecoverySaveResult {
  request: AfflictionRecoverySaveRequest;
  powerId: string;
  effectId: string;
  effect: ReturnType<typeof getPowerEffectProfile>;
  resolution: SavingThrowResolution;
  session: SessionState;
  events: readonly SessionEvent[];
  status: "ended" | "maintained";
  stage: AfflictionStage | null;
}

export type AfflictionThirdDegreeRecovery =
  | { kind: "time"; minutes: number }
  | {
      kind: "treatment";
      actorId: string;
      skills: readonly Skill[];
      attributes: readonly Attribute[];
      modifiers?: readonly CheckModifier[];
    };

export interface AfflictionThirdDegreeRecoveryRequest {
  power: Power;
  targetId: string;
  effectId: string;
  recovery: AfflictionThirdDegreeRecovery;
}

export interface AfflictionThirdDegreeRecoveryResult {
  request: AfflictionThirdDegreeRecoveryRequest;
  powerId: string;
  effectId: string;
  effect: ReturnType<typeof getPowerEffectProfile>;
  resolution: CharacterSkillCheckOutcome | null;
  status: "ended" | "maintained";
  stage: AfflictionStage | null;
  session: SessionState;
  events: readonly SessionEvent[];
}

export interface AfflictionThirdDegreeRecoveryContext {
  effect: ReturnType<typeof getPowerEffectProfile>;
  conditions: readonly ConditionInstance[];
  stage: number;
}

const STAGE_OPTIONS = [
  { failureDegree: 1, key: "aflicaoGrau1", options: AFLICAO_GRAU_1_CONDICOES },
  { failureDegree: 2, key: "aflicaoGrau2", options: AFLICAO_GRAU_2_CONDICOES },
  { failureDegree: 3, key: "aflicaoGrau3", options: AFLICAO_GRAU_3_CONDICOES },
] as const;
const CUMULATIVE_MODIFIER_ID = "cumulativo";
const EXTRA_CONDITION_MODIFIER_ID = "condicao-extra";
const LIMITED_DEGREE_MODIFIER_ID = "grau-limitado";
const INSTANT_RECOVERY_MODIFIER_ID = "recuperacao-instantanea";
const SLEEP_MODIFIER_ID = "sonifero";
const TREATMENT_SKILL_ID = "TRATAMENTO";

export type AfflictionResistance = Extract<
  SavingThrowKind,
  "fortitude" | "vontade"
>;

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

function getAfflictionConditionDuration(
  power: Power,
  effectId: string,
  effectDuration: ReturnType<typeof getPowerEffectProfile>["duration"],
): ConditionInstance["duration"] {
  if (
    effectDuration !== "instantaneo" ||
    !hasPowerModifier(power, effectId, INSTANT_RECOVERY_MODIFIER_ID)
  ) {
    return undefined;
  }
  return { kind: "rounds", remaining: 1 };
}

function validateProgressiveRequest(
  request: ProgressiveAfflictionSaveRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("progressive affliction request must be an object");
  }
  assertOwnProperties(
    request,
    [
      "power",
      "actorId",
      "targetId",
      "effectId",
      "modifiers",
      "conditionInstanceIdPrefix",
    ],
    "progressive affliction request fields must be own properties",
  );
  if (
    Object.prototype.hasOwnProperty.call(request, "difficulty") === false &&
    "difficulty" in request
  ) {
    throw new Error(
      "progressive affliction request fields must be own properties",
    );
  }
  assertNonEmpty(
    request.actorId,
    "progressive affliction actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "progressive affliction target id must not be empty",
  );
  assertNonEmpty(
    request.effectId,
    "progressive affliction effect id must not be empty",
  );
  assertNonEmpty(
    request.conditionInstanceIdPrefix,
    "progressive affliction condition instance id prefix must not be empty",
  );
  if (!Array.isArray(request.modifiers)) {
    throw new Error("progressive affliction modifiers must be a list");
  }
}

function validateRecoveryRequest(request: AfflictionRecoverySaveRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("affliction recovery request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targetId", "effectId", "modifiers"],
    "affliction recovery request fields must be own properties",
  );
  if (
    Object.prototype.hasOwnProperty.call(request, "difficulty") === false &&
    "difficulty" in request
  ) {
    throw new Error(
      "affliction recovery request fields must be own properties",
    );
  }
  assertNonEmpty(
    request.actorId,
    "affliction recovery actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "affliction recovery target id must not be empty",
  );
  assertNonEmpty(
    request.effectId,
    "affliction recovery effect id must not be empty",
  );
  if (!Array.isArray(request.modifiers)) {
    throw new Error("affliction recovery modifiers must be a list");
  }
}

function validateThirdDegreeRecoveryRequest(
  request: AfflictionThirdDegreeRecoveryRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error(
      "affliction third-degree recovery request must be an object",
    );
  }
  assertOwnProperties(
    request,
    ["power", "targetId", "effectId", "recovery"],
    "affliction third-degree recovery request fields must be own properties",
  );
  assertNonEmpty(
    request.targetId,
    "affliction third-degree recovery target id must not be empty",
  );
  assertNonEmpty(
    request.effectId,
    "affliction third-degree recovery effect id must not be empty",
  );
  if (
    typeof request.recovery !== "object" ||
    request.recovery === null ||
    Array.isArray(request.recovery)
  ) {
    throw new Error(
      "affliction third-degree recovery method must be an object",
    );
  }

  if (request.recovery.kind === "time") {
    assertOwnProperties(
      request.recovery,
      ["kind", "minutes"],
      "affliction third-degree time recovery fields must be own properties",
    );
    if (
      typeof request.recovery.minutes !== "number" ||
      !Number.isFinite(request.recovery.minutes) ||
      request.recovery.minutes < 0
    ) {
      throw new Error(
        "affliction third-degree recovery minutes must be a non-negative number",
      );
    }
    return;
  }

  if (request.recovery.kind !== "treatment") {
    throw new Error("affliction third-degree recovery method is invalid");
  }
  assertOwnProperties(
    request.recovery,
    ["kind", "actorId", "skills", "attributes"],
    "affliction third-degree treatment recovery fields must be own properties",
  );
  assertNonEmpty(
    request.recovery.actorId,
    "affliction third-degree treatment actor id must not be empty",
  );
  if (!Array.isArray(request.recovery.skills)) {
    throw new Error("affliction third-degree treatment skills must be a list");
  }
  if (!Array.isArray(request.recovery.attributes)) {
    throw new Error(
      "affliction third-degree treatment attributes must be a list",
    );
  }
  if (
    request.recovery.modifiers !== undefined &&
    !Array.isArray(request.recovery.modifiers)
  ) {
    throw new Error(
      "affliction third-degree treatment modifiers must be a list",
    );
  }
}

export function getAfflictionConditions(
  state: SessionState,
  targetId: string,
  source: string | undefined,
): readonly ConditionInstance[] {
  if (source === undefined) return [];
  return (
    state.participants[targetId]?.conditions.filter(
      (condition) => condition.source === source,
    ) ?? []
  );
}

function getConditionStage(condition: ConditionInstance): number {
  return condition.stage ?? 1;
}

function removeConditions(
  session: SessionState,
  targetId: string,
  conditions: readonly ConditionInstance[],
): { session: SessionState; events: SessionEvent[] } {
  let nextSession = session;
  const events: SessionEvent[] = [];
  for (const condition of conditions) {
    const event: SessionEvent = {
      type: "remove-condition",
      participantId: targetId,
      conditionInstanceId: condition.id,
    };
    const removed = applySessionEvent(nextSession, event);
    nextSession = removed.state;
    if (removed.changed) events.push(event);
  }
  return { session: nextSession, events };
}

export function getAfflictionThirdDegreeRecoveryContext(
  session: SessionState,
  power: Power,
  effectId: string,
  targetId: string,
): AfflictionThirdDegreeRecoveryContext {
  if (!hasSessionParticipant(session, targetId)) {
    throw new Error(
      "affliction third-degree recovery target must be a session participant",
    );
  }

  const effect = getPowerEffectProfile(power, effectId);
  if (effect.effectId !== "aflicao") {
    throw new Error("power effect is not an affliction");
  }

  const source = `power:${power.id}:effect:${effectId}`;
  const conditions = getAfflictionConditions(session, targetId, source);
  if (conditions.length === 0) {
    throw new Error(
      "affliction third-degree recovery target has no active condition",
    );
  }

  const stage = conditions.reduce(
    (highest, condition) => Math.max(highest, getConditionStage(condition)),
    0,
  );
  if (stage < 3) {
    throw new Error(
      "affliction third-degree recovery requires a third-degree condition",
    );
  }

  return { effect, conditions, stage };
}

export function removeAfflictionRecoveryConditions(
  session: SessionState,
  targetId: string,
  conditions: readonly ConditionInstance[],
): { session: SessionState; events: SessionEvent[] } {
  return removeConditions(session, targetId, conditions);
}

function hasSessionParticipant(
  session: SessionState,
  participantId: string,
): boolean {
  return Object.prototype.hasOwnProperty.call(
    session.participants,
    participantId,
  );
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

function readExtraConditionIds(
  options: EffectOptions,
  key: string,
  choices: readonly { id: string; label: string }[],
  count: number,
): readonly { id: string; label: string }[] {
  const selected = options[key];
  if (count === 0) {
    if (selected !== undefined) {
      throw new Error("affliction extra condition requires modifier");
    }
    return [];
  }
  if (selected === undefined) {
    return Array.from({ length: count }, () => choices[0]);
  }
  if (!Array.isArray(selected) || selected.length !== count) {
    throw new Error(
      "affliction extra condition options must match modifier count",
    );
  }
  return selected.map((value) => {
    if (typeof value !== "string") {
      throw new Error("affliction extra condition option is invalid");
    }
    const choice = choices.find((item) => item.id === value);
    if (choice === undefined) {
      throw new Error("affliction extra condition option is invalid");
    }
    return choice;
  });
}

export function createAfflictionStages(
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
  const extraConditionCount = countModifierApplications(
    power.modifiers,
    effectId,
    EXTRA_CONDITION_MODIFIER_ID,
  );
  const limitedDegreeApplications = countModifierApplications(
    power.modifiers,
    effectId,
    LIMITED_DEGREE_MODIFIER_ID,
  );
  const maxFailureDegree = getAfflictionMaximumDegree(
    limitedDegreeApplications,
  );
  const conditionDuration = getAfflictionConditionDuration(
    power,
    effectId,
    profile.duration,
  );
  const stages = STAGE_OPTIONS.map(
    ({ failureDegree, key, options: choices }) => {
      const selectedChoice = readConditionId(options, key, choices);
      const choice =
        failureDegree === 3 &&
        selectedChoice.id === "incapacitado" &&
        hasPowerModifier(power, effectId, SLEEP_MODIFIER_ID)
          ? (choices.find((item) => item.id === "adormecido") ?? selectedChoice)
          : selectedChoice;
      const additionalChoices = readExtraConditionIds(
        options,
        `${key}Extras`,
        choices,
        extraConditionCount,
      );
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
          ...(conditionDuration === undefined
            ? {}
            : { duration: conditionDuration }),
        },
        ...(additionalChoices.length === 0
          ? {}
          : {
              additionalConditions: additionalChoices.map(
                (additionalChoice, index) => ({
                  id: `${conditionInstanceIdPrefix}:degree-${failureDegree}:extra-${index + 1}`,
                  participantId: targetId,
                  conditionId: additionalChoice.id,
                  label: additionalChoice.label,
                  components: ["condition"],
                  source: `power:${power.id}:effect:${effectId}`,
                  stage: failureDegree,
                  ...(conditionDuration === undefined
                    ? {}
                    : { duration: conditionDuration }),
                }),
              ),
            }),
      };
    },
  ).filter((stage) => stage.failureDegree <= maxFailureDegree);

  return { save, stages };
}

export function executePowerSavingThrowWithAffliction(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowWithAfflictionRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithAfflictionResult {
  validateRequest(request);
  const { save, stages } = createAfflictionStages(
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
      resistanceDescriptors: getEffectDescriptors(request.use.power, request.use.rule.effectId),
      ...(isEncounterMinion(encounter, request.use.targetId)
        ? { forcedFailureDegree: 3 }
        : { cumulative: hasPowerModifier(request.use.power, request.use.rule.effectId, CUMULATIVE_MODIFIER_ID) }),
    },
  );

  return { request, use, stages, application };
}

export function executePowerSavingThrowWithAfflictionOutcome(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowWithAfflictionRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithAfflictionOutcomeResult {
  validateRequest(request);
  const { save, stages } = createAfflictionStages(
    request.use.power,
    request.use.rule.effectId,
    request.use.targetId,
    request.conditionInstanceIdPrefix,
  );
  const use = executePowerSavingThrowWithSessionOutcome(
    encounter,
    session,
    {
      ...request.use,
      rule: { ...request.use.rule, save },
    },
    rollD20,
  );

  if (use.kind === "automatic-failure") {
    return {
      kind: "automatic-failure",
      request,
      use,
      stages,
      application: null,
      consequence: "not-applied",
      explanation: use.explanation,
    };
  }

  const application = applyAfflictionStage(
    use.use.session,
    use.use.execution.resolution,
    stages,
    {
      resistanceDescriptors: getEffectDescriptors(request.use.power, request.use.rule.effectId),
      ...(isEncounterMinion(encounter, request.use.targetId)
        ? { forcedFailureDegree: 3 }
        : { cumulative: hasPowerModifier(request.use.power, request.use.rule.effectId, CUMULATIVE_MODIFIER_ID) }),
    },
  );

  return {
    kind: "resolved",
    use: { request, use: use.use, stages, application },
  };
}

export function executeAfflictionRecoverySave(
  session: SessionState,
  request: AfflictionRecoverySaveRequest,
  rollD20?: D20Roller,
): AfflictionRecoverySaveResult {
  validateRecoveryRequest(request);
  if (!hasSessionParticipant(session, request.targetId)) {
    throw new Error("affliction recovery target must be a session participant");
  }
  if (hasPowerModifier(request.power, request.effectId, "progressiva")) {
    throw new Error("affliction recovery does not support progressiva");
  }

  const effect = getPowerEffectProfile(request.power, request.effectId);
  const { save, stages } = createAfflictionStages(
    request.power,
    request.effectId,
    request.targetId,
    "recovery",
  );
  const source = stages[0]?.condition.source;
  const relatedConditions = getAfflictionConditions(
    session,
    request.targetId,
    source,
  );
  if (relatedConditions.length === 0) {
    throw new Error("affliction recovery target has no active condition");
  }

  const currentStage = relatedConditions.reduce(
    (highest, condition) => Math.max(highest, getConditionStage(condition)),
    0,
  );
  if (currentStage >= 3) {
    throw new Error("affliction third degree requires recovery");
  }

  const temporary = consumeTemporaryModifiersForCheck(
    session,
    request.targetId,
    "salvamento",
    request.power.descriptors,
  );
  const resolution = resolveSavingThrow(
    {
      attackerId: request.actorId,
      targetId: request.targetId,
      effectId: request.effectId,
      save,
      modifiers: [...request.modifiers, ...temporary.modifiers],
      difficulty: request.difficulty ?? {
        label: "CD",
        value: effect.rank + 10,
        kind: "cd",
      },
    },
    rollD20,
  );

  if (resolution.outcome === "resisted") {
    const removed = removeConditions(
      temporary.state,
      request.targetId,
      relatedConditions,
    );
    return {
      request,
      powerId: request.power.id,
      effectId: effect.effectId,
      effect,
      resolution,
      session: removed.session,
      events: [...temporary.events, ...removed.events],
      status: "ended",
      stage: null,
    };
  }

  return {
    request,
    powerId: request.power.id,
    effectId: effect.effectId,
    effect,
    resolution,
    session: temporary.state,
    events: temporary.events,
    status: "maintained",
    stage: stages.find((stage) => stage.failureDegree === currentStage) ?? null,
  };
}

export function executeAfflictionThirdDegreeRecovery(
  session: SessionState,
  request: AfflictionThirdDegreeRecoveryRequest,
  rollD20?: D20Roller,
): AfflictionThirdDegreeRecoveryResult {
  validateThirdDegreeRecoveryRequest(request);
  const context = getAfflictionThirdDegreeRecoveryContext(
    session,
    request.power,
    request.effectId,
    request.targetId,
  );
  const { effect, conditions: relatedConditions } = context;

  if (request.recovery.kind === "time") {
    if (request.recovery.minutes < 1) {
      return {
        request,
        powerId: request.power.id,
        effectId: effect.effectId,
        effect,
        resolution: null,
        status: "maintained",
        stage: null,
        session,
        events: [],
      };
    }
    const removed = removeAfflictionRecoveryConditions(
      session,
      request.targetId,
      relatedConditions,
    );
    return {
      request,
      powerId: request.power.id,
      effectId: effect.effectId,
      effect,
      resolution: null,
      status: "ended",
      stage: null,
      session: removed.session,
      events: removed.events,
    };
  }

  if (request.recovery.actorId === request.targetId) {
    throw new Error("affliction treatment requires outside help");
  }
  if (!hasSessionParticipant(session, request.recovery.actorId)) {
    throw new Error(
      "affliction third-degree treatment actor must be a session participant",
    );
  }

  const resolution = resolveCharacterSkillCheckOutcome(
    {
      skillId: TREATMENT_SKILL_ID,
      skills: request.recovery.skills,
      attributes: request.recovery.attributes,
      target: {
        label: "CD de Recuperação de Aflição",
        value: effect.rank + 10,
        kind: "cd",
      },
      modifiers: request.recovery.modifiers,
      session,
      participantId: request.recovery.actorId,
    },
    rollD20,
  );
  if (
    resolution.kind === "automatic-failure" ||
    resolution.result.skill.check.outcome === "failure"
  ) {
    return {
      request,
      powerId: request.power.id,
      effectId: effect.effectId,
      effect,
      resolution,
      status: "maintained",
      stage: null,
      session,
      events: [],
    };
  }

  const removed = removeAfflictionRecoveryConditions(
    session,
    request.targetId,
    relatedConditions,
  );
  return {
    request,
    powerId: request.power.id,
    effectId: effect.effectId,
    effect,
    resolution,
    status: "ended",
    stage: null,
    session: removed.session,
    events: removed.events,
  };
}

export function executeProgressiveAfflictionSave(
  session: SessionState,
  request: ProgressiveAfflictionSaveRequest,
  rollD20?: D20Roller,
  encounter?: EncounterState,
): ProgressiveAfflictionSaveResult {
  validateProgressiveRequest(request);
  if (!hasSessionParticipant(session, request.targetId)) {
    throw new Error(
      "progressive affliction target must be a session participant",
    );
  }
  if (!hasPowerModifier(request.power, request.effectId, "progressiva")) {
    throw new Error("progressive affliction requires progressiva modifier");
  }

  const effect = getPowerEffectProfile(request.power, request.effectId);
  const { save, stages } = createAfflictionStages(
    request.power,
    request.effectId,
    request.targetId,
    request.conditionInstanceIdPrefix,
  );
  const source = stages[0].condition.source;
  const relatedConditions = getAfflictionConditions(
    session,
    request.targetId,
    source,
  );
  if (relatedConditions.length === 0) {
    throw new Error("progressive affliction target has no active condition");
  }

  const currentStage = relatedConditions.reduce(
    (highest, condition) => Math.max(highest, getConditionStage(condition)),
    0,
  );
  if (currentStage >= 3) {
    throw new Error("progressive affliction third degree requires recovery");
  }

  const temporary = consumeTemporaryModifiersForCheck(
    session,
    request.targetId,
    "salvamento",
    request.power.descriptors,
  );
  const savingThrow: SavingThrowRequest = {
    attackerId: request.actorId,
    targetId: request.targetId,
    effectId: request.effectId,
    save,
    modifiers: [...request.modifiers, ...temporary.modifiers],
    difficulty: request.difficulty ?? {
      label: "CD",
      value: effect.rank + 10,
      kind: "cd",
    },
  };
  const resolution = resolveSavingThrow(savingThrow, rollD20);
  let nextSession = temporary.state;
  const events: SessionEvent[] = [...temporary.events];

  if (resolution.outcome === "resisted") {
    const removed = removeConditions(
      nextSession,
      request.targetId,
      relatedConditions,
    );
    return {
      request,
      powerId: request.power.id,
      effectId: effect.effectId,
      effect,
      resolution,
      session: removed.session,
      events: [...events, ...removed.events],
      status: "ended",
      stage: null,
    };
  }

  const nextStage = encounter && isEncounterMinion(encounter, request.targetId)
    ? stages.at(-1)
    : stages.find((stage) => stage.failureDegree === currentStage + 1);
  if (nextStage === undefined) {
    return {
      request,
      powerId: request.power.id,
      effectId: effect.effectId,
      effect,
      resolution,
      session: nextSession,
      events,
      status: "maintained",
      stage:
        stages.find((stage) => stage.failureDegree === currentStage) ?? null,
    };
  }

  const application = applyAfflictionStage(nextSession, resolution, stages, {
    forcedFailureDegree: nextStage.failureDegree,
    resistanceDescriptors: request.power.descriptors,
  });
  nextSession = application.state;
  events.push(...application.events);
  return {
    request,
    powerId: request.power.id,
    effectId: effect.effectId,
    effect,
    resolution,
    session: nextSession,
    events,
    status: application.changed ? "progressed" : "maintained",
    stage: application.stage,
  };
}
