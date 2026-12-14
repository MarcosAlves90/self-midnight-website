import { parseDeviceProtectionLoanCommand } from "@/modules/asset-uses/domain/device-protection-loan";
import { parseAttemptEquipmentRepairCommand } from "@/modules/equipment-repair/application/attempt-equipment-repair";
import { parseImmortalityTimelineCommand } from "@/modules/encounter-session-state/application/settle-encounter-immortality";
import { sceneImposedActions } from "@/modules/encounter-session-state/application/execute-scene-agency";
import { isFascinateSkill, type FascinateChoice } from "@/modules/advantages/domain/fascinate-focus";
import { parseFavoredEnvironmentFocus } from "@/modules/advantages/domain/favored-environment";
import { parseFavoredFoeFocus } from "@/modules/advantages/domain/favored-foe";
import { isSocialPurpose } from "@/modules/encounter-session-state/application/resolve-social-interaction";
import { isBenefitKind } from "@/modules/advantages/domain/benefit-profile";
import { isDazeSkillId } from "@/modules/advantages/domain/daze-focus";
import { parseFeintInput } from "@/modules/encounter-session-state/application/execute-feint";
import { parseEncounterAwareness } from "@/modules/encounter-state/domain/surprise-round";
import { parseReadyInput } from "@/modules/encounter-session-state/application/execute-ready-command";
import { isSecondChanceCombatFocus } from "@/modules/advantages/domain/second-chance";
import { parseGrabInput } from "@/modules/encounter-session-state/application/parse-grab-input";
import { parseElevatedCloudReview } from "@/modules/encounter-session-state/application/elevated-cloud-review";
import { isToolAvailability } from "@/modules/skill-resolution/domain/tool-circumstance";
import { findContextualSkillUse } from "@/modules/skill-resolution/domain/contextual-skill-uses";
import {
  PROTECTION_COMMANDS,
  type ProtectionOperation,
} from "@/modules/power-uses/domain/maintained-protection";
import { parseConfirmedMovementZone } from "@/modules/encounter-state/domain/confirmed-movement-terrain";
import { parseVehicleCollisionCommand } from "@/modules/encounter-state/domain/vehicle-collision-types";
import type {
  EncounterEventCommand,
  EncounterEvent,
} from "@/modules/encounter-state";
import {
  getEffectiveCharacterSizeRank,
  isVehicleManeuverId,
} from "@/modules/encounter-state";
import {
  validateEquipmentLifecycleEvent,
  type EquipmentLifecycleEvent,
} from "@/modules/equipment-lifecycle";
import type {
  DuplicateEncounterInput,
  ExecuteEncounterComplicationInput,
  ExecuteEncounterHeroPointGrantInput,
  EncounterParticipantDraft,
} from "@/services/repository/encounter-repo";
import {
  INANIMATE_OBJECT_MATERIALS,
  INANIMATE_OBJECT_MATERIAL_TOUGHNESS,
  type InanimateObjectMaterial,
  validateInanimateObjectProfile,
  type InanimateObjectProfile,
} from "@/modules/session-state";
import { INITIAL_SKILLS } from "@/lib/character/skills";

const REMOTE_EVENT_TYPES = new Set<EncounterEventCommand["type"]>([
  "advance-immortality-scene-clock",
  "clear-immortality-limitation",
  "add-participant",
  "remove-participant",
  "set-initiative",
  "set-minion-category",
  "set-position",
  "set-position-lock",
  "set-vehicle-position",
  "move-vehicle",
  "resolve-vehicle-collision",
  "deploy-alternate-vehicle",
  "vehicle-maneuver",
  "resolve-vehicle-pursuit",
  "board-vehicle",
  "leave-vehicle",
  "set-size-rank",
  "confirm-inanimate-object-mass",
  "add-confirmed-movement-zone",
  "remove-confirmed-movement-zone",
  "add-line-of-effect-blocker",
  "remove-line-of-effect-blocker",
  "add-perception-blocker",
  "remove-perception-blocker",
  "start-encounter",
  "spend-action",
  "convert-action",
  "set-direct-attack-visibility",
  "begin-defend",
  "begin-aim",
  "feint",
  "grab-maneuver",
  "ready-maneuver",
  "maintain-aim",
  "delay-turn",
  "spend-team-attack",
  "advance-turn",
  "set-regeneration-source",
  "repair-construct",
  "set-construct-authority",
  "issue-construct-order",
  "recover-hero-point",
  "manage-protection",
  "manage-movement-effect",
  "manage-personal-size",
  "manage-scene-environment",
  "manage-scene-variable",
  "manage-scene-summon",
  "manage-enhanced-trait",
  "manage-personal-form",
  "prepare-deflect",
  "bestow-hero-point",
  "use-extra-effort-action",
  "seize-initiative",
  "stand-up",
  "manage-affliction-concentration",
  "manage-weaken-concentration",
  "manage-nullify-concentration",
  "disarm-unarmed",
  "disarm-weapon",
  "counter-disarm",
  "drop-prone",
  "extra-effort-affliction-resistance",
  "set-extra-effort-fatigue-recovery",
  "teleport",
  "leap",
  "adjudicate-object-damage",
  "repair-object",
  "damage-equipment",
  "repair-equipment",
  "jury-rig-equipment",
  "expire-jury-rigged-equipment",
  "set-equipment-condition",
  "restore-equipment",
  "gm-adjudicate-skill-check",
  "treatment-revive",
  "daze",
  "meditative-trance",
  "adjudicate-benefit",
  "social-interaction",
  "favored-environment",
  "hide-in-plain-sight",
  "fascinate",
  "connected-favor",
  "break-entrancement-threat",
  "wake-sleeper",
  "roll-wake-hearing",
  "confirm-imposed-scene-action",
  "manage-scene-transformation",
  "recover-in-conflict",
  "slam-attack",
  "finishing-attack",
  "adjudicate-session-equipment",
  "adjudicate-equipment-on-hand",
  "attempt-equipment-repair",
  "manage-device-protection-loan",
  "expire-scene-equipment",
  "draw-session-weapon",
  "switch-alternate-equipment",
  "trip-maneuver",
  "aid-maneuver",
  "scene-object-attack",
  "weapon-defense-reaction",
  "redirect-attack",
  "takedown-attack",
  "move-by-action",
  "terrain-movement",
  "basic-move-object",
  "basic-create-object",
  "basic-transform-object",
  "maintain-object-effect",
  "recreate-object",
]);

const EQUIPMENT_LIFECYCLE_EVENT_TYPES = new Set<
  EquipmentLifecycleEvent["type"]
>([
  "damage-equipment",
  "repair-equipment",
  "jury-rig-equipment",
  "expire-jury-rigged-equipment",
  "set-equipment-condition",
  "restore-equipment",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${field} é obrigatório`);
  }
  return value.trim();
}

function integer(value: unknown, field: string): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    !Number.isFinite(value)
  ) {
    throw new Error(`${field} deve ser um número inteiro`);
  }
  return value;
}

function optionalPostureVersion(value: unknown) {
  if (value === undefined) return {};
  const expectedVersion = safeInteger(value, "versão");
  if (expectedVersion < 1) throw new Error("A versão do encontro é inválida.");
  return { expectedVersion };
}

function safeInteger(value: unknown, field: string): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    !Number.isFinite(value)
  ) {
    throw new Error(field + " deve ser um número inteiro seguro");
  }
  return value;
}

function parseSpatialPosition(value: unknown): { x: number; y: number } | null {
  if (value === null) return null;
  if (!isRecord(value) || Array.isArray(value)) {
    throw new Error("posição deve ser nula ou um objeto");
  }
  const allowedFields = new Set(["x", "y"]);
  const fields = Object.keys(value);
  if (
    fields.length !== allowedFields.size ||
    fields.some((field) => !allowedFields.has(field))
  ) {
    throw new Error("posição deve conter apenas x e y");
  }
  return {
    x: safeInteger(value.x, "posição x"),
    y: safeInteger(value.y, "posição y"),
  };
}

function parseLineOfEffectBlocker(value: unknown): {
  id: string;
  start: { x: number; y: number };
  end: { x: number; y: number };
} {
  if (!isRecord(value) || Array.isArray(value)) {
    throw new Error("bloqueador de linha de efeito deve ser um objeto");
  }
  const allowedFields = new Set(["id", "start", "end"]);
  const fields = Object.keys(value);
  if (
    fields.length !== allowedFields.size ||
    fields.some((field) => !allowedFields.has(field))
  ) {
    throw new Error("bloqueador de linha de efeito contém campos inválidos");
  }
  const start = parseSpatialPosition(value.start);
  const end = parseSpatialPosition(value.end);
  if (start === null || end === null) {
    throw new Error("bloqueador de linha de efeito exige dois pontos");
  }
  if (start.x === end.x && start.y === end.y) {
    throw new Error("bloqueador de linha de efeito não pode ser degenerado");
  }
  return {
    id: requiredString(value.id, "id do bloqueador"),
    start,
    end,
  };
}

function assertFieldsWithOptional(
  value: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[],
  message: string,
): void {
  const allowed = new Set([...required, ...optional]);
  const actual = Object.keys(value);
  if (
    required.some(
      (field) => !Object.prototype.hasOwnProperty.call(value, field),
    ) ||
    actual.some((field) => !allowed.has(field))
  ) {
    throw new Error(message);
  }
}

function parseOptionalVehicleControlMode(
  value: unknown,
): "attached" | "remote" | undefined {
  if (value === undefined) return undefined;
  if (value === "attached" || value === "remote") return value;
  throw new Error("modo de controle do veículo é inválido");
}

function assertExactFields(
  value: Record<string, unknown>,
  fields: readonly string[],
  message: string,
): void {
  const allowed = new Set(fields);
  const actual = Object.keys(value);
  if (
    actual.length !== allowed.size ||
    actual.some((field) => !allowed.has(field))
  ) {
    throw new Error(message);
  }
}

function parseTechnologyRepairCheck(value: unknown): {
  skillId: "TECNOLOGIA";
  outcome: "success";
} {
  if (!isRecord(value) || Array.isArray(value)) {
    throw new Error("check de reparo deve ser um objeto");
  }
  assertExactFields(
    value,
    ["skillId", "outcome"],
    "check de reparo contém campos inválidos",
  );
  if (value.skillId !== "TECNOLOGIA") {
    throw new Error("o reparo exige Technology");
  }
  if (value.outcome !== "success") {
    throw new Error("o reparo exige um check de Technology bem-sucedido");
  }
  return { skillId: "TECNOLOGIA", outcome: "success" };
}

function parseInanimateObjectProfile(value: unknown): InanimateObjectProfile {
  if (!isRecord(value) || Array.isArray(value)) {
    throw new Error("perfil de objeto deve ser um objeto");
  }
  assertExactFields(
    value,
    ["material", "baseToughness", "thicknessRankAdjustment"],
    "perfil de objeto contém campos inválidos",
  );
  const profile = {
    material: requiredString(value.material, "material do objeto"),
    baseToughness: integer(value.baseToughness, "Toughness-base do objeto"),
    thicknessRankAdjustment: integer(
      value.thicknessRankAdjustment,
      "ajuste de espessura do objeto",
    ),
  } as InanimateObjectProfile;
  validateInanimateObjectProfile(profile);
  return profile;
}

function parseEquipmentLifecycleEvent(
  event: Record<string, unknown>,
): EquipmentLifecycleEvent {
  const type = event.type;
  const participantId = requiredString(
    event.participantId,
    "participante do equipamento",
  );
  const assetId = requiredString(event.assetId, "ativo do equipamento");

  if (type === "damage-equipment") {
    assertExactFields(
      event,
      ["type", "participantId", "assetId", "mode", "source"],
      "evento de dano de equipamento contém campos inválidos",
    );
    const parsed = {
      type,
      participantId,
      assetId,
      mode: requiredString(event.mode, "modo de dano do equipamento"),
      source: requiredString(event.source, "origem do dano do equipamento"),
    } as EquipmentLifecycleEvent;
    validateEquipmentLifecycleEvent(parsed);
    return parsed;
  }

  if (type === "repair-equipment") {
    assertExactFields(
      event,
      ["type", "participantId", "assetId", "check", "source"],
      "evento de reparo de equipamento contém campos inválidos",
    );
    const parsed: EquipmentLifecycleEvent = {
      type,
      participantId,
      assetId,
      check: parseTechnologyRepairCheck(event.check),
      source: "technology-check",
    };
    if (event.source !== "technology-check") {
      throw new Error("origem do reparo de equipamento é inválida");
    }
    validateEquipmentLifecycleEvent(parsed);
    return parsed;
  }

  if (type === "jury-rig-equipment") {
    assertExactFields(
      event,
      ["type", "participantId", "assetId", "mode", "check", "source"],
      "evento de jury-rig de equipamento contém campos inválidos",
    );
    const parsed = {
      type,
      participantId,
      assetId,
      mode: requiredString(event.mode, "modo de jury-rig do equipamento"),
      check: parseTechnologyRepairCheck(event.check),
      source: "technology-check",
    } as EquipmentLifecycleEvent;
    if (event.source !== "technology-check") {
      throw new Error("origem do jury-rig de equipamento é inválida");
    }
    validateEquipmentLifecycleEvent(parsed);
    return parsed;
  }

  if (type === "expire-jury-rigged-equipment") {
    assertExactFields(
      event,
      ["type", "participantId", "assetId", "source"],
      "evento de expiração de equipamento contém campos inválidos",
    );
    const parsed: EquipmentLifecycleEvent = {
      type,
      participantId,
      assetId,
      source: "scene-end",
    };
    if (event.source !== "scene-end") {
      throw new Error("origem da expiração de equipamento é inválida");
    }
    validateEquipmentLifecycleEvent(parsed);
    return parsed;
  }

  if (type === "set-equipment-condition") {
    assertExactFields(
      event,
      ["type", "participantId", "assetId", "condition", "source"],
      "evento de condição de equipamento contém campos inválidos",
    );
    const parsed = {
      type,
      participantId,
      assetId,
      condition: requiredString(event.condition, "condição do equipamento"),
      source: requiredString(event.source, "origem da condição do equipamento"),
    } as EquipmentLifecycleEvent;
    validateEquipmentLifecycleEvent(parsed);
    return parsed;
  }

  assertExactFields(
    event,
    ["type", "participantId", "assetId", "source"],
    "evento de restauração de equipamento contém campos inválidos",
  );
  const parsed: EquipmentLifecycleEvent = {
    type: "restore-equipment",
    participantId,
    assetId,
    source: requiredString(
      event.source,
      "origem da restauração do equipamento",
    ),
  } as EquipmentLifecycleEvent;
  validateEquipmentLifecycleEvent(parsed);
  return parsed;
}

/** Only the Mesas flow can create new records; the shared draft parser alone is not an admission policy. */
export function parseCreateTabletopInput(body: unknown) {
  if (!isRecord(body) || body.tabletop !== true) {
    throw new Error("Crie uma mesa pelo fluxo de Mesas; encontros legados não podem ser criados.");
  }
  if (body.hiddenFromOtherAdmins !== undefined && typeof body.hiddenFromOtherAdmins !== "boolean")
    throw new Error("Visibilidade da mesa inválida.");
  return { ...parseCreateEncounterInput(body), tabletop: true as const,
    ...(body.hiddenFromOtherAdmins === true ? { hiddenFromOtherAdmins: true as const } : {}) };
}

export function parseCreateEncounterInput(body: unknown): {
  title: string;
  participants: readonly EncounterParticipantDraft[];
  tabletop?: true;
  prepareInitiative?: boolean;
} {
  if (!isRecord(body)) throw new Error("corpo de criação inválido");
  const title = requiredString(body.title, "título");
  if (body.tabletop !== undefined && body.tabletop !== true)
    throw new Error("configuração da mesa inválida");
  if (body.tabletop && title.length > 120)
    throw new Error("o nome do mapa deve ter até 120 caracteres");
  if (!Array.isArray(body.participants) || (body.participants.length === 0 && body.tabletop !== true)) {
    throw new Error("participantes são obrigatórios");
  }
  if (body.participants.length > 64) {
    throw new Error("o encontro excede o limite de participantes");
  }

  const participants = body.participants.map((value) => {
    if (!isRecord(value)) throw new Error("participante inválido");
    if (value.kind === "object") {
      const fields = Object.keys(value);
      const allowedFields = new Set([
        "kind",
        "participantId",
        "label",
        "initiative",
        "tiebreaker",
        "objectProfile",
        "heldByParticipantId",
        "objectAttachment",
      ]);
      if (fields.some((field) => !allowedFields.has(field))) {
        throw new Error("participante objeto contém campos inválidos");
      }
      const participant: EncounterParticipantDraft = {
        kind: "object",
        participantId: requiredString(
          value.participantId,
          "identificador do objeto",
        ),
        label: requiredString(value.label, "nome do objeto"),
        initiative: integer(value.initiative, "iniciativa do objeto"),
        objectProfile: parseInanimateObjectProfile(value.objectProfile),
      };
      if (value.heldByParticipantId !== undefined) {
        participant.heldByParticipantId = requiredString(
          value.heldByParticipantId,
          "portador do objeto",
        );
      }
      if (value.objectAttachment !== undefined) {
        if (
          participant.heldByParticipantId === undefined ||
          (value.objectAttachment !== "held" &&
            value.objectAttachment !== "worn")
        ) {
          throw new Error("a posição do objeto exige portador e valor válido");
        }
        participant.objectAttachment = value.objectAttachment;
      }
      if (value.tiebreaker !== undefined) {
        participant.tiebreaker = integer(
          value.tiebreaker,
          "desempate do objeto",
        );
      }
      return participant;
    }
    if (value.kind !== undefined) {
      throw new Error("tipo de participante inválido");
    }
    const userId = requiredString(value.userId, "usuário do participante");

    if (value.characterId !== undefined) {
      const characterId = requiredString(
        value.characterId,
        "ficha do participante",
      );
      if (
        value.initiative !== undefined ||
        value.tiebreaker !== undefined ||
        value.label !== undefined
      ) {
        throw new Error(
          "participante com ficha não pode definir nome, iniciativa ou desempate",
        );
      }
      const participant: EncounterParticipantDraft = { userId, characterId };
      const allowedFields = new Set([
        "userId",
        "characterId",
        "vehicleAssetId",
        "vehicleCampaignId",
        "npcCampaignId",
      ]);
      if (Object.keys(value).some((field) => !allowedFields.has(field))) {
        throw new Error("participante com ficha contém campos inválidos");
      }
      if (value.npcCampaignId !== undefined) {
        participant.npcCampaignId = requiredString(
          value.npcCampaignId,
          "campanha do NPC",
        );
        if (participant.npcCampaignId.includes("/"))
          throw new Error("campanha do NPC inválida");
      }
      if (value.vehicleAssetId !== undefined) {
        participant.vehicleAssetId = requiredString(
          value.vehicleAssetId,
          "veículo do participante",
        );
      }
      if (value.vehicleCampaignId !== undefined) {
        if (participant.vehicleAssetId === undefined) {
          throw new Error("a campanha do veículo exige um veículo selecionado");
        }
        participant.vehicleCampaignId = requiredString(
          value.vehicleCampaignId,
          "campanha do veículo",
        );
      }
      return participant;
    }

    if (value.npcCampaignId !== undefined)
      throw new Error("NPC exige uma ficha do GM");
    if (
      value.vehicleAssetId !== undefined ||
      value.vehicleCampaignId !== undefined
    ) {
      throw new Error("veículo só pode ser anexado a uma ficha de personagem");
    }

    const participant: EncounterParticipantDraft = {
      userId,
      label: requiredString(value.label, "nome do participante"),
      initiative: integer(value.initiative, "iniciativa"),
    };
    if (value.tiebreaker !== undefined) {
      participant.tiebreaker = integer(value.tiebreaker, "desempate");
    }
    return participant;
  });

  if (body.prepareInitiative !== undefined && typeof body.prepareInitiative !== "boolean")
    throw new Error("Opção de preparação inválida.");
  return { title, participants, ...(body.tabletop === true ? { tabletop: true as const } : {}), ...(body.prepareInitiative === undefined ? {} : { prepareInitiative: body.prepareInitiative }) };
}

export function parseDuplicateEncounterInput(
  body: unknown,
): DuplicateEncounterInput {
  if (!isRecord(body)) throw new Error("corpo de duplicação inválido");
  if (
    Object.keys(body).some((field) => field !== "title") ||
    !Object.prototype.hasOwnProperty.call(body, "title")
  ) {
    throw new Error("a duplicação aceita somente um título");
  }
  return { title: requiredString(body.title, "título") };
}

export function parseEncounterComplicationInput(
  body: unknown,
): ExecuteEncounterComplicationInput {
  if (!isRecord(body)) {
    throw new Error("corpo de complicação inválido");
  }
  assertExactFields(
    body,
    ["occurrenceId", "participantId", "complicationId", "description"],
    "a complicação aceita somente ids e descrição",
  );
  return {
    occurrenceId: requiredString(body.occurrenceId, "id da ocorrência"),
    participantId: requiredString(
      body.participantId,
      "participante da complicação",
    ),
    complicationId: requiredString(
      body.complicationId,
      "complicação selecionada",
    ),
    description: requiredString(body.description, "descrição da ocorrência"),
  };
}

export function parseEncounterHeroPointGrantInput(
  body: unknown,
): ExecuteEncounterHeroPointGrantInput {
  if (!isRecord(body)) {
    throw new Error("corpo de concessão de Hero Point inválido");
  }
  assertExactFields(
    body,
    ["occurrenceId", "participantId", "source", "reason"],
    "a concessão aceita somente ids, fonte e motivo",
  );
  if (body.source !== "act-of-heroism" && body.source !== "roleplaying") {
    throw new Error("fonte de concessão de Hero Point inválida");
  }
  return {
    occurrenceId: requiredString(body.occurrenceId, "id da ocorrência"),
    participantId: requiredString(
      body.participantId,
      "participante da concessão",
    ),
    source: body.source,
    reason: requiredString(body.reason, "motivo da concessão"),
  };
}

export function parseEncounterEvent(body: unknown): EncounterEventCommand {
  if (!isRecord(body) || !isRecord(body.event)) {
    throw new Error("evento de encontro é obrigatório");
  }
  const eventType = body.event.type;
  if (
    typeof eventType !== "string" ||
    !REMOTE_EVENT_TYPES.has(eventType as EncounterEventCommand["type"])
  ) {
    throw new Error("evento de encontro não permitido");
  }

  if (eventType === "advance-immortality-scene-clock" || eventType === "clear-immortality-limitation")
    return parseImmortalityTimelineCommand(body.event);

  if (eventType === "confirm-imposed-scene-action" || eventType === "manage-scene-transformation") {
    const event = body.event;
    const fields = ["type", "participantId", "conditionInstanceId", "expectedVersion"];
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1) throw new Error("A versão do encontro é inválida.");
    const ref = (value: unknown, label: string) => {
      const key = requiredString(value, label);
      if (key.length > 1024 || /\p{C}/u.test(key))
        throw new Error("A condição ou o participante informado é inválido.");
      return key;
    };
    const identity = { participantId: ref(event.participantId, "personagem"),
      conditionInstanceId: ref(event.conditionInstanceId, "origem"), expectedVersion };
    if (eventType === "confirm-imposed-scene-action") {
      assertExactFields(event, [...fields, "controllerId", "action"], "A ação imposta contém campos inválidos.");
      const action = sceneImposedActions.find((value) => value === event.action);
      if (!action) throw new Error("A ação imposta não é suportada.");
      return { ...identity, type: eventType, controllerId: ref(event.controllerId, "controlador"), action };
    }
    if (event.operation === "show") {
      assertExactFields(event, [...fields, "operation", "appearance"], "Transformado contém campos inválidos.");
      const appearance = requiredString(event.appearance, "aparência");
      if (appearance.length > 80 || /\p{C}/u.test(appearance)) throw new Error("A aparência temporária é inválida.");
      return { ...identity, type: eventType, operation: "show", appearance };
    }
    if (event.operation === "end") {
      assertExactFields(event, [...fields, "operation"], "Transformado contém campos inválidos.");
      return { ...identity, type: eventType, operation: "end" };
    }
    throw new Error("Operação de Transformado não suportada.");
  }

  if (eventType === "finishing-attack") {
    const event = body.event;
    assertExactFields(event, ["type", "participantId", "targetId", "expectedVersion", "resolution"], "A finalização contém campos inválidos.");
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    const { resolution } = event;
    if (expectedVersion < 1 || (resolution !== "routine" && resolution !== "rolled" && resolution !== "lethal"))
      throw new Error("A finalização exige versão e resolução válidas.");
    return { type: eventType, participantId: requiredString(event.participantId, "atacante"),
      targetId: requiredString(event.targetId, "alvo"), expectedVersion, resolution };
  }

  if (eventType === "slam-attack") {
    const event = body.event;
    const fields = ["type", "participantId", "targetId", "expectedVersion", "destination", "movementMode"];
    const optional = Object.hasOwn(event, "seriesCap");
    assertExactFields(event, optional ? [...fields, "seriesCap"] : fields, "A colisão contém campos inválidos.");
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    const destination = parseSpatialPosition(event.destination);
    const { movementMode } = event;
    if (expectedVersion < 1 || !destination || (movementMode !== "ground" && movementMode !== "flight"))
      throw new Error("A colisão exige destino, versão e tipo de movimento válidos.");
    const seriesCap = optional ? safeInteger(event.seriesCap, "limite da série") : undefined;
    if (seriesCap !== undefined && (seriesCap < 0 || seriesCap > 100)) throw new Error("Limite da série inválido.");
    return { type: eventType, participantId: requiredString(event.participantId, "atacante"),
      targetId: requiredString(event.targetId, "alvo"), expectedVersion, destination, movementMode,
      ...(seriesCap === undefined ? {} : { seriesCap }) };
  }

  if (eventType === "recover-in-conflict") {
    const event = body.event;
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1) throw new Error("A versão do encontro é inválida.");
    const base = { type: eventType, participantId: requiredString(event.participantId, "personagem"), expectedVersion } as const;
    const fields = ["type", "participantId", "expectedVersion", "choice"];
    if (event.choice === "resistance") {
      assertExactFields(event, [...fields, "scheduleId"], "Recuperar recebeu campos inválidos.");
      const scheduleId = requiredString(event.scheduleId, "Aflição vigente");
      if (scheduleId.length > 2048 || /\p{C}/u.test(scheduleId))
        throw new Error("Aflição inválida.");
      return { ...base, choice: "resistance", scheduleId };
    }
    if (event.choice !== "damage" && event.choice !== "fatigue") throw new Error("Opção de Recuperar inválida.");
    assertExactFields(event, fields, "Recuperar recebeu campos inválidos.");
    return { ...base, choice: event.choice };
  }

  if (eventType === "roll-wake-hearing") {
    const event = body.event;
    assertExactFields(event, ["type", "participantId", "sourceParticipantId", "expectedVersion", "barrier", "subtle"],
      "O teste de despertar contém campos inválidos.");
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1 || typeof event.subtle !== "boolean" ||
        (event.barrier !== "none" && event.barrier !== "door" && event.barrier !== "wall"))
      throw new Error("Informe um som e uma barreira válidos.");
    return { type: eventType, participantId: requiredString(event.participantId, "personagem"),
      sourceParticipantId: requiredString(event.sourceParticipantId, "origem do som"),
      expectedVersion, subtle: event.subtle, barrier: event.barrier };
  }

  if (eventType === "wake-sleeper") {
    const event = body.event;
    const { reason } = event;
    const fields = ["type", "participantId", "expectedVersion", "reason"];
    assertExactFields(event, fields, "O despertar contém campos inválidos.");
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1) throw new Error("A versão do encontro é inválida.");
    const common = {
      type: eventType,
      participantId: requiredString(event.participantId, "personagem"),
      expectedVersion,
    } as const;
    if (reason === "sudden-movement" || reason === "resistance-check" || reason === "outside-hearing")
      return { ...common, reason };
    throw new Error("Motivo de despertar inválido.");
  }

  if (eventType === "convert-action") {
    const event = body.event;
    assertExactFields(event, ["type", "participantId", "from", "to", "expectedVersion"], "Campos da troca de ação inválidos.");
    if (event.from !== "standard" || event.to !== "move" ||
        typeof event.expectedVersion !== "number" || !Number.isSafeInteger(event.expectedVersion) || event.expectedVersion < 1)
      throw new Error("A troca deve ser de ação padrão para movimento na versão atual do encontro.");
    return { type: eventType, participantId: requiredString(event.participantId, "combatente"), from: "standard", to: "move", expectedVersion: event.expectedVersion };
  }

  if (eventType === "start-encounter") {
    assertExactFields(
      body.event,
      ["type",
        ...(body.event.awareness === undefined ? [] : ["awareness"]),
        ...(body.event.combatantIds === undefined ? [] : ["combatantIds"])],
      "A preparação da iniciativa contém campos inválidos.",
    );
    const selection = body.event.combatantIds;
    if (selection !== undefined && (!Array.isArray(selection) || selection.length === 0 ||
      selection.length > 64 || selection.some((id) => typeof id !== "string" || !id.trim() || id.length > 256) ||
      new Set(selection).size !== selection.length)) {
      throw new Error("Selecione os combatentes desta mesa.");
    }
    return {
      type: eventType,
      ...(body.event.awareness === undefined ? {} : { awareness: parseEncounterAwareness(body.event.awareness) }),
      ...(selection === undefined ? {} : { combatantIds: selection as string[] }),
    };
  }

  if (eventType === "approve-second-chance-focus") {
    const event = body.event;
    assertExactFields(event, ["type", "participantId", "expectedVersion", "focus", "approved"],
      "Campos inválidos para aprovar Segunda Chance.");
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1 || typeof event.approved !== "boolean" || !isSecondChanceCombatFocus(event.focus))
      throw new Error("Aprovação inválida para Segunda Chance.");
    return { type: eventType, participantId: requiredString(event.participantId, "combatente"),
      expectedVersion, focus: event.focus, approved: event.approved };
  }

  if (eventType === "ready-maneuver") {
    const { type: _type, ...input } = body.event;
    return { type: eventType, ...parseReadyInput(input) };
  }

  if (eventType === "grab-maneuver") {
    const { type: _type, ...input } = body.event;
    return { type: eventType, ...parseGrabInput(input) };
  }

  if (eventType === "bestow-hero-point") {
    const event = body.event;
    assertExactFields(event, ["type", "participantId", "powerId", "targetId", "expectedVersion", "perceptionConfirmed"],
      "Evento de Controle de Sorte contém campos inválidos.");
    const { expectedVersion } = event;
    if (typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1 ||
        event.perceptionConfirmed !== true) throw new Error("Versão ou percepção de Controle de Sorte inválida.");
    return { type: eventType, expectedVersion, perceptionConfirmed: true,
      participantId: requiredString(event.participantId, "doador de Controle de Sorte"),
      powerId: requiredString(event.powerId, "poder de Controle de Sorte"),
      targetId: requiredString(event.targetId, "destinatário de Controle de Sorte") };
  }

  if (eventType === "prepare-deflect") {
    const event = body.event;
    assertExactFields(event, ["type", "participantId", "powerId", "targetId", "expectedVersion"],
      "Evento de Deflexão contém campos inválidos.");
    const { expectedVersion } = event;
    if (typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1)
      throw new Error("Versão de Deflexão inválida.");
    return { type: eventType, expectedVersion, participantId: requiredString(event.participantId, "titular da Deflexão"),
      powerId: requiredString(event.powerId, "poder de Deflexão"), targetId: requiredString(event.targetId, "alvo da Deflexão") };
  }

  if (eventType === "manage-scene-summon") {
    const event = body.event;
    const { operation, expectedVersion, task } = event;
    const common = ["type", "participantId", "powerId", "operation", "expectedVersion"];
    if (typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1)
      throw new Error("Versão de Invocar inválida.");
    const base = { type: eventType, expectedVersion, participantId: requiredString(event.participantId, "invocador"),
      powerId: requiredString(event.powerId, "fonte de Invocar") } as const;
    if (operation === "order") {
      assertExactFields(event, [...common, "task"], "Ordem de Invocar inválida.");
      if (task !== "attack" && task !== "defend" && task !== "stay" && task !== "move") throw new Error("Ordem inválida.");
      return { ...base, operation, task };
    }
    if (operation === "confirm-recovery") {
      assertExactFields(event, [...common, "confirmed"], "Recuperação de capanga inválida.");
      if (event.confirmed !== true) throw new Error("Confirme a recuperação completa do capanga.");
      return { ...base, operation, confirmed: true };
    }
    assertExactFields(event, common, "Comando de Invocar inválido.");
    if (operation !== "activate" && operation !== "maintain" && operation !== "end") throw new Error("Comando de Invocar inválido.");
    return { ...base, operation };
  }

  if (eventType === "manage-scene-variable") {
    const event = body.event;
    const { operation, expectedVersion, choices } = event;
    if (typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1)
      throw new Error("Versão de Variável inválida.");
    const common = { type: eventType, expectedVersion,
      participantId: requiredString(event.participantId, "titular de Variável"),
      powerId: requiredString(event.powerId, "fonte de Variável") } as const;
    if (operation === "configure") {
      assertExactFields(event, ["type", "participantId", "powerId", "operation", "expectedVersion", "choices"], "Configuração de Variável inválida.");
      if (!Array.isArray(choices) || choices.length < 1 || choices.length > 20 ||
          !choices.every((value) => typeof value === "string" && /^[A-Z]{3}:[1-3]$/.test(value)) ||
          new Set(choices).size !== choices.length) throw new Error("Escolha opções válidas e distintas de Variável.");
      return { ...common, operation, choices: [...choices] };
    }
    assertExactFields(event, ["type", "participantId", "powerId", "operation", "expectedVersion"], "Comando de Variável inválido.");
    if (operation !== "maintain" && operation !== "end") throw new Error("Comando de Variável inválido.");
    return { ...common, operation };
  }

  if (eventType === "manage-movement-effect" || eventType === "manage-scene-environment" || eventType === "manage-personal-size" || eventType === "manage-enhanced-trait" || eventType === "manage-personal-form") {
    const event = body.event;
    assertExactFields(event, ["type", "participantId", "powerId", "operation", "expectedVersion"],
      "evento de movimento contém campos inválidos");
    const { operation, expectedVersion } = event;
    if ((operation !== "activate" && operation !== "maintain" && operation !== "end") ||
      typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1) {
      throw new Error("ação ou versão do poder de movimento inválida");
    }
    return { type: eventType, operation, expectedVersion,
      participantId: requiredString(event.participantId, "participante do movimento"),
      powerId: requiredString(event.powerId, "poder de movimento") };
  }

  if (eventType === "manage-protection") {
    const event = body.event;
    assertFieldsWithOptional(
      event,
      ["type", "participantId", "powerId", "operation", "round", "requestId"],
      ["expectedVersion"],
      "evento de Proteção contém campos inválidos",
    );
    const operation = event.operation;
    if (
      typeof operation !== "string" ||
      !PROTECTION_COMMANDS.includes(operation as ProtectionOperation) ||
      (event.expectedVersion !== undefined && (typeof event.expectedVersion !== "number" ||
        !Number.isSafeInteger(event.expectedVersion) || event.expectedVersion < 1)) ||
      typeof event.round !== "number" ||
      !Number.isSafeInteger(event.round) ||
      event.round < 1 ||
      typeof event.requestId !== "string" ||
      !/^[A-Za-z0-9_-]{1,80}$/.test(event.requestId)
    ) {
      throw new Error("ação, rodada ou identificador de Proteção inválido");
    }
    return {
      type: "manage-protection",
      participantId: requiredString(
        event.participantId,
        "participante da Proteção",
      ),
      powerId: requiredString(event.powerId, "poder da Proteção"),
      operation: operation as ProtectionOperation,
      round: event.round,
      requestId: event.requestId,
      ...(typeof event.expectedVersion === "number" ? { expectedVersion: event.expectedVersion } : {}),
    };
  }

  if (eventType === "takedown-attack") {
    const event = body.event;
    const fields = ["type", "actorId", "targetId", "expectedVersion",
      ...(Object.hasOwn(event, "destination") ? ["destination"] : [])];
    assertExactFields(event, fields, "Derrubada recebeu campos inválidos.");
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1) throw new Error("A versão do encontro é inválida.");
    const destination = Object.hasOwn(event, "destination") ? parseSpatialPosition(event.destination) : undefined;
    if (destination === null) throw new Error("A posição de Derrubada é inválida.");
    return { type: eventType, expectedVersion,
      actorId: requiredString(event.actorId, "atacante"),
      targetId: requiredString(event.targetId, "capanga"),
      ...(destination === undefined ? {} : { destination }),
    };
  }

  if (eventType === "redirect-attack") {
    const event = body.event;
    assertExactFields(event, ["type", "tricksterId", "targetId", "expectedVersion"], "Redirecionar recebeu campos inválidos.");
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1) throw new Error("A versão do encontro é inválida.");
    return { type: eventType, expectedVersion,
      tricksterId: requiredString(event.tricksterId, "defensor"),
      targetId: requiredString(event.targetId, "novo alvo"),
    };
  }

  if (eventType === "weapon-defense-reaction") {
    const event = body.event;
    const kind = event.kind;
    if (kind !== "bind" && kind !== "break") throw new Error("Reação contra arma inválida.");
    const allowed = ["type", "defenderId", "expectedVersion", "kind"];
    if (kind === "bind" && Object.hasOwn(event, "weaponAssetId")) allowed.push("weaponAssetId");
    if (kind === "bind" && Object.hasOwn(event, "weaponAssetId") &&
      Object.hasOwn(event, "weaponObjectId")) allowed.push("weaponObjectId");
    assertExactFields(event, allowed, "A reação contém campos inválidos.");
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1) throw new Error("A versão do encontro é inválida.");
    const defenderId = requiredString(event.defenderId, "defensor");
    const base = { type: eventType, defenderId, expectedVersion } as const;
    if (kind === "break") return { ...base, kind };
    return { ...base, kind,
      ...(event.weaponAssetId === undefined ? {} : { weaponAssetId: requiredString(event.weaponAssetId, "arma") }),
      ...(event.weaponObjectId === undefined ? {} : { weaponObjectId: requiredString(event.weaponObjectId, "objeto representando a arma") }),
    };
  }

  if (eventType === "scene-object-attack") {
    const event = body.event;
    const mode = event.mode;
    const common = ["type", "participantId", "targetId", "objectId", "mode", "expectedVersion"];
    if (mode !== "improvised-close" && mode !== "thrown-weapon" && mode !== "harmless-thrown")
      throw new Error("Selecione um perfil de objeto válido.");
    if (mode !== "harmless-thrown") common.push("baseDamageRank", "strengthBased");
    if (mode === "thrown-weapon") common.push("baseRangeRank");
    assertExactFields(event, common, "O ataque com objeto contém campos inválidos.");
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1) throw new Error("A versão do encontro é inválida.");
    const request = {
      type: eventType,
      participantId: requiredString(event.participantId, "atacante"),
      targetId: requiredString(event.targetId, "alvo"),
      objectId: requiredString(event.objectId, "objeto"),
      expectedVersion,
    } as const;
    if (mode === "harmless-thrown") return { ...request, mode };
    const baseDamageRank = safeInteger(event.baseDamageRank, "Dano de base");
    if (baseDamageRank < 0 || baseDamageRank > 60 || typeof event.strengthBased !== "boolean")
      throw new Error("Dano de base ou uso de Força inválido.");
    if (mode === "improvised-close") return { ...request, mode, baseDamageRank, strengthBased: event.strengthBased };
    const baseRangeRank = safeInteger(event.baseRangeRank, "alcance de base");
    if (baseRangeRank < 1 || baseRangeRank > 60) throw new Error("Alcance de base inválido.");
    return { ...request, mode, baseDamageRank, strengthBased: event.strengthBased, baseRangeRank };
  }

  if (eventType === "aid-maneuver") {
    const event = body.event;
    assertExactFields(event, ["type", "participantId", "allyId", "targetId", "benefit", "expectedVersion"],
      "Comando de Auxílio inválido.");
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1) throw new Error("A versão do encontro é inválida.");
    if (event.benefit !== "attack" && event.benefit !== "defense")
      throw new Error("Escolha se Auxílio concede Ataque ou Defesa.");
    return {
      type: eventType, expectedVersion, benefit: event.benefit,
      participantId: requiredString(event.participantId, "personagem ativo"),
      allyId: requiredString(event.allyId, "aliado"),
      targetId: requiredString(event.targetId, "oponente"),
    };
  }

  if (eventType === "trip-maneuver") {
    const event = body.event;
    assertExactFields(
      event,
      ["type", "participantId", "targetId", "landing", "expectedVersion",
        ...(event.counterLanding === undefined ? [] : ["counterLanding"]),
        ...(event.defenderSkill === undefined ? [] : ["defenderSkill"])],
      "comando de Derrubar inválido",
    );
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1) throw new Error("A versão do encontro é inválida.");
    const landing = parseSpatialPosition(event.landing);
    if (landing === null) throw new Error("A posição da queda é obrigatória.");
    const counterLanding = event.counterLanding === undefined
      ? undefined
      : parseSpatialPosition(event.counterLanding);
    if (counterLanding === null) throw new Error("A posição da reação é inválida.");
    const defenderSkill = event.defenderSkill;
    if (defenderSkill !== undefined && defenderSkill !== "acrobatics" && defenderSkill !== "athletics")
      throw new Error("A perícia do defensor é inválida.");
    if (counterLanding !== undefined && defenderSkill !== undefined)
      throw new Error("Derrubar Aprimorado não admite resposta imediata.");
    return {
      type: eventType,
      participantId: requiredString(event.participantId, "atacante"),
      targetId: requiredString(event.targetId, "alvo"),
      expectedVersion,
      landing,
      ...(counterLanding === undefined ? {} : { counterLanding }),
      ...(defenderSkill === undefined ? {} : { defenderSkill }),
    };
  }

  if (eventType === "basic-create-object" || eventType === "basic-transform-object" ||
      eventType === "maintain-object-effect" || eventType === "recreate-object") {
    const { event } = body;
    const commonFields = ["type", "participantId", "powerId", "expectedVersion"];
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1) throw new Error("Versão inválida.");
    const base = {
      participantId: requiredString(event.participantId, "personagem"),
      powerId: requiredString(event.powerId, "poder"), expectedVersion,
    };
    const error = "Comando de efeito de objeto inválido.";
    if (eventType === "basic-create-object" || eventType === "basic-transform-object") {
      const material = requiredString(event.material, "material") as Exclude<InanimateObjectMaterial, "super-alloy">;
      if (!Object.hasOwn(INANIMATE_OBJECT_MATERIAL_TOUGHNESS, material)) throw new Error("Material não suportado.");
      if (eventType === "basic-create-object") {
        assertExactFields(event, [...commonFields, "label", "material", "volumeRank", "destination"], error);
        const destination = parseSpatialPosition(event.destination);
        if (!destination) throw new Error("Escolha uma posição.");
        const label = requiredString(event.label, "nome");
        if (label.length > 80) throw new Error("O nome deve ter até 80 caracteres.");
        return { ...base, type: eventType, label, material, volumeRank: safeInteger(event.volumeRank, "volume"), destination };
      }
      const optionalPair = Object.hasOwn(event, "confirmedPair");
      assertExactFields(event, [...commonFields, "targetId", "material", ...(optionalPair ? ["confirmedPair"] : [])], error);
      const rawPair = event.confirmedPair;
      let confirmedPair;
      if (optionalPair) {
        if (!isRecord(rawPair) || Array.isArray(rawPair)) throw new Error("Par de materiais inválido.");
        assertExactFields(rawPair, ["from", "to"], "Par de materiais inválido.");
        const { from, to } = rawPair as { from: InanimateObjectMaterial; to: InanimateObjectMaterial };
        if (!INANIMATE_OBJECT_MATERIALS.includes(from) || to !== material || from === to)
          throw new Error("Par de materiais inválido.");
        confirmedPair = { from, to };
      }
      return { ...base, type: eventType, targetId: requiredString(event.targetId, "objeto"), material,
        ...(confirmedPair === undefined ? {} : { confirmedPair }) };
    }
    assertExactFields(event, [...commonFields, "targetId"], error);
    return { ...base, type: eventType, targetId: requiredString(event.targetId, "objeto") };
  }

  if (eventType === "basic-move-object") {
    const { event } = body;
    assertExactFields(event, ["type", "participantId", "targetId", "powerId", "destination", "expectedVersion"], "comando de Mover Objeto inválido");
    const destination = parseSpatialPosition(event.destination);
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (!destination || expectedVersion < 1) throw new Error("Destino e versão válidos são obrigatórios.");
    return { type: eventType, participantId: requiredString(event.participantId, "personagem"),
      targetId: requiredString(event.targetId, "objeto"), powerId: requiredString(event.powerId, "poder"), destination, expectedVersion };
  }

  if (eventType === "terrain-movement") {
    const { event } = body;
    assertExactFields(event, ["type", "participantId", "powerId", "destination", "expectedVersion"], "comando de terreno inválido");
    const destination = parseSpatialPosition(event.destination);
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (!destination || expectedVersion < 1) throw new Error("Destino e versão válidos são obrigatórios.");
    return { type: eventType, participantId: requiredString(event.participantId, "personagem"),
      powerId: requiredString(event.powerId, "poder"), destination, expectedVersion };
  }

  if (eventType === "move-by-action") {
    const event = body.event;
    assertExactFields(
      event,
      ["type", "participantId", "phase", "destination", "expectedVersion"],
      "comando de Mover por Ação inválido",
    );
    const phase = event.phase;
    if (phase !== "before" && phase !== "after") throw new Error("A etapa é inválida.");
    const destination = parseSpatialPosition(event.destination);
    if (destination === null) throw new Error("O destino é obrigatório.");
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1) throw new Error("A versão do encontro é inválida.");
    return {
      type: eventType,
      participantId: requiredString(event.participantId, "personagem"),
      expectedVersion,
      destination,
      phase,
    };
  }

  if (eventType === "draw-session-weapon" || eventType === "switch-alternate-equipment") {
    const event = body.event;
    assertExactFields(
      event,
      ["type", "participantId", "assetId", "expectedVersion"],
      "comando para sacar arma inválido",
    );
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1) throw new Error("A versão do encontro é inválida.");
    return {
      type: eventType,
      participantId: requiredString(event.participantId, "participante"),
      assetId: requiredString(event.assetId, "arma"),
      expectedVersion,
    };
  }

  if (eventType === "manage-device-protection-loan") return parseDeviceProtectionLoanCommand(body.event);

  if (eventType === "attempt-equipment-repair") return parseAttemptEquipmentRepairCommand(body.event);

  if (eventType === "adjudicate-equipment-on-hand" || eventType === "expire-scene-equipment") {
    const event = body.event;
    assertExactFields(event, eventType === "expire-scene-equipment"
      ? ["type", "expectedVersion"]
      : ["type", "expectedVersion", "participantId", "assetId", "decision"], "comando de equipamento inválido");
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1) throw new Error("A versão do encontro é inválida.");
    if (eventType === "expire-scene-equipment") return { type: eventType, expectedVersion };
    if (event.decision !== "approved" && event.decision !== "denied")
      throw new Error("Decisão de equipamento inválida.");
    return { type: eventType, expectedVersion, decision: event.decision,
      participantId: requiredString(event.participantId, "participante"), assetId: requiredString(event.assetId, "equipamento") };
  }

  if (eventType === "adjudicate-session-equipment") {
    const event = body.event;
    assertFieldsWithOptional(
      event,
      ["type", "participantId", "assetId", "mode"],
      ["expectedVersion"],
      "comando de equipamento inválido",
    );
    const mode = event.mode;
    if (
      mode !== "ready" &&
      mode !== "put-away" &&
      mode !== "out-of-ammo" &&
      mode !== "resupply"
    ) {
      throw new Error("operação de equipamento inválida");
    }
    return {
      type: eventType,
      mode,
      ...optionalPostureVersion(event.expectedVersion),
      participantId: requiredString(event.participantId, "participante"),
      assetId: requiredString(event.assetId, "equipamento"),
    };
  }

  if (eventType === "resolve-vehicle-collision")
    return parseVehicleCollisionCommand(body.event);

  if (eventType === "add-participant") {
    const event = body.event;
    assertExactFields(
      event,
      ["type", "participant"],
      "evento de participante contém campos inválidos",
    );
    if (!isRecord(event.participant)) {
      throw new Error("participante do encontro é inválido");
    }
    const serverOwnedFields = [
      "initiativeProfile",
      "canSeizeInitiative",
      "canAvoidSurpriseVulnerability",
      "seizeInitiativeUsed",
      "initiativeCheckSkipped",
      "standUpProfile",
      "canStandUpInstantly",
    ];
    if (
      serverOwnedFields.some((field) =>
        Object.prototype.hasOwnProperty.call(event.participant, field),
      )
    ) {
      throw new Error("a elegibilidade pertence ao servidor");
    }
    return event as unknown as EncounterEventCommand;
  }

  if (eventType === "set-regeneration-source") {
    const event = body.event;
    const allowedFields = new Set(["type", "participantId", "available"]);
    const fields = Object.keys(event);
    if (
      fields.length !== allowedFields.size ||
      fields.some((field) => !allowedFields.has(field))
    ) {
      throw new Error("evento de fonte contém campos inválidos");
    }
    if (typeof event.available !== "boolean") {
      throw new Error("disponibilidade da fonte deve ser booleana");
    }
    return {
      type: "set-regeneration-source",
      participantId: requiredString(
        event.participantId,
        "participante da fonte",
      ),
      available: event.available,
    };
  }

  if (eventType === "set-construct-authority") {
    const event = body.event;
    assertExactFields(
      event,
      ["type", "participantId", "ownerParticipantId", "expectedVersion"],
      "campos inválidos da autoridade do Construct",
    );
    const version = safeInteger(event.expectedVersion, "versão do Construct");
    if (version < 1)
      throw new Error("versão do Construct inválida");
    return {
      expectedVersion: version,
      type: eventType,
      participantId: requiredString(event.participantId, "Construct"),
      ownerParticipantId:
        event.ownerParticipantId === null
          ? null
          : requiredString(
              event.ownerParticipantId,
              "participante controlador",
            ),
    };
  }
  if (eventType === "issue-construct-order") {
    const event = body.event;
    assertExactFields(
      event,
      ["type", "participantId", "text", "expectedVersion"],
      "campos inválidos da ordem do Construct",
    );
    const text = requiredString(event.text, "ordem");
    if (text.length > 280)
      throw new Error("A ordem deve ter até 280 caracteres.");
    const version = safeInteger(event.expectedVersion, "versão do Construct");
    if (version < 1)
      throw new Error("versão do Construct inválida");
    return {
      expectedVersion: version,
      type: eventType,
      participantId: requiredString(event.participantId, "Construct"),
      text,
    };
  }
  if (eventType === "repair-construct") {
    const event = body.event;
    assertExactFields(
      event,
      ["type", "participantId", "check", "source", "expectedVersion"],
      "evento de reparo de Construct contém campos inválidos",
    );
    if (event.source !== "technology-check") {
      throw new Error("origem do reparo de Construct é inválida");
    }
    const version = safeInteger(event.expectedVersion, "versão do Construct");
    if (version < 1)
      throw new Error("versão do Construct inválida");
    return {
      expectedVersion: version,
      type: "repair-construct",
      participantId: requiredString(
        event.participantId,
        "participante do Construct",
      ),
      check: parseTechnologyRepairCheck(event.check),
      source: "technology-check",
    };
  }

  if (eventType === "recover-hero-point") {
    const event = body.event;
    assertFieldsWithOptional(
      event,
      ["type", "participantId", "conditionInstanceId"],
      ["expectedVersion"],
      "evento de recuperação com Hero Point contém campos inválidos",
    );
    return {
      type: "recover-hero-point",
      ...optionalPostureVersion(event.expectedVersion),
      participantId: requiredString(
        event.participantId,
        "participante da recuperação",
      ),
      conditionInstanceId: requiredString(
        event.conditionInstanceId,
        "condição para recuperação",
      ),
    };
  }

  if (eventType === "seize-initiative") {
    const event = body.event;
    assertExactFields(
      event,
      ["type", "participantId"],
      "evento Tomar a Iniciativa contém campos inválidos",
    );
    return {
      type: "seize-initiative",
      participantId: requiredString(
        event.participantId,
        "participante de Tomar a Iniciativa",
      ),
    };
  }

  if (eventType === "set-extra-effort-fatigue-recovery") {
    const event = body.event;
    assertExactFields(event, ["type", "participantId", "enabled", "expectedVersion"], "Escolha de fadiga inválida");
    if (typeof event.enabled !== "boolean" || typeof event.expectedVersion !== "number" ||
      !Number.isSafeInteger(event.expectedVersion) || event.expectedVersion < 1) throw new Error("Escolha de fadiga inválida");
    return {
      type: "set-extra-effort-fatigue-recovery",
      participantId: requiredString(event.participantId, "participante para recuperação"),
      enabled: event.enabled,
      expectedVersion: event.expectedVersion,
    };
  }

  if (eventType === "extra-effort-affliction-resistance") {
    const event = body.event;
    assertExactFields(
      event,
      ["type", "participantId", "scheduleId", "expectedVersion"],
      "evento de Resistência por Esforço Extra contém campos inválidos",
    );
    if (
      typeof event.expectedVersion !== "number" ||
      !Number.isSafeInteger(event.expectedVersion) ||
      event.expectedVersion < 1
    ) {
      throw new Error("versão de encontro inválida");
    }
    return {
      type: "extra-effort-affliction-resistance",
      participantId: requiredString(
        event.participantId,
        "participante para Resistência",
      ),
      scheduleId: requiredString(event.scheduleId, "Aflição para Resistência"),
      expectedVersion: event.expectedVersion,
    };
  }

  if (eventType === "use-extra-effort-action") {
    assertFieldsWithOptional(
      body.event,
      ["type", "participantId", "round"],
      ["expectedVersion"],
      "Campos de Esforço Extra inválidos",
    );
    const round = body.event.round;
    if (
      typeof round !== "number" ||
      !Number.isSafeInteger(round) ||
      round < 1
    ) {
      throw new Error("Rodada inválida para Esforço Extra.");
    }
    return {
      type: eventType,
      round,
      participantId: requiredString(body.event.participantId, "personagem"),
      ...optionalPostureVersion(body.event.expectedVersion),
    };
  }

  if (eventType === "drop-prone") {
    const event = body.event;
    assertFieldsWithOptional(
      event,
      ["type", "participantId"],
      ["expectedVersion"],
      "evento deitar-se contém campos inválidos",
    );
    return {
      type: "drop-prone",
      participantId: requiredString(
        event.participantId,
        "participante para deitar-se",
      ),
      ...optionalPostureVersion(event.expectedVersion),
    };
  }

  if (eventType === "manage-affliction-concentration" || eventType === "manage-weaken-concentration" || eventType === "manage-nullify-concentration") {
    const input = body.event;
    const keys = [
      "type",
      "participantId",
      "concentrationId",
      "turnKey",
      "mode",
    ];
    if (
      Object.keys(input).some((key) => key !== "expectedVersion" && !keys.includes(key)) ||
      (Object.hasOwn(input, "expectedVersion") && (typeof input.expectedVersion !== "number" ||
        !Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1)) ||
      keys.some((key) => !Object.hasOwn(input, key)) ||
      (input.mode !== "maintain" && input.mode !== "end" && !(input.mode === "reactivate" && eventType === "manage-nullify-concentration"))
    )
      throw new Error("Comando de concentração inválido.");
    const base = {
      participantId: requiredString(input.participantId, "participante"),
      concentrationId: requiredString(input.concentrationId, "concentração"),
      turnKey: requiredString(input.turnKey, "turno"),
      ...(typeof input.expectedVersion === "number" ? { expectedVersion: input.expectedVersion } : {}),
    };
    if (eventType === "manage-nullify-concentration" &&
        (input.mode === "maintain" || input.mode === "end" || input.mode === "reactivate"))
      return { ...base, type: eventType, mode: input.mode };
    if ((input.mode === "maintain" || input.mode === "end") && eventType !== "manage-nullify-concentration")
      return { ...base, type: eventType, mode: input.mode };
    throw new Error("Comando de concentração inválido.");
  }

  if (eventType === "feint") {
    const { type: _type, ...input } = body.event;
    return { type: eventType, ...parseFeintInput(input) };
  }

  if (eventType === "set-direct-attack-visibility") {
    const input = body.event;
    assertExactFields(input, ["type", "attackerId", "targetId", "cover", "concealment", "expectedVersion"],
      "Cobertura e ocultação receberam campos inválidos.");
    const { cover, concealment } = input;
    if (cover !== "none" && cover !== "partial" && cover !== "heavy" && cover !== "complete")
      throw new Error("Cobertura inválida.");
    if (concealment !== "none" && concealment !== "partial" &&
        concealment !== "known-location" && concealment !== "unknown-location")
      throw new Error("Ocultação inválida.");
    const expectedVersion = safeInteger(input.expectedVersion, "versão");
    if (expectedVersion < 1) throw new Error("A versão do encontro é inválida.");
    return {
      type: eventType, cover, concealment, expectedVersion,
      attackerId: requiredString(input.attackerId, "atacante"),
      targetId: requiredString(input.targetId, "alvo"),
    };
  }

  if (eventType === "begin-defend") {
    const event = body.event;
    assertExactFields(event, ["type", "participantId", "expectedVersion"], "Defender recebeu campos inválidos.");
    const expectedVersion = safeInteger(event.expectedVersion, "versão");
    if (expectedVersion < 1) throw new Error("Defender exige uma versão válida do encontro.");
    return { type: eventType, participantId: requiredString(event.participantId, "combatente"), expectedVersion };
  }

  if (eventType === "begin-aim" || eventType === "maintain-aim") {
    const event = body.event;
    assertExactFields(
      event,
      ["type", "participantId", "expectedVersion"],
      "Mirar recebeu campos inválidos",
    );
    if (
      typeof event.expectedVersion !== "number" ||
      !Number.isSafeInteger(event.expectedVersion) ||
      event.expectedVersion < 1
    )
      throw new Error("Mirar exige uma versão válida do encontro.");
    return {
      type: eventType,
      participantId: requiredString(
        event.participantId,
        "participante que mira",
      ),
      expectedVersion: event.expectedVersion,
    };
  }

  if (eventType === "counter-disarm") {
    const event = body.event;
    assertExactFields(event, ["type", "participantId", "objectId", "expectedVersion", "heldConfirmed"], "Campos de contradesarme inválidos.");
    if (typeof event.expectedVersion !== "number" || !Number.isSafeInteger(event.expectedVersion) || event.expectedVersion < 1 || event.heldConfirmed !== true)
      throw new Error("Confirme a arma e a versão do contradesarme.");
    return {
      type: eventType, participantId: requiredString(event.participantId, "Defensor"),
      objectId: requiredString(event.objectId, "Arma empunhada"),
      expectedVersion: event.expectedVersion, heldConfirmed: true,
    };
  }

  if (eventType === "disarm-weapon") {
    const event = body.event;
    assertExactFields(event, ["type", "participantId", "objectId", "weaponAssetId", "expectedVersion", "heldConfirmed", ...(Object.hasOwn(event, "weaponObjectId") ? ["weaponObjectId"] : [])],
      "evento de desarme armado contém campos inválidos");
    if (typeof event.expectedVersion !== "number" || !Number.isSafeInteger(event.expectedVersion) || event.expectedVersion < 1 || event.heldConfirmed !== true)
      throw new Error("Confirme que o objeto está empunhado e informe a versão.");
    return {
      type: eventType,
      participantId: requiredString(event.participantId, "participante de desarme"),
      objectId: requiredString(event.objectId, "objeto a desarmar"),
      weaponAssetId: requiredString(event.weaponAssetId, "arma do desarme"),
      ...(Object.hasOwn(event, "weaponObjectId") ? {weaponObjectId: requiredString(event.weaponObjectId, "arma no mapa")} : {}),
      expectedVersion: event.expectedVersion,
      heldConfirmed: true,
    };
  }

  if (eventType === "disarm-unarmed") {
    const event = body.event;
    assertExactFields(
      event,
      [
        "type",
        "participantId",
        "objectId",
        "expectedVersion",
        "heldConfirmed",
        "catchOnSuccess",
      ],
      "evento de desarme contém campos inválidos",
    );
    if (
      typeof event.expectedVersion !== "number" ||
      !Number.isSafeInteger(event.expectedVersion) ||
      event.expectedVersion < 1 ||
      event.heldConfirmed !== true ||
      typeof event.catchOnSuccess !== "boolean"
    )
      throw new Error(
        "confirme que o objeto está empunhado e informe uma versão válida",
      );
    return {
      type: "disarm-unarmed",
      participantId: requiredString(
        event.participantId,
        "participante de desarme",
      ),
      objectId: requiredString(event.objectId, "objeto de desarme"),
      expectedVersion: event.expectedVersion,
      heldConfirmed: true,
      catchOnSuccess: event.catchOnSuccess,
    };
  }

  if (eventType === "spend-action" && body.event.expectedVersion !== undefined) {
    const event = body.event;
    assertExactFields(event, ["type", "participantId", "actionType", "expectedVersion"],
      "A ação da ficha recebeu campos inválidos.");
    if (event.actionType !== "standard" && event.actionType !== "move" && event.actionType !== "free")
      throw new Error("O tipo de ação não está disponível para este controle.");
    return { type: "spend-action", participantId: requiredString(event.participantId, "combatente"),
      actionType: event.actionType, ...optionalPostureVersion(event.expectedVersion) };
  }

  if (eventType === "stand-up") {
    const event = body.event;
    assertFieldsWithOptional(
      event,
      ["type", "participantId", "method"],
      ["expectedVersion"],
      "evento para ficar de pé contém campos inválidos",
    );
    if (
      event.method !== "move" &&
      event.method !== "acrobatics" &&
      event.method !== "instant-up"
    ) {
      throw new Error("método para ficar de pé é inválido");
    }
    return {
      type: "stand-up",
      participantId: requiredString(
        event.participantId,
        "participante para ficar de pé",
      ),
      method: event.method,
      ...optionalPostureVersion(event.expectedVersion),
    };
  }

  if (eventType === "adjudicate-object-damage") {
    const event = body.event;
    assertExactFields(
      event,
      ["type", "participantId", "intent", "failureDegrees", "source"],
      "evento de dano de objeto contém campos inválidos",
    );
    if (event.source !== "toughness-check") {
      throw new Error("origem do dano de objeto é inválida");
    }
    const intent = requiredString(event.intent, "intenção do dano de objeto");
    if (intent !== "damage" && intent !== "bend-break-destroy") {
      throw new Error("intenção do dano de objeto é inválida");
    }
    const failureDegrees = integer(
      event.failureDegrees,
      "graus de falha do objeto",
    );
    if (failureDegrees < 0 || failureDegrees > 4) {
      throw new Error("graus de falha do objeto devem estar entre 0 e 4");
    }
    return {
      type: "adjudicate-object-damage",
      participantId: requiredString(
        event.participantId,
        "participante do objeto",
      ),
      intent,
      failureDegrees,
      source: "toughness-check",
    };
  }

  if (eventType === "repair-object") {
    const event = body.event;
    assertExactFields(
      event,
      ["type", "participantId", "check", "source"],
      "evento de reparo de objeto contém campos inválidos",
    );
    if (event.source !== "technology-check") {
      throw new Error("origem do reparo de objeto é inválida");
    }
    return {
      type: "repair-object",
      participantId: requiredString(
        event.participantId,
        "participante do objeto",
      ),
      check: parseTechnologyRepairCheck(event.check),
      source: "technology-check",
    };
  }

  if (
    EQUIPMENT_LIFECYCLE_EVENT_TYPES.has(
      eventType as EquipmentLifecycleEvent["type"],
    )
  ) {
    return parseEquipmentLifecycleEvent(body.event);
  }

  if (eventType === "board-vehicle") {
    const event = body.event;
    assertFieldsWithOptional(
      event,
      ["type", "passengerId", "vehicleParticipantId"],
      ["expectedVersion"],
      "evento de embarque contém campos inválidos",
    );
    return {
      type: "board-vehicle",
      ...optionalPostureVersion(event.expectedVersion),
      passengerId: requiredString(event.passengerId, "passageiro do veículo"),
      vehicleParticipantId: requiredString(
        event.vehicleParticipantId,
        "participante do veículo",
      ),
    };
  }

  if (eventType === "leave-vehicle") {
    const event = body.event;
    assertFieldsWithOptional(
      event,
      ["type", "passengerId"],
      ["expectedVersion"],
      "evento de desembarque contém campos inválidos",
    );
    return {
      type: "leave-vehicle",
      ...optionalPostureVersion(event.expectedVersion),
      passengerId: requiredString(event.passengerId, "passageiro do veículo"),
    };
  }

  if (eventType === "teleport") {
    const event = body.event;
    assertExactFields(
      event,
      [
        "type",
        "participantId",
        "position",
        "expectedVersion",
        "gmConfirmedTeleportDestination",
        ...(Object.hasOwn(event, "mode") ? ["mode"] : []),
      ],
      "Teleporte recebeu campos inválidos",
    );
    const position = parseSpatialPosition(event.position);
    if (
      position === null ||
      (Object.hasOwn(event, "mode") && event.mode !== "extended") ||
      event.gmConfirmedTeleportDestination !== true ||
      typeof event.expectedVersion !== "number" ||
      !Number.isSafeInteger(event.expectedVersion) ||
      event.expectedVersion < 0
    ) {
      throw new Error(
        "Teleporte exige destino, versão e confirmação do mestre",
      );
    }
    return {
      type: "teleport",
      participantId: requiredString(
        event.participantId,
        "participante do Teleporte",
      ),
      position,
      expectedVersion: event.expectedVersion,
      gmConfirmedTeleportDestination: true,
      ...(event.mode === "extended" ? { mode: "extended" } : {}),
    };
  }

  if (eventType === "leap") {
    const event = body.event;
    assertExactFields(
      event,
      [
        "type",
        "participantId",
        "position",
        "expectedVersion",
        "gmConfirmedGroundedPath",
      ],
      "Salto recebeu campos inválidos",
    );
    const position = parseSpatialPosition(event.position);
    if (
      position === null ||
      event.gmConfirmedGroundedPath !== true ||
      typeof event.expectedVersion !== "number" ||
      !Number.isSafeInteger(event.expectedVersion) ||
      event.expectedVersion < 0
    ) {
      throw new Error("Salto exige destino, versão e confirmação do mestre");
    }
    return {
      type: "leap",
      participantId: requiredString(
        event.participantId,
        "participante do Salto",
      ),
      position,
      expectedVersion: event.expectedVersion,
      gmConfirmedGroundedPath: true,
    };
  }

  if (eventType === "set-minion-category") {
    const input = body.event;
    assertExactFields(input, ["type", "participantId", "minion", "expectedVersion"], "Classificação de capanga inválida.");
    const expectedVersion = safeInteger(input.expectedVersion, "versão");
    if (expectedVersion < 1 || typeof input.minion !== "boolean") throw new Error("Classificação ou versão inválida.");
    return { type: eventType, expectedVersion, minion: input.minion,
      participantId: requiredString(input.participantId, "personagem"),
    };
  }

  if (eventType === "set-position-lock") {
    const input = body.event;
    assertExactFields(input, ["type", "participantId", "anchor", "locked", "expectedVersion"], "Trava de posição inválida.");
    const expectedVersion = safeInteger(input.expectedVersion, "versão");
    if (expectedVersion < 1 || typeof input.locked !== "boolean" ||
        (input.anchor !== "token" && input.anchor !== "remote-vehicle")) throw new Error("Trava de posição inválida.");
    return { type: eventType, participantId: requiredString(input.participantId, "peça"), anchor: input.anchor, locked: input.locked, expectedVersion };
  }
  if (eventType === "set-position" || eventType === "set-vehicle-position") {
    const event = body.event;
    assertFieldsWithOptional(event, ["type", "participantId", "position"], ["expectedVersion"],
      "O evento de posição contém campos inválidos.");
    const expectedVersion = event.expectedVersion === undefined ? undefined : safeInteger(event.expectedVersion, "versão");
    if (expectedVersion !== undefined && expectedVersion < 0) throw new Error("A versão do encontro é inválida.");
    return {
      type: eventType,
      participantId: requiredString(event.participantId, "participante da posição"),
      position: parseSpatialPosition(event.position),
      ...(expectedVersion === undefined ? {} : { expectedVersion }),
    };
  }

  if (eventType === "move-vehicle") {
    const event = body.event;
    assertFieldsWithOptional(
      event,
      ["type", "participantId", "mode", "position"],
      ["controlMode", "expectedVersion"],
      "evento de movimento de veículo contém campos inválidos",
    );
    const mode = requiredString(event.mode, "modo de movimento do veículo");
    if (!["ground", "water", "air", "space", "special"].includes(mode)) {
      throw new Error("modo de movimento do veículo é inválido");
    }
    const position = parseSpatialPosition(event.position);
    if (position === null) {
      throw new Error("movimento de veículo exige uma posição de destino");
    }
    return {
      type: "move-vehicle",
      ...optionalPostureVersion(event.expectedVersion),
      participantId: requiredString(
        event.participantId,
        "participante do movimento de veículo",
      ),
      mode: mode as "ground" | "water" | "air" | "space" | "special",
      position,
      ...(event.controlMode === undefined
        ? {}
        : { controlMode: parseOptionalVehicleControlMode(event.controlMode) }),
    };
  }

  if (eventType === "vehicle-maneuver") {
    const event = body.event;
    assertFieldsWithOptional(
      event,
      ["type", "participantId", "mode", "maneuverId", "position"],
      ["controlMode", "expectedVersion"],
      "evento de manobra de veículo contém campos inválidos",
    );
    const mode = requiredString(event.mode, "modo de movimento do veículo");
    if (!["ground", "water", "air", "space", "special"].includes(mode)) {
      throw new Error("modo de movimento do veículo é inválido");
    }
    const maneuverId = requiredString(event.maneuverId, "manobra de veículo");
    if (!isVehicleManeuverId(maneuverId)) {
      throw new Error("manobra de veículo é inválida");
    }
    const position = parseSpatialPosition(event.position);
    if (position === null) {
      throw new Error("manobra de veículo exige uma posição de destino");
    }
    return {
      type: "vehicle-maneuver",
      ...optionalPostureVersion(event.expectedVersion),
      participantId: requiredString(
        event.participantId,
        "participante da manobra de veículo",
      ),
      mode: mode as "ground" | "water" | "air" | "space" | "special",
      maneuverId,
      position,
      ...(event.controlMode === undefined
        ? {}
        : { controlMode: parseOptionalVehicleControlMode(event.controlMode) }),
    };
  }

  if (eventType === "resolve-vehicle-pursuit") {
    const event = body.event;
    assertFieldsWithOptional(
      event,
      ["type", "pursuerParticipantId", "pursuedParticipantId"],
      ["expectedVersion"],
      "evento de perseguição de veículo contém campos inválidos",
    );
    return {
      type: "resolve-vehicle-pursuit",
      ...optionalPostureVersion(event.expectedVersion),
      pursuerParticipantId: requiredString(
        event.pursuerParticipantId,
        "participante perseguidor",
      ),
      pursuedParticipantId: requiredString(
        event.pursuedParticipantId,
        "participante perseguido",
      ),
    };
  }

  if (eventType === "deploy-alternate-vehicle") {
    const event = body.event;
    assertFieldsWithOptional(
      event,
      ["type", "participantId", "assetId"],
      ["expectedVersion"],
      "evento de veículo alternativo contém campos inválidos",
    );
    return {
      type: "deploy-alternate-vehicle",
      ...optionalPostureVersion(event.expectedVersion),
      participantId: requiredString(
        event.participantId,
        "participante do veículo alternativo",
      ),
      assetId: requiredString(event.assetId, "ativo do veículo alternativo"),
    };
  }

  if (eventType === "set-size-rank") {
    const event = body.event;
    const allowedFields = new Set(["type", "participantId", "sizeRank"]);
    const fields = Object.keys(event);
    if (
      fields.length !== allowedFields.size ||
      fields.some((field) => !allowedFields.has(field))
    ) {
      throw new Error("evento de tamanho contém campos inválidos");
    }
    return {
      type: "set-size-rank",
      participantId: requiredString(
        event.participantId,
        "participante do tamanho",
      ),
      sizeRank: getEffectiveCharacterSizeRank(
        integer(event.sizeRank, "rank de tamanho"),
      ),
    };
  }

  if (eventType === "confirm-inanimate-object-mass") {
    const { event } = body;
    assertExactFields(event, ["type", "participantId", "massRank"], "evento de massa inválido");
    return { type: eventType, participantId: requiredString(event.participantId, "objeto"),
      massRank: safeInteger(event.massRank, "graduação de massa") };
  }

  if (eventType === "add-confirmed-movement-zone") {
    const { event } = body;
    if (Object.keys(event).length !== 2 || !Object.hasOwn(event, "zone"))
      throw new Error("Evento de terreno com campos inválidos.");
    return { type: eventType, zone: parseConfirmedMovementZone(event.zone) };
  }

  if (eventType === "remove-confirmed-movement-zone") {
    const { event } = body;
    if (Object.keys(event).length !== 2 || !Object.hasOwn(event, "zoneId") ||
      typeof event.zoneId !== "string" || event.zoneId.trim() !== event.zoneId ||
      !event.zoneId || event.zoneId.length > 128)
      throw new Error("Informe apenas o ID da região confirmada.");
    return { type: eventType, zoneId: event.zoneId };
  }

  if (eventType === "add-line-of-effect-blocker") {
    const event = body.event;
    const allowedFields = new Set(["type", "blocker"]);
    const fields = Object.keys(event);
    if (
      fields.length !== allowedFields.size ||
      fields.some((field) => !allowedFields.has(field))
    ) {
      throw new Error(
        "evento de bloqueador de linha de efeito contém campos inválidos",
      );
    }
    return {
      type: "add-line-of-effect-blocker",
      blocker: parseLineOfEffectBlocker(event.blocker),
    };
  }

  if (eventType === "remove-line-of-effect-blocker") {
    const event = body.event;
    const allowedFields = new Set(["type", "blockerId"]);
    const fields = Object.keys(event);
    if (
      fields.length !== allowedFields.size ||
      fields.some((field) => !allowedFields.has(field))
    ) {
      throw new Error(
        "evento de remoção de bloqueador contém campos inválidos",
      );
    }
    return {
      type: "remove-line-of-effect-blocker",
      blockerId: requiredString(event.blockerId, "id do bloqueador"),
    };
  }

  if (
    eventType === "add-perception-blocker" ||
    eventType === "remove-perception-blocker"
  ) {
    const event = body.event;
    const allowedFields = new Set(["type", "participantId", "sense"]);
    const fields = Object.keys(event);
    if (
      fields.length !== allowedFields.size ||
      fields.some((field) => !allowedFields.has(field))
    ) {
      throw new Error(
        "evento de bloqueador de percepção contém campos inválidos",
      );
    }
    return {
      type: eventType,
      participantId: requiredString(
        event.participantId,
        "participante do bloqueador de percepção",
      ),
      sense: requiredString(event.sense, "sentido do bloqueador de percepção"),
    };
  }

  if (eventType === "break-entrancement-threat") {
    assertExactFields(
      body.event,
      ["type", "participantId", "conditionInstanceId"],
      "A confirmação de ameaça aceita apenas personagem e condição.",
    );
    return {
      type: eventType,
      participantId: requiredString(body.event.participantId, "personagem"),
      conditionInstanceId: requiredString(body.event.conditionInstanceId, "condição"),
    };
  }

  if (eventType === "connected-favor") {
    const event = body.event;
    const { method, expectedVersion } = event;
    if ((method !== "persuasion" && method !== "hero-point") ||
        typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1 ||
        event.establishedContact !== true || event.sufficientSceneTime !== true)
      throw new Error("Confirme contato registrado, meio de contato e tempo de cena.");
    const fields = ["type", "participantId", "contactId", "establishedContact", "sufficientSceneTime", "method", "expectedVersion"];
    fields.push(method === "hero-point" ? "playerAuthorized" : "difficulty");
    assertExactFields(event, fields, "Campos de Conectado inválidos.");
    const common = { type: eventType, participantId: requiredString(event.participantId, "personagem"),
      contactId: requiredString(event.contactId, "contato"), establishedContact: true, sufficientSceneTime: true, expectedVersion } as const;
    if (method === "hero-point") {
      if (event.playerAuthorized !== true) throw new Error("Confirme que o jogador autorizou o ponto heroico.");
      return { ...common, method, playerAuthorized: true };
    }
    const difficulty = event.difficulty;
    if (typeof difficulty !== "number" || !Number.isSafeInteger(difficulty) || difficulty < 10 || difficulty > 100)
      throw new Error("Informe a CD de Persuasão para o favor.");
    return { ...common, method, difficulty };
  }

  if (eventType === "fascinate") {
    const event = body.event;
    const { operation, expectedVersion } = event;
    if ((operation !== "start" && operation !== "maintain" && operation !== "stop") ||
      typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1)
      throw new Error("Operação de Fascinar inválida.");
    const fields = ["type", "operation", "expectedVersion", "participantId"];
    if (operation !== "stop") fields.push("noImmediateDanger");
    if (operation === "start") fields.push("targetIds", "skill");
    assertExactFields(event, fields, "Campos de Fascinar inválidos.");
    const identity = { type: eventType, expectedVersion, participantId: requiredString(event.participantId, "personagem") } as const;
    if (operation === "stop") return { ...identity, operation };
    if (event.noImmediateDanger !== true) throw new Error("Confirme que não há perigo imediato.");
    if (operation === "maintain") return { ...identity, operation, noImmediateDanger: true };
    if (!Array.isArray(event.targetIds) || event.targetIds.length < 1 || event.targetIds.length > 12 || !isRecord(event.skill))
      throw new Error("Selecione alvos e uma perícia.");
    const targetIds = event.targetIds.map((value) => requiredString(value, "alvo"));
    if (new Set(targetIds).size !== targetIds.length || targetIds.includes(identity.participantId))
      throw new Error("Selecione alvos diferentes.");
    if (Object.keys(event.skill).length !== 1) throw new Error("Perícia inválida.");
    const skill: FascinateChoice = isFascinateSkill(event.skill.skillId) ? { skillId: event.skill.skillId }
      : { expertise: requiredString(event.skill.expertise, "especialidade").trim() };
    if ("expertise" in skill && skill.expertise.length > 100) throw new Error("Especialidade inválida.");
    return { ...identity, operation, noImmediateDanger: true, targetIds, skill };
  }

  if (eventType === "hide-in-plain-sight") {
    const event = body.event;
    const { cover, distanceFeet, movement, expectedVersion } = event;
    assertExactFields(event, ["type", "participantId", "observerId", "cover", "distanceFeet", "movement", "expectedVersion"],
      "Campos de Ocultar-se à Plena Vista inválidos.");
    if ((cover !== "cover" && cover !== "concealment") || (movement !== "ground" && movement !== "flight") ||
        typeof distanceFeet !== "number" || !Number.isFinite(distanceFeet) || distanceFeet < 0 ||
        typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1)
      throw new Error("Confirme a cobertura, a distância e o movimento.");
    return { type: eventType, participantId: requiredString(event.participantId, "personagem"),
      observerId: requiredString(event.observerId, "observador"), cover, distanceFeet, movement, expectedVersion };
  }

  if (eventType === "favored-environment") {
    const event = body.event;
    const { operation, expectedVersion } = event;
    if ((operation !== "choose" && operation !== "leave") ||
        typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1)
      throw new Error("Informe a operação e a versão do encontro.");
    const fields = ["type", "operation", "expectedVersion", "participantId"];
    if (operation === "choose") fields.push("mode", "confirmedEnvironment");
    assertExactFields(event, fields, "Campos de Ambiente Favorito inválidos.");
    const identity = { type: eventType, participantId: requiredString(event.participantId, "personagem"), expectedVersion } as const;
    if (operation === "leave") return { ...identity, operation };
    const confirmedEnvironment = parseFavoredEnvironmentFocus(event.confirmedEnvironment);
    if (!confirmedEnvironment || (event.mode !== "attack" && event.mode !== "active-defense"))
      throw new Error("Confirme o ambiente e escolha ataque ou defesa ativa.");
    return { ...identity, operation, mode: event.mode, confirmedEnvironment };
  }

  if (eventType === "social-interaction") {
    const event = body.event;
    const { purpose, targetNature, communication, appearanceMatters, expectedVersion } = event;
    if (!isSocialPurpose(purpose) || (targetNature !== "animal" && targetNature !== "other") ||
        (communication !== "understands" && communication !== "cannot-understand") ||
        typeof appearanceMatters !== "boolean" || typeof expectedVersion !== "number" ||
        !Number.isSafeInteger(expectedVersion) || expectedVersion < 1)
      throw new Error("Campos inválidos de interação social.");
    const fields = ["type", "purpose", "targetNature", "communication", "appearanceMatters", "expectedVersion", "participantId", "targetId"];
    const opposed = purpose === "deceive" || purpose === "coerce" || purpose === "read-target";
    const hasFoeContext = Object.hasOwn(event, "foeContext");
    const foeContext = hasFoeContext ? parseFavoredFoeFocus(event.foeContext) : undefined;
    if (hasFoeContext && !foeContext) throw new Error("Categoria de inimigo inválida.");
    if (foeContext) fields.push("foeContext");
    if (!opposed) fields.push("difficulty");
    assertExactFields(event, fields, "Campos inválidos de interação social.");
    const common = { type: eventType, targetNature, communication, appearanceMatters, expectedVersion,
      ...(foeContext ? { foeContext } : {}),
      participantId: requiredString(event.participantId, "autor"), targetId: requiredString(event.targetId, "alvo") } as const;
    if (opposed) return { ...common, purpose };
    const difficulty = event.difficulty;
    if (typeof difficulty !== "number" || !Number.isSafeInteger(difficulty) || difficulty < 0 || difficulty > 100)
      throw new Error("CD inválida.");
    return { ...common, purpose, difficulty };
  }

  if (eventType === "adjudicate-benefit") {
    const event = body.event;
    const { benefitKind, expectedVersion, decision } = event;
    assertExactFields(event, ["type", "participantId", "benefitKind", "decision", "publicSummary", "expectedVersion"],
      "Campos de Benefício inválidos.");
    const publicSummary = requiredString(event.publicSummary, "justificativa pública").trim();
    if (!isBenefitKind(benefitKind) || typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) ||
        expectedVersion < 1 || (decision !== "accepted" && decision !== "not-applicable") || publicSummary.length > 240)
      throw new Error("Informe uma decisão válida para o benefício escolhido.");
    return { type: eventType, participantId: requiredString(event.participantId, "personagem"),
      benefitKind, expectedVersion, decision, publicSummary };
  }

  if (eventType === "meditative-trance") {
    const event = body.event;
    const { operation, expectedVersion } = event;
    if (typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) ||
      expectedVersion < 1 || (operation !== "enter" && operation !== "assess" && operation !== "leave"))
      throw new Error("Escolha uma operação de Transe e informe a versão atual.");
    const fields = ["type", "participantId", "expectedVersion", "operation"];
    if (operation === "enter") fields.push("uninterruptedSeconds");
    if (operation === "assess") fields.push("observerId");
    assertExactFields(event, fields, "Campos de Transe inválidos.");
    const common = { type: eventType, expectedVersion, participantId: requiredString(event.participantId, "personagem") } as const;
    if (operation === "leave") return { ...common, operation };
    if (operation === "assess") return { ...common, operation, observerId: requiredString(event.observerId, "observador") };
    const elapsed = event.uninterruptedSeconds;
    if (typeof elapsed !== "number" || !Number.isSafeInteger(elapsed) || elapsed < 60 || elapsed > 31_536_000)
      throw new Error("Confirme um minuto ininterrupto de meditação.");
    return { ...common, operation, uninterruptedSeconds: elapsed };
  }

  if (eventType === "daze") {
    const event = body.event;
    assertExactFields(event, ["type", "participantId", "targetId", "skillId", "interaction", "expectedVersion"],
      "Campos de Atordoar inválidos.");
    const { interaction, expectedVersion, skillId } = event;
    if (!isDazeSkillId(skillId) || typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion)
      || expectedVersion < 1 || (interaction !== "understands" && interaction !== "cannot-understand"
        && interaction !== "unaware" && interaction !== "immune"))
      throw new Error("Informe a perícia, a interação e a versão atual do encontro.");
    return {
      type: eventType,
      participantId: requiredString(event.participantId, "autor"),
      targetId: requiredString(event.targetId, "alvo"),
      skillId, interaction, expectedVersion,
    };
  }

  if (eventType === "treatment-revive") {
    const event = body.event;
    assertExactFields(event, ["type", "participantId", "targetId", "conditionInstanceId", Object.hasOwn(event, "tools") ? "tools" : "withoutSupplies", "expectedVersion"],
      "Campos de Reviver inválidos.");
    const supplies = isToolAvailability(event.tools) && !Object.hasOwn(event, "withoutSupplies")
      ? { tools: event.tools }
      : typeof event.withoutSupplies === "boolean" && !Object.hasOwn(event, "tools")
        ? { withoutSupplies: event.withoutSupplies }
        : undefined;
    if (typeof event.expectedVersion !== "number" || !Number.isSafeInteger(event.expectedVersion) ||
        event.expectedVersion < 1 || !supplies)
      throw new Error("Informe suprimentos e uma versão válida para Reviver.");
    return {
      type: eventType,
      participantId: requiredString(event.participantId, "Personagem que faz o Tratamento"),
      targetId: requiredString(event.targetId, "Paciente"),
      conditionInstanceId: requiredString(event.conditionInstanceId, "Condição a remover"),
      ...supplies, expectedVersion: event.expectedVersion,
    };
  }

  if (eventType === "gm-adjudicate-skill-check") {
    const event = body.event;
    const participantId = requiredString(event.participantId, "participante");
    const skillId = requiredString(event.skillId, "perícia");
    const taskContext = requiredString(event.taskContext, "taskContext");
    const resultSummary = requiredString(event.resultSummary, "resultSummary");
    const gmDecision = requiredString(event.gmDecision, "gmDecision");
    if (!INITIAL_SKILLS.some((skill) => skill.id === skillId)) {
      throw new Error("perícia não pertence à coleção inicial");
    }
    if (
      event.specialization !== undefined &&
      typeof event.specialization !== "string"
    ) {
      throw new Error("especialização deve ser uma string");
    }
    if (
      event.gmApproved !== undefined &&
      typeof event.gmApproved !== "boolean"
    ) {
      throw new Error("gmApproved deve ser um booleano");
    }
    const context =
      event.contextualUseId === undefined
        ? undefined
        : findContextualSkillUse(
            skillId,
            requiredString(event.contextualUseId, "uso contextual"),
          );
    if (event.contextualUseId !== undefined && context === undefined) {
      throw new Error("uso contextual incompatível com a perícia");
    }
    const allowedFields = new Set([
      "type",
      "participantId",
      "skillId",
      "contextualUseId",
      "specialization",
      "taskContext",
      "gmApproved",
      "resultSummary",
      "gmDecision",
    ]);
    const fields = Object.keys(event);
    if (fields.some((field) => !allowedFields.has(field))) {
      throw new Error(
        "evento de adjudicação de perícia contém campos inválidos",
      );
    }
    return {
      type: "gm-adjudicate-skill-check",
      participantId,
      skillId,
      ...(context === undefined ? {} : { contextualUseId: context.id }),
      taskContext,
      resultSummary,
      gmDecision,
      ...(event.specialization !== undefined
        ? {
            specialization: requiredString(
              event.specialization,
              "especialização",
            ),
          }
        : {}),
      ...(event.gmApproved !== undefined
        ? { gmApproved: event.gmApproved }
        : {}),
    };
  }

  if (eventType === "advance-turn" || eventType === "delay-turn") {
    const input = body.event;
    const fields = eventType === "advance-turn"
      ? ["type", "cloudReview", "expectedVersion"]
      : ["type", "participantId", "expectedVersion"];
    if (Object.keys(input).some((field) => !fields.includes(field))) {
      throw new Error("O comando de turno contém campos inválidos.");
    }
    const expectedVersion = input.expectedVersion;
    if (
      expectedVersion !== undefined &&
      (typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1)
    ) {
      throw new Error("A versão do encontro é inválida.");
    }
    const version = expectedVersion === undefined ? {} : { expectedVersion };
    return eventType === "advance-turn"
      ? {
          type: "advance-turn",
          ...version,
          ...(input.cloudReview === undefined ? {} : { cloudReview: parseElevatedCloudReview(input.cloudReview) }),
        }
      : {
          type: "delay-turn",
          participantId: requiredString(input.participantId, "participante"),
          ...version,
        };
  }

  return body.event as EncounterEvent;
}
