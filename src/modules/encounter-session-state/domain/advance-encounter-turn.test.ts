import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import {
  createAfflictionStages,
  type AfflictionRecoverySaveRequest,
  type ProgressiveAfflictionSaveRequest,
} from "../../power-uses/domain/execute-power-saving-affliction";
import type { PowerHomingAttackRequest } from "../../power-uses/domain/execute-power-attack";
import type { PowerHomingDamageResistanceRequest } from "../../power-uses/domain/execute-power-attack-damage-resistance";
import type { PowerHomingMultiTargetAfflictionRequest } from "../../power-uses/domain/execute-power-attack-homing-multi-target-affliction";
import type { PowerHomingMultiTargetDamageResistanceRequest } from "../../power-uses/domain/execute-power-attack-homing-multi-target-damage";
import type { PowerHomingMultiTargetWeakenRequest } from "../../power-uses/domain/execute-power-attack-homing-multi-target-weaken";
import type { SecondaryAfflictionRequest } from "../../power-uses/domain/execute-secondary-power-attack-affliction";
import type { SecondaryWeakenRequest } from "../../power-uses/domain/execute-secondary-power-attack-weaken";
import type { PowerHomingWeakenRequest } from "../../power-uses/domain/execute-power-attack-weaken";
import type { ProgressivePowerWeakenRequest } from "../../power-uses/domain/execute-power-attack-weaken";
import type { ProgressiveSimultaneousPowerWeakenRequest } from "../../power-uses/domain/execute-progressive-simultaneous-weaken";
import type { CharacterSavingThrowCharacter } from "../../combat-resolution";
import {
  createCloudAreaSchedules,
  type CloudAreaSchedule,
} from "../../power-uses/domain/cloud-area-schedule";
import {
  createSecondaryEffectSchedule,
  type SecondaryEffectScheduleState,
} from "../../power-uses/domain/secondary-effect-schedule";
import { createHomingAttackSchedule } from "../../power-uses/domain/homing-attack-schedule";
import { createHomingMultiTargetDamageSchedule } from "../../power-uses/domain/homing-multi-target-damage-schedule";
import { createHomingMultiTargetAfflictionSchedule } from "../../power-uses/domain/homing-multi-target-affliction-schedule";
import { createHomingMultiTargetWeakenSchedule } from "../../power-uses/domain/homing-multi-target-weaken-schedule";
import { createHomingMultiTargetScheduleState } from "../../power-uses/domain/homing-multi-target-schedule";
import { createProgressiveAfflictionSchedule } from "../../power-uses/domain/progressive-affliction-schedule";
import { createAfflictionRecoverySchedule } from "../../power-uses/domain/affliction-recovery-schedule";
import { createProgressivePowerWeakenSchedule } from "../../power-uses/domain/progressive-weaken-schedule";
import { createProgressiveSimultaneousWeakenSchedule } from "../../power-uses/domain/progressive-simultaneous-weaken-schedule";
import {
  decideHeroPointUse,
  requestHeroPointUse,
} from "../../hero-point-uses/domain/adjudicated-hero-point";
import { applySessionEvent, createSessionState } from "../../session-state";
import { advanceEncounterTurn } from "./advance-encounter-turn";

const afflictionEffect: Effect = {
  id: "aflicao",
  name: "Aflição",
  baseCost: 1,
  description: "Condição",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const progressivePower: Power = {
  id: "progressive-power",
  name: "Laço progressivo",
  effects: [afflictionEffect],
  rank: 5,
  descriptors: [],
  modifiers: [
    {
      id: "progressiva-1",
      modifierId: "progressiva",
      modifier: {
        id: "progressiva",
        name: "Progressiva",
        type: "extra",
        costPerRank: 2,
        appliesTo: ["aflicao"],
        description: "Aumenta um grau",
      },
    },
  ],
  effectOptions: {
    aflicao: {
      aflicaoResistencia: "vontade",
      aflicaoGrau1: "tonto",
      aflicaoGrau2: "atordoado",
      aflicaoGrau3: "incapacitado",
    },
  },
};

const recoveryPower: Power = {
  ...progressivePower,
  id: "recovery-power",
  name: "Laço recuperável",
  modifiers: [],
};

const secondaryAfflictionPower: Power = {
  ...recoveryPower,
  id: "secondary-affliction-power",
  name: "Laço secundário",
  modifiers: [
    {
      id: "secondary-effect-1",
      modifierId: "efeito-secundario",
      modifier: {
        id: "efeito-secundario",
        name: "Efeito Secundário",
        type: "extra",
        costPerRank: 1,
        description: "Repete o efeito no turno seguinte.",
      },
    } satisfies ModifierInstance,
  ],
};

const secondaryDamageEffect: Effect = {
  id: "dano",
  name: "Dano",
  baseCost: 1,
  description: "Dano secundário",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const secondaryDamagePower: Power = {
  id: "secondary-damage-power",
  name: "Dano secundário",
  effects: [secondaryDamageEffect],
  rank: 5,
  descriptors: [],
  modifiers: [
    {
      id: "secondary-effect-1",
      modifierId: "efeito-secundario",
      modifier: {
        id: "efeito-secundario",
        name: "Efeito Secundário",
        type: "extra",
        costPerRank: 1,
        description: "Repete o efeito no turno seguinte.",
      },
    } satisfies ModifierInstance,
  ],
};

const cloudNullifyPower: Power = {
  id: "cloud-nullify-power",
  name: "Nuvem nula",
  effects: [
    {
      id: "nulificar",
      name: "Nulificar",
      baseCost: 1,
      description: "Nulifica um efeito",
      category: "controle",
      action: "padrao",
      range: "distancia",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: ["energia"],
  modifiers: [
    {
      id: "cloud-area-1",
      modifierId: "area",
      modifier: {
        id: "area",
        name: "Área",
        type: "extra",
        costPerRank: 1,
        description: "Afeta uma área",
      },
    } satisfies ModifierInstance,
  ],
};

const cloudTargetCharacter: CharacterSavingThrowCharacter = {
  attributes: [
    { id: "AGI", value: 0 },
    { id: "VIG", value: 0 },
    { id: "PRO", value: 0 },
  ],
  defenses: {
    aparar: 0,
    esquiva: 0,
    fortitude: 0,
    resistencia: 0,
    vontade: 0,
  },
};

const progressiveWeakenEffect: Effect = {
  id: "enfraquecer",
  name: "Enfraquecer",
  baseCost: 1,
  description: "Reduz uma característica",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const progressiveWeakenPower: Power = {
  id: "progressive-weaken-power",
  name: "Dreno progressivo",
  effects: [progressiveWeakenEffect],
  rank: 5,
  descriptors: [],
  modifiers: [
    {
      id: "progressive-weaken-1",
      modifierId: "progressiva",
      modifier: {
        id: "progressiva",
        name: "Progressiva",
        type: "extra",
        costPerRank: 2,
        appliesTo: ["enfraquecer"],
        description: "Enfraquece novamente a cada turno.",
      },
    },
  ],
};

const secondaryWeakenPower: Power = {
  ...progressiveWeakenPower,
  id: "secondary-weaken-power",
  name: "Dreno secundário",
  modifiers: [
    {
      id: "secondary-effect-1",
      modifierId: "efeito-secundario",
      modifier: {
        id: "efeito-secundario",
        name: "Efeito Secundário",
        type: "extra",
        costPerRank: 1,
        description: "Repete o efeito no turno seguinte.",
      },
    } satisfies ModifierInstance,
  ],
};

const progressiveSimultaneousWeakenPower: Power = {
  ...progressiveWeakenPower,
  id: "progressive-simultaneous-weaken-power",
  name: "Dreno progressivo simultâneo",
  modifiers: [
    {
      id: "broad-1",
      modifierId: "amplo",
      modifier: {
        id: "amplo",
        name: "Amplo",
        type: "extra",
        costPerRank: 1,
        appliesTo: ["enfraquecer"],
        description: "Conjunto amplo.",
      },
    },
    {
      id: "simultaneous-1",
      modifierId: "simultaneo",
      modifier: {
        id: "simultaneo",
        name: "Simultâneo",
        type: "extra",
        costPerRank: 1,
        appliesTo: ["enfraquecer"],
        description: "Traços simultâneos.",
      },
    },
    ...progressiveWeakenPower.modifiers,
  ],
};

const homingPower: Power = {
  id: "homing-power-1",
  name: "Rajada teleguiada",
  effects: [
    {
      id: "ranged-strike-1",
      name: "Rajada",
      baseCost: 1,
      description: "Ataque à distância.",
      category: "ataque",
      action: "padrao",
      range: "distancia",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: [],
  modifiers: [
    {
      id: "homing-1",
      modifierId: "teleguiado",
      modifier: {
        id: "teleguiado",
        name: "Teleguiado",
        type: "extra",
        costPerRank: 1,
        isFlat: true,
        description: "Tenta novamente no próximo turno.",
      },
    },
  ],
};

const homingPowerWithTwoApplications: Power = {
  ...homingPower,
  id: "homing-power-2",
  modifiers: [
    ...homingPower.modifiers,
    {
      ...homingPower.modifiers[0],
      id: "homing-2",
    },
  ],
};

const homingDamagePower: Power = {
  ...homingPower,
  id: "homing-damage-power-1",
  name: "Rajada teleguiada de dano",
  effects: [
    {
      ...homingPower.effects[0],
      id: "dano",
      name: "Dano",
    },
  ],
};

const homingDamagePowerWithTwoApplications: Power = {
  ...homingDamagePower,
  id: "homing-damage-power-2",
  modifiers: [
    ...homingDamagePower.modifiers,
    {
      ...homingDamagePower.modifiers[0],
      id: "homing-damage-2",
    },
  ],
};

const homingAfflictionPower: Power = {
  ...homingPower,
  id: "homing-affliction-power-1",
  name: "Laço mental teleguiado",
  effects: [
    {
      ...homingPower.effects[0],
      id: "aflicao",
      name: "Aflição",
    },
  ],
  effectOptions: {
    aflicao: {
      aflicaoResistencia: "vontade",
      aflicaoGrau1: "tonto",
      aflicaoGrau2: "atordoado",
      aflicaoGrau3: "incapacitado",
    },
  },
};

const homingAfflictionPowerWithTwoApplications: Power = {
  ...homingAfflictionPower,
  id: "homing-affliction-power-2",
  modifiers: [
    ...homingAfflictionPower.modifiers,
    {
      ...homingAfflictionPower.modifiers[0],
      id: "homing-affliction-2",
    },
  ],
};

const homingWeakenPower: Power = {
  ...progressiveWeakenPower,
  id: "homing-weaken-power-1",
  name: "Dreno teleguiado",
  effects: [{ ...progressiveWeakenEffect, range: "distancia" }],
  modifiers: [
    {
      id: "homing-weaken-1",
      modifierId: "teleguiado",
      modifier: {
        id: "teleguiado",
        name: "Teleguiado",
        type: "extra",
        costPerRank: 1,
        isFlat: true,
        description: "Tenta novamente no próximo turno.",
      },
    } satisfies ModifierInstance,
  ],
};

const homingWeakenPowerWithTwoApplications: Power = {
  ...homingWeakenPower,
  id: "homing-weaken-power-2",
  modifiers: [
    ...homingWeakenPower.modifiers,
    {
      ...homingWeakenPower.modifiers[0],
      id: "homing-weaken-2",
    },
  ],
};

function createStartedEncounter() {
  let encounter = createEncounterState("encounter-1");
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "alice", label: "Alice", initiative: 20 },
  }).state;
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "bob", label: "Bob", initiative: 10 },
  }).state;
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function createStartedEncounterWithSecondTarget() {
  let encounter = createEncounterState("encounter-1");
  for (const participant of [
    { id: "alice", label: "Alice", initiative: 20 },
    { id: "bob", label: "Bob", initiative: 10 },
    { id: "cara", label: "Cara", initiative: 5 },
  ]) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant,
    }).state;
  }
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function createStartedCloudEncounter() {
  let encounter = createEncounterState("cloud-encounter");
  for (const participant of [
    {
      id: "alice",
      label: "Alice",
      initiative: 20,
      characterId: "char-alice",
    },
    {
      id: "bob",
      label: "Bob",
      initiative: 10,
      characterId: "char-bob",
    },
  ]) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant,
    }).state;
  }
  encounter = applyEncounterEvent(encounter, {
    type: "start-encounter",
  }).state;
  encounter = applyEncounterEvent(encounter, {
    type: "set-position",
    participantId: "alice",
    position: { x: 0, y: 0 },
  }).state;
  return applyEncounterEvent(encounter, {
    type: "set-position",
    participantId: "bob",
    position: { x: 15, y: 0 },
  }).state;
}

function createCloudSchedule(
  encounter: ReturnType<typeof createStartedCloudEncounter>,
  session: ReturnType<typeof createSessionWithParticipants>,
): CloudAreaSchedule {
  return createCloudAreaSchedules({
    activationRound: encounter.round,
    actorId: "alice",
    power: cloudNullifyPower,
    effectId: "nulificar",
    targets: [
      {
        targetId: "bob",
        targetEffect: {
          effectId: "target-effect",
          effectRank: 5,
          descriptors: ["energia"],
          innate: false,
          targetRole: "user",
          targetCharacter: {
            character: cloudTargetCharacter,
            session,
            participantId: "bob",
          },
        },
      },
    ],
    origin: { x: 0, y: 0 },
    radiusFeet: 15,
    powerCheck: {
      d20: 20,
      modifiers: [{ label: "Graduação de Nulificar", value: 5 }],
      modifierTotal: 5,
      total: 25,
    },
  })[0]!;
}

function createSessionWithExtraEffort() {
  const withParticipant = applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "condition-alice",
      participantId: "alice",
      conditionId: "healthy",
      label: "Normal",
      components: ["condition"],
      duration: { kind: "rounds", remaining: 2 },
    },
  }).state;
  return applySessionEvent(withParticipant, {
    type: "use-extra-effort",
    participantId: "alice",
    turnKey: "round-1:alice",
    benefit: "bonus",
  }).state;
}

function createSessionWithParticipants() {
  let session = createSessionState();
  for (const participantId of ["alice", "bob"]) {
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId,
      kind: "character",
    }).state;
  }
  return session;
}

function createSessionWithSecondTarget() {
  let session = createSessionState();
  for (const participantId of ["alice", "bob", "cara"]) {
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId,
      kind: "character",
    }).state;
  }
  return session;
}

function createSessionWithMoribundParticipants() {
  let session = applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "moribund-alice",
      participantId: "alice",
      conditionId: "moribundo",
      label: "Moribundo",
      components: ["condition"],
    },
  }).state;
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "moribund-bob",
      participantId: "bob",
      conditionId: "moribundo",
      label: "Moribundo",
      components: ["condition"],
    },
  }).state;
  return session;
}

function createSessionWithProgressiveAffliction() {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "progressive-alice-degree-1",
      participantId: "alice",
      conditionId: "tonto",
      label: "Tonto",
      components: ["condition"],
      source: "power:progressive-power:effect:aflicao",
      stage: 1,
    },
  }).state;
}

function createSessionWithProgressiveWeaken() {
  return applySessionEvent(createSessionState(), {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: "power:progressive-weaken-power:effect:enfraquecer:trait:forca",
      participantId: "alice",
      traitId: "forca",
      points: 3,
      maximum: 5,
      source: "power:progressive-weaken-power:effect:enfraquecer",
      progressive: true,
    },
  }).state;
}

function createSessionWithProgressiveSimultaneousWeaken() {
  let session = createSessionState();
  for (const traitId of ["forca", "agilidade"]) {
    session = applySessionEvent(session, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: `power:${progressiveSimultaneousWeakenPower.id}:effect:enfraquecer:trait:${traitId}`,
        participantId: "alice",
        traitId,
        points: 3,
        maximum: 5,
        source: `power:${progressiveSimultaneousWeakenPower.id}:effect:enfraquecer`,
        progressive: true,
      },
    }).state;
  }
  return session;
}

function homingRequest(): PowerHomingAttackRequest {
  return {
    use: {
      power: homingPower,
      actorId: "bob",
      targetId: "alice",
      rule: { effectId: "ranged-strike-1", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
    },
    attemptsRemaining: 1,
    nextTurnKey: "1:bob",
  };
}

function homingRetryRequestWithTwoAttempts(): PowerHomingAttackRequest {
  const base = homingRequest();
  return {
    ...base,
    use: { ...base.use, power: homingPowerWithTwoApplications },
    attemptsRemaining: 2,
  };
}

function homingDamageRequest(): PowerHomingDamageResistanceRequest {
  return {
    use: {
      use: {
        power: homingDamagePower,
        actorId: "bob",
        targetId: "alice",
        rule: { effectId: "dano", actionType: "standard" },
        modifiers: [],
        targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
      },
      resistanceModifiers: [],
    },
    attemptsRemaining: 1,
    nextTurnKey: "1:bob",
  };
}

function homingMultiTargetDamageRequest(): PowerHomingMultiTargetDamageResistanceRequest {
  return {
    uses: [
      {
        use: {
          use: {
            power: homingDamagePower,
            actorId: "bob",
            targetId: "alice",
            rule: { effectId: "dano", actionType: "standard" },
            modifiers: [],
            targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
          },
          resistanceModifiers: [],
        },
      },
    ],
    attemptsRemaining: 1,
    nextTurnKey: "1:bob",
  };
}

function homingMultiTargetDamageRequestWithTwoAttempts(): PowerHomingMultiTargetDamageResistanceRequest {
  const base = homingMultiTargetDamageRequest();
  return {
    ...base,
    attemptsRemaining: 2,
    uses: base.uses.map((entry) => ({
      use: {
        ...entry.use,
        use: { ...entry.use.use, power: homingDamagePowerWithTwoApplications },
      },
    })),
  };
}

function homingMultiTargetAfflictionRequest(): PowerHomingMultiTargetAfflictionRequest {
  return {
    uses: [
      {
        use: {
          use: {
            power: homingAfflictionPower,
            actorId: "bob",
            targetId: "alice",
            rule: { effectId: "aflicao", actionType: "standard" },
            modifiers: [],
            targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
          },
          resistanceModifiers: [],
          conditionInstanceIdPrefix: "homing-affliction-alice",
        },
      },
    ],
    attemptsRemaining: 1,
    nextTurnKey: "1:bob",
  };
}

const homingAfflictionTargetCharacter = {
  attributes: [
    { id: "VIG", value: 3 },
    { id: "PRO", value: 2 },
    { id: "INT", value: 1 },
    { id: "PRE", value: 1 },
  ],
  defenses: {
    aparar: 2,
    esquiva: 1,
    fortitude: 2,
    resistencia: 3,
    vontade: 2,
  },
};

function createSessionWithAbsentWillTarget() {
  let session = createSessionState();
  session = applySessionEvent(session, {
    type: "register-participant",
    participantId: "alice",
    kind: "character",
    absentAbilities: ["PRE"],
  }).state;
  return applySessionEvent(session, {
    type: "register-participant",
    participantId: "bob",
    kind: "character",
  }).state;
}

function homingMultiTargetAfflictionRequestWithTwoAttempts(): PowerHomingMultiTargetAfflictionRequest {
  const base = homingMultiTargetAfflictionRequest();
  return {
    ...base,
    attemptsRemaining: 2,
    uses: base.uses.map((entry) => ({
      use: {
        ...entry.use,
        use: {
          ...entry.use.use,
          power: homingAfflictionPowerWithTwoApplications,
        },
      },
    })),
  };
}

function homingMultiTargetWeakenRequest(): PowerHomingMultiTargetWeakenRequest {
  return {
    uses: [
      {
        use: {
          use: {
            power: homingWeakenPower,
            actorId: "bob",
            targetId: "alice",
            rule: { effectId: "enfraquecer", actionType: "standard" },
            modifiers: [],
            targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
          },
          traitId: "forca",
          resistanceModifiers: [],
        },
        effectRank: 3,
      },
    ],
    attemptsRemaining: 1,
    nextTurnKey: "1:bob",
  };
}

function homingMultiTargetWeakenRequestWithTwoAttempts(): PowerHomingMultiTargetWeakenRequest {
  const base = homingMultiTargetWeakenRequest();
  return {
    ...base,
    attemptsRemaining: 2,
    uses: base.uses.map((entry) => ({
      ...entry,
      use: {
        ...entry.use,
        use: {
          ...entry.use.use,
          power: homingWeakenPowerWithTwoApplications,
        },
      },
    })),
  };
}

const homingWeakenTargetCharacter = {
  attributes: [
    { id: "VIG", value: 3 },
    { id: "PRO", value: 2 },
    { id: "INT", value: 1 },
    { id: "PRE", value: 1 },
  ],
  defenses: {
    aparar: 2,
    esquiva: 1,
    fortitude: 2,
    resistencia: 3,
    vontade: 2,
  },
};

function createSessionWithAbsentFortitudeTarget() {
  let session = createSessionState();
  session = applySessionEvent(session, {
    type: "register-participant",
    participantId: "alice",
    kind: "character",
    absentAbilities: ["VIG"],
  }).state;
  return applySessionEvent(session, {
    type: "register-participant",
    participantId: "bob",
    kind: "character",
  }).state;
}

function homingWeakenRequest(): PowerHomingWeakenRequest {
  return {
    use: {
      use: {
        power: homingWeakenPower,
        actorId: "bob",
        targetId: "alice",
        rule: { effectId: "enfraquecer", actionType: "standard" },
        modifiers: [],
        targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
      },
      traitId: "forca",
      resistanceModifiers: [],
    },
    attemptsRemaining: 1,
    nextTurnKey: "1:bob",
  };
}

function progressiveAfflictionRequest(): ProgressiveAfflictionSaveRequest {
  return {
    power: progressivePower,
    actorId: "bob",
    targetId: "alice",
    effectId: "aflicao",
    modifiers: [],
    conditionInstanceIdPrefix: "turn-maintenance",
  };
}

function progressiveWeakenRequest(): ProgressivePowerWeakenRequest {
  return {
    power: progressiveWeakenPower,
    actorId: "bob",
    targetId: "alice",
    effectId: "enfraquecer",
    traitId: "forca",
    resistanceModifiers: [],
  };
}

function progressiveSimultaneousWeakenRequest(): ProgressiveSimultaneousPowerWeakenRequest {
  return {
    power: progressiveSimultaneousWeakenPower,
    actorId: "bob",
    targetId: "alice",
    effectId: "enfraquecer",
    traitIds: ["forca", "agilidade"],
    resistanceModifiers: [],
  };
}

function afflictionRecoveryRequest(): AfflictionRecoverySaveRequest {
  return {
    power: recoveryPower,
    actorId: "bob",
    targetId: "alice",
    effectId: "aflicao",
    modifiers: [],
  };
}

function secondaryDamageResistanceRequest() {
  return {
    use: {
      power: secondaryDamagePower,
      actorId: "alice",
      targetId: "bob",
      rule: { effectId: "dano", actionType: "standard" as const },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 15, kind: "defesa" as const },
    },
    resistanceModifiers: [],
    initialTurnKey: "1:alice",
  };
}

function secondaryAfflictionRequest(): SecondaryAfflictionRequest {
  const stages = createAfflictionStages(
    secondaryAfflictionPower,
    "aflicao",
    "bob",
    "secondary-affliction-1",
  );

  return {
    use: {
      power: secondaryAfflictionPower,
      actorId: "alice",
      targetId: "bob",
      rule: { effectId: "aflicao", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
    },
    resistanceModifiers: [],
    conditionInstanceIdPrefix: "secondary-affliction-1",
    save: stages.save,
    stages: stages.stages,
    initialTurnKey: "1:alice",
  };
}

function secondaryWeakenRequest(): SecondaryWeakenRequest {
  return {
    use: {
      power: secondaryWeakenPower,
      actorId: "alice",
      targetId: "bob",
      rule: { effectId: "enfraquecer", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
    },
    traitId: "forca",
    resistanceModifiers: [],
    initialTurnKey: "1:alice",
  };
}

function createSessionWithRecoveryAffliction(targetId = "alice") {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: `recovery-${targetId}-degree-1`,
      participantId: targetId,
      conditionId: "tonto",
      label: "Tonto",
      components: ["condition"],
      source: "power:recovery-power:effect:aflicao",
      stage: 1,
    },
  }).state;
}

describe("advanceEncounterTurn", () => {
  it("runs Secondary Effect resistance for the attacker whose turn ended", () => {
    const encounter = createStartedEncounter();
    let session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "condition-bob",
        participantId: "bob",
        conditionId: "saudavel",
        label: "Normal",
        components: ["condition"],
      },
    }).state;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "condition-alice",
        participantId: "alice",
        conditionId: "saudavel",
        label: "Normal",
        components: ["condition"],
      },
    }).state;
    const roller = vi.fn(() => 20);

    const result = advanceEncounterTurn(encounter, session, {
      secondaryDamageResistances: {
        alice: [secondaryDamageResistanceRequest()],
      },
      rollSecondaryDamageResistance: roller,
    } as never);

    expect(
      (result as { secondaryDamageResistances?: readonly unknown[] })
        .secondaryDamageResistances,
    ).toHaveLength(1);
    expect(roller).toHaveBeenCalledTimes(1);
    expect(result.encounter.actionsByParticipant).toEqual(
      encounter.actionsByParticipant,
    );
  });

  it("runs Secondary Affliction resistance for the attacker whose turn ended", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithParticipants();
    const actionBudgets = structuredClone(encounter.actionsByParticipant);
    const roller = vi.fn(() => 10);

    const result = advanceEncounterTurn(encounter, session, {
      secondaryAfflictionResistances: {
        alice: [secondaryAfflictionRequest()],
      },
      rollSecondaryAffliction: roller,
    } as never);

    expect(result.secondaryAfflictionResistances).toHaveLength(1);
    expect(result.secondaryAfflictionResistances[0].resistance.outcome).toBe(
      "failed",
    );
    expect(result.session.participants.bob.conditions).toEqual([
      expect.objectContaining({
        id: "secondary-affliction-1:degree-2",
        conditionId: "atordoado",
      }),
    ]);
    expect(roller).toHaveBeenCalledTimes(1);
    expect(result.encounter.actionsByParticipant).toEqual(actionBudgets);
  });

  it("runs Secondary Weaken resistance for the attacker whose turn ended", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithParticipants();
    const actionBudgets = structuredClone(encounter.actionsByParticipant);
    const roller = vi.fn(() => 1);

    const result = advanceEncounterTurn(encounter, session, {
      secondaryWeakenResistances: {
        alice: [secondaryWeakenRequest()],
      },
      rollSecondaryWeaken: roller,
    } as never);
    const secondaryWeakens = (
      result as { secondaryWeakenResistances?: readonly unknown[] }
    ).secondaryWeakenResistances;

    expect(secondaryWeakens).toHaveLength(1);
    expect(result.session.participants.bob.weakenedTraits).toEqual([
      expect.objectContaining({
        participantId: "bob",
        traitId: "forca",
        points: 5,
      }),
    ]);
    expect(roller).toHaveBeenCalledTimes(1);
    expect(result.encounter.actionsByParticipant).toEqual(actionBudgets);
  });

  it("consumes queued Secondary Effects exactly at their due turn", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithParticipants();
    const schedule = createSecondaryEffectSchedule(
      "weaken",
      secondaryWeakenRequest(),
    );
    const roller = vi.fn(() => 1);
    const initialState: SecondaryEffectScheduleState = { pending: [] };

    const toBob = advanceEncounterTurn(encounter, session, {
      secondaryEffectSchedule: initialState,
      secondaryEffectSchedules: [schedule],
      rollSecondaryWeaken: roller,
    } as never);
    const toAlice = advanceEncounterTurn(toBob.encounter, toBob.session, {
      secondaryEffectSchedule: toBob.secondaryEffectSchedule,
      rollSecondaryWeaken: roller,
    } as never);

    expect(toBob.secondaryWeakenResistances).toEqual([]);
    expect(toAlice.secondaryWeakenResistances).toEqual([]);
    expect(toAlice.secondaryEffectSchedule.pending).toEqual([schedule]);

    const due = advanceEncounterTurn(toAlice.encounter, toAlice.session, {
      secondaryEffectSchedule: toAlice.secondaryEffectSchedule,
      rollSecondaryWeaken: roller,
    } as never);

    expect(due.secondaryWeakenResistances).toHaveLength(1);
    expect(due.secondaryEffectSchedule.pending).toEqual([]);
    expect(roller).toHaveBeenCalledTimes(1);

    const replay = advanceEncounterTurn(due.encounter, due.session, {
      secondaryEffectSchedule: due.secondaryEffectSchedule,
      rollSecondaryWeaken: roller,
    } as never);

    expect(replay.secondaryWeakenResistances).toEqual([]);
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("dispatches each queued Secondary Effect kind at the due turn", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithParticipants();
    const schedules = [
      createSecondaryEffectSchedule(
        "damage",
        secondaryDamageResistanceRequest(),
      ),
      createSecondaryEffectSchedule("affliction", secondaryAfflictionRequest()),
    ];
    const roller = vi.fn(() => 20);

    const toBob = advanceEncounterTurn(encounter, session, {
      secondaryEffectSchedules: schedules,
      rollSecondaryDamageResistance: roller,
      rollSecondaryAffliction: roller,
    } as never);
    const toAlice = advanceEncounterTurn(toBob.encounter, toBob.session, {
      secondaryEffectSchedule: toBob.secondaryEffectSchedule,
      rollSecondaryDamageResistance: roller,
      rollSecondaryAffliction: roller,
    } as never);
    const due = advanceEncounterTurn(toAlice.encounter, toAlice.session, {
      secondaryEffectSchedule: toAlice.secondaryEffectSchedule,
      rollSecondaryDamageResistance: roller,
      rollSecondaryAffliction: roller,
    } as never);

    expect(due.secondaryDamageResistances).toHaveLength(1);
    expect(due.secondaryAfflictionResistances).toHaveLength(1);
    expect(due.secondaryEffectSchedule.pending).toEqual([]);
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it("keeps the Secondary Effect queue inside the encounter across turns", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithParticipants();
    const schedule = createSecondaryEffectSchedule(
      "weaken",
      secondaryWeakenRequest(),
    );
    const roller = vi.fn(() => 1);

    const toBob = advanceEncounterTurn(encounter, session, {
      secondaryEffectSchedules: [schedule],
      rollSecondaryWeaken: roller,
    } as never);
    expect(toBob.encounter.secondaryEffectSchedule?.pending).toEqual([
      schedule,
    ]);

    const toAlice = advanceEncounterTurn(toBob.encounter, toBob.session);
    expect(toAlice.encounter.secondaryEffectSchedule?.pending).toEqual([
      schedule,
    ]);

    const due = advanceEncounterTurn(toAlice.encounter, toAlice.session, {
      rollSecondaryWeaken: roller,
    });
    expect(due.secondaryWeakenResistances).toHaveLength(1);
    expect(due.encounter.secondaryEffectSchedule?.pending).toEqual([]);

    const replay = advanceEncounterTurn(due.encounter, due.session, {
      rollSecondaryWeaken: roller,
    });
    expect(replay.secondaryWeakenResistances).toEqual([]);
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("applies pending fatigue at the participant's next turn", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithExtraEffort();

    const toBob = advanceEncounterTurn(encounter, session);
    expect(toBob.activeParticipantId).toBe("bob");
    expect(toBob.fatigueApplied).toBe(0);
    expect(toBob.moribundFortitude).toEqual([]);
    expect(toBob.session.participants.alice.extraEffort.pendingFatigue).toBe(1);

    const toAlice = advanceEncounterTurn(toBob.encounter, toBob.session);
    expect(toAlice.activeParticipantId).toBe("alice");
    expect(toAlice.fatigueApplied).toBe(1);
    expect(toAlice.session.participants.alice.fatigue).toBe(1);
    expect(toAlice.session.participants.alice.extraEffort.pendingFatigue).toBe(
      0,
    );
    expect(toAlice.session.participants.alice.conditions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          conditionId: "fatigado",
          source: "extra-effort",
        }),
      ]),
    );
  });

  it("lets the active participant cancel pending extra effort fatigue with a hero point", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithExtraEffort();

    const toBob = advanceEncounterTurn(encounter, session);
    const toAlice = advanceEncounterTurn(toBob.encounter, toBob.session, {
      recoverPendingExtraEffortFatigue: true,
    });

    expect(toAlice.activeParticipantId).toBe("alice");
    expect(toAlice.extraEffortFatigueRecovered).toBe(1);
    expect(toAlice.fatigueApplied).toBe(0);
    expect(toAlice.session.participants.alice).toMatchObject({
      heroPoints: 0,
      fatigue: 0,
      extraEffort: { pendingFatigue: 0 },
      conditions: [expect.objectContaining({ conditionId: "healthy" })],
    });
  });

  it("cancels one pending unit and applies the rest", () => {
    const encounter = createStartedEncounter();
    let session = createSessionWithExtraEffort();
    session = applySessionEvent(session, {
      type: "use-extra-effort",
      participantId: "alice",
      turnKey: "round-2:alice",
      benefit: "save",
    }).state;

    const toBob = advanceEncounterTurn(encounter, session);
    const toAlice = advanceEncounterTurn(toBob.encounter, toBob.session, {
      recoverPendingExtraEffortFatigue: true,
    });

    expect(toAlice.extraEffortFatigueRecovered).toBe(1);
    expect(toAlice.fatigueApplied).toBe(1);
    expect(toAlice.session.participants.alice).toMatchObject({
      heroPoints: 0,
      fatigue: 1,
      extraEffort: { pendingFatigue: 0 },
      conditions: expect.arrayContaining([
        expect.objectContaining({
          conditionId: "fatigado",
          source: "extra-effort",
        }),
      ]),
    });
  });

  it("does not spend a hero point when the active participant has no pending fatigue", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithParticipants();

    const toBob = advanceEncounterTurn(encounter, session);
    const toAlice = advanceEncounterTurn(toBob.encounter, toBob.session, {
      recoverPendingExtraEffortFatigue: true,
    });

    expect(toAlice.extraEffortFatigueRecovered).toBe(0);
    expect(toAlice.fatigueApplied).toBe(0);
    expect(toAlice.session.participants.alice.heroPoints).toBe(1);
  });

  it("does not clear pending fatigue when the hero point balance is empty", () => {
    const encounter = createStartedEncounter();
    let session = createSessionWithExtraEffort();
    session = applySessionEvent(session, {
      type: "spend-hero-point",
      participantId: "alice",
      purpose: "recovery",
    }).state;

    const toBob = advanceEncounterTurn(encounter, session);

    expect(() =>
      advanceEncounterTurn(toBob.encounter, toBob.session, {
        recoverPendingExtraEffortFatigue: true,
      }),
    ).toThrow("hero points balance is empty");
    expect(toBob.session.participants.alice).toMatchObject({
      heroPoints: 0,
      extraEffort: { pendingFatigue: 1 },
    });
  });

  it("advances round durations only when the turn wraps the initiative order", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithExtraEffort();

    const toBob = advanceEncounterTurn(encounter, session);
    expect(toBob.roundAdvanced).toBe(false);
    expect(toBob.session.participants.alice.conditions[0].duration).toEqual({
      kind: "rounds",
      remaining: 2,
    });

    const toAlice = advanceEncounterTurn(toBob.encounter, toBob.session);
    expect(toAlice.roundAdvanced).toBe(true);
    expect(toAlice.encounter.round).toBe(2);
    expect(toAlice.session.participants.alice.conditions[0].duration).toEqual({
      kind: "rounds",
      remaining: 1,
    });

    const toBobAgain = advanceEncounterTurn(toAlice.encounter, toAlice.session);
    const toAliceAgain = advanceEncounterTurn(
      toBobAgain.encounter,
      toBobAgain.session,
    );
    expect(toAliceAgain.fatigueApplied).toBe(0);
    expect(toAliceAgain.session.participants.alice.conditions).toEqual([
      expect.objectContaining({
        conditionId: "fatigado",
        source: "extra-effort",
      }),
    ]);
  });

  it("allows an encounter to advance when the new participant has no session entry", () => {
    const encounter = createStartedEncounter();

    const result = advanceEncounterTurn(encounter, createSessionState());

    expect(result.activeParticipantId).toBe("bob");
    expect(result.fatigueApplied).toBe(0);
    expect(result.session).toEqual(createSessionState());
  });

  it("expires turn durations when the owning participant's turn ends", () => {
    const encounter = createStartedEncounter();
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "condition-bob",
        participantId: "bob",
        conditionId: "tonto",
        label: "Tonto",
        components: ["condition"],
        duration: { kind: "turns", remaining: 1 },
      },
    }).state;

    const toBob = advanceEncounterTurn(encounter, session);
    expect(toBob.session.participants.bob.conditions).toHaveLength(1);

    const toAlice = advanceEncounterTurn(toBob.encounter, toBob.session);
    expect(toAlice.session.participants.bob.conditions).toEqual([]);
  });

  it("does not mutate either aggregate", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithExtraEffort();
    const encounterBefore = structuredClone(encounter);
    const sessionBefore = structuredClone(session);

    advanceEncounterTurn(encounter, session);

    expect(encounter).toEqual(encounterBefore);
    expect(session).toEqual(sessionBefore);
  });

  it("runs explicitly scheduled Moribundo checks only when a round wraps", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithMoribundParticipants();
    const rolledParticipants: string[] = [];
    const rollMoribundFortitude = vi.fn((participantId: string) => {
      rolledParticipants.push(participantId);
      return participantId === "alice" ? 15 : 14;
    });
    const options = {
      moribundFortitude: {
        alice: [],
        bob: [],
      },
      rollMoribundFortitude,
    };

    const beforeWrap = advanceEncounterTurn(encounter, session, options);
    expect(beforeWrap.roundAdvanced).toBe(false);
    expect(beforeWrap.moribundFortitude).toEqual([]);
    expect(rollMoribundFortitude).not.toHaveBeenCalled();

    const atNextRound = advanceEncounterTurn(
      beforeWrap.encounter,
      beforeWrap.session,
      options,
    );

    expect(atNextRound.roundAdvanced).toBe(true);
    expect(rolledParticipants).toEqual(["alice", "bob"]);
    expect(atNextRound.moribundFortitude.map((check) => check.status)).toEqual([
      "continues",
      "continues",
    ]);
    expect(
      atNextRound.session.participants.bob.conditions[0].failureDegrees,
    ).toBe(1);
  });

  it("skips a scheduled Moribundo source that expired before the round check", () => {
    const first = advanceEncounterTurn(
      createStartedEncounter(),
      createSessionWithMoribundParticipants(),
    );
    const initial = first.session.participants.alice.conditions[0];
    const withoutInitial = applySessionEvent(first.session, {
      type: "remove-condition",
      conditionInstanceId: initial.id,
      participantId: "alice",
    }).state;
    const session = applySessionEvent(withoutInitial, {
      type: "apply-condition",
      condition: {
        ...initial,
        duration: { kind: "rounds", remaining: 1 },
      },
    }).state;
    const roll = vi.fn(() => 20);

    const result = advanceEncounterTurn(first.encounter, session, {
      moribundFortitude: { alice: [], bob: [] },
      rollMoribundFortitude: roll,
    });

    expect(result.roundAdvanced).toBe(true);
    expect(result.session.participants.alice.conditions).toHaveLength(0);
    expect(roll.mock.calls).toEqual([["bob"]]);
    expect(result.moribundFortitude[0].status).toBe("stabilized");
  });

  it("rejects a scheduled participant before advancing the encounter", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithMoribundParticipants();
    const before = structuredClone(encounter);
    const rollMoribundFortitude = vi.fn(() => 20);

    expect(() =>
      advanceEncounterTurn(encounter, session, {
        moribundFortitude: { ghost: [] },
        rollMoribundFortitude,
      }),
    ).toThrow("scheduled participant must exist in encounter");
    expect(encounter).toEqual(before);
    expect(rollMoribundFortitude).not.toHaveBeenCalled();
  });

  it("rejects an invalid Moribundo roller before advancing the encounter", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithMoribundParticipants();
    const before = structuredClone(encounter);

    expect(() =>
      advanceEncounterTurn(encounter, session, {
        moribundFortitude: { alice: [] },
        rollMoribundFortitude: "not-a-roller" as unknown as (
          participantId: string,
        ) => number,
      }),
    ).toThrow("moribund fortitude roller must be a function");
    expect(encounter).toEqual(before);
  });

  it("runs progressive maintenance only when the scheduled target starts its turn", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithProgressiveAffliction();
    const rollProgressiveAffliction = vi.fn(() => 15);
    const options = {
      progressiveAfflictionSaves: {
        alice: [progressiveAfflictionRequest()],
      },
      rollProgressiveAffliction,
    };

    const toBob = advanceEncounterTurn(encounter, session, options);
    expect(toBob.activeParticipantId).toBe("bob");
    expect(toBob.progressiveAfflictionSaves).toEqual([]);
    expect(rollProgressiveAffliction).not.toHaveBeenCalled();

    const toAlice = advanceEncounterTurn(
      toBob.encounter,
      toBob.session,
      options,
    );

    expect(toAlice.activeParticipantId).toBe("alice");
    expect(toAlice.progressiveAfflictionSaves).toHaveLength(1);
    expect(toAlice.progressiveAfflictionSaves[0].status).toBe("ended");
    expect(rollProgressiveAffliction).toHaveBeenCalledWith(
      progressiveAfflictionRequest(),
    );
    expect(toAlice.session.participants.alice.conditions).toEqual([]);
  });

  it("does not spend an encounter action for scheduled progressive maintenance", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithProgressiveAffliction();
    const actionBudgets = structuredClone(encounter.actionsByParticipant);

    const toBob = advanceEncounterTurn(encounter, session);
    const result = advanceEncounterTurn(toBob.encounter, toBob.session, {
      progressiveAfflictionSaves: {
        alice: [progressiveAfflictionRequest()],
      },
      rollProgressiveAffliction: () => 15,
    });

    expect(result.encounter.actionsByParticipant).toEqual(actionBudgets);
  });

  it("persists progressive maintenance and requeues it after a failed save", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithProgressiveAffliction();
    const schedule = createProgressiveAfflictionSchedule(
      progressiveAfflictionRequest(),
      "1:bob",
    );
    const roller = vi.fn(() => 1);

    const toBob = advanceEncounterTurn(encounter, session, {
      progressiveAfflictionSchedules: [schedule],
      rollProgressiveAffliction: roller,
    });

    expect(toBob.activeParticipantId).toBe("bob");
    expect(toBob.progressiveAfflictionSaves).toEqual([]);
    expect(toBob.progressiveAfflictionSchedule.pending).toEqual([schedule]);

    const toAlice = advanceEncounterTurn(toBob.encounter, toBob.session, {
      rollProgressiveAffliction: roller,
    });

    expect(toAlice.activeParticipantId).toBe("alice");
    expect(toAlice.progressiveAfflictionSaves).toHaveLength(1);
    expect(toAlice.progressiveAfflictionSaves[0].status).toBe("progressed");
    expect(toAlice.progressiveAfflictionSchedule.pending).toHaveLength(1);
    expect(toAlice.progressiveAfflictionSchedule.pending[0].dueTurnKey).toBe(
      "3:alice",
    );
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("rejects a scheduled progressive request whose target key does not match", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithProgressiveAffliction();
    const before = structuredClone(encounter);

    expect(() =>
      advanceEncounterTurn(encounter, session, {
        progressiveAfflictionSaves: {
          alice: [{ ...progressiveAfflictionRequest(), targetId: "bob" }],
        },
      }),
    ).toThrow("progressive schedule target must match participant key");
    expect(encounter).toEqual(before);
  });

  it("runs Progressive Weaken maintenance when the scheduled target ends its turn", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithProgressiveWeaken();
    const actionBudgets = structuredClone(encounter.actionsByParticipant);
    const roller = vi.fn(() => 20);
    const request = progressiveWeakenRequest();

    const result = advanceEncounterTurn(encounter, session, {
      progressiveWeakenSaves: { alice: [request] },
      rollProgressiveWeaken: roller,
    });

    expect(result.activeParticipantId).toBe("bob");
    expect(result.progressiveWeakenSaves).toHaveLength(1);
    expect(result.progressiveWeakenSaves[0].status).toBe("ended");
    expect(roller).toHaveBeenCalledWith(request);
    expect(result.encounter.actionsByParticipant).toEqual(actionBudgets);
    expect(result.session.participants.alice.weakenedTraits).toEqual([
      expect.objectContaining({ points: 3 }),
    ]);
    expect(
      result.session.participants.alice.weakenedTraits?.[0],
    ).not.toHaveProperty("progressive");
  });

  it("rejects a Progressive Weaken schedule whose target key does not match", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithProgressiveWeaken();
    const before = structuredClone(encounter);

    expect(() =>
      advanceEncounterTurn(encounter, session, {
        progressiveWeakenSaves: {
          alice: [{ ...progressiveWeakenRequest(), targetId: "bob" }],
        },
      }),
    ).toThrow("progressive weaken schedule target must match participant key");
    expect(encounter).toEqual(before);
  });

  it("persists Progressive Weaken and requeues after a failed end-of-turn save", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithProgressiveWeaken();
    const schedule = createProgressivePowerWeakenSchedule(
      progressiveWeakenRequest(),
      "1:bob",
      "1:alice",
    );
    const roller = vi.fn(() => 10);

    const result = advanceEncounterTurn(encounter, session, {
      progressiveWeakenSchedules: [schedule],
      rollProgressiveWeaken: roller,
    });

    expect(result.activeParticipantId).toBe("bob");
    expect(result.progressiveWeakenSaves).toHaveLength(1);
    expect(result.progressiveWeakenSaves[0].status).toBe("progressed");
    expect(result.progressiveWeakenSchedule.pending).toHaveLength(1);
    expect(result.progressiveWeakenSchedule.pending[0].dueTurnKey).toBe(
      "2:alice",
    );
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("removes a persisted Progressive Weaken schedule after a successful save", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithProgressiveWeaken();
    const schedule = createProgressivePowerWeakenSchedule(
      progressiveWeakenRequest(),
      "1:bob",
      "1:alice",
    );

    const result = advanceEncounterTurn(encounter, session, {
      progressiveWeakenSchedules: [schedule],
      rollProgressiveWeaken: () => 20,
    });

    expect(result.progressiveWeakenSaves).toHaveLength(1);
    expect(result.progressiveWeakenSaves[0].status).toBe("ended");
    expect(result.progressiveWeakenSchedule.pending).toEqual([]);
  });

  it("runs Progressive plus Simultaneous Weaken with one shared save", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithProgressiveSimultaneousWeaken();
    const roller = vi.fn(() => 20);
    const request = progressiveSimultaneousWeakenRequest();

    const result = advanceEncounterTurn(encounter, session, {
      progressiveSimultaneousWeakenSaves: { alice: [request] },
      rollProgressiveSimultaneousWeaken: roller,
    });

    expect(result.progressiveSimultaneousWeakenSaves).toHaveLength(1);
    expect(result.progressiveSimultaneousWeakenSaves[0].status).toBe("ended");
    expect(roller).toHaveBeenCalledTimes(1);
    expect(roller).toHaveBeenCalledWith(request);
    expect(result.progressiveWeakenSaves).toEqual([]);
    expect(
      result.session.participants.alice.weakenedTraits?.some(
        (trait) => trait.progressive,
      ),
    ).toBe(false);
  });

  it("persists and requeues Progressive plus Simultaneous Weaken after a failed save", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithProgressiveSimultaneousWeaken();
    const schedule = createProgressiveSimultaneousWeakenSchedule(
      progressiveSimultaneousWeakenRequest(),
      "1:bob",
      "1:alice",
    );
    const roller = vi.fn(() => 10);

    const result = advanceEncounterTurn(encounter, session, {
      progressiveSimultaneousWeakenSchedules: [schedule],
      rollProgressiveSimultaneousWeaken: roller,
    });

    expect(result.progressiveSimultaneousWeakenSaves).toHaveLength(1);
    expect(result.progressiveSimultaneousWeakenSaves[0].status).toBe(
      "progressed",
    );
    expect(result.progressiveSimultaneousWeakenSchedule.pending).toHaveLength(
      1,
    );
    expect(
      result.progressiveSimultaneousWeakenSchedule.pending[0].dueTurnKey,
    ).toBe("2:alice");
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("removes Progressive plus Simultaneous Weaken after a successful save", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithProgressiveSimultaneousWeaken();
    const schedule = createProgressiveSimultaneousWeakenSchedule(
      progressiveSimultaneousWeakenRequest(),
      "1:bob",
      "1:alice",
    );

    const result = advanceEncounterTurn(encounter, session, {
      progressiveSimultaneousWeakenSchedules: [schedule],
      rollProgressiveSimultaneousWeaken: () => 20,
    });

    expect(result.progressiveSimultaneousWeakenSaves[0].status).toBe("ended");
    expect(result.progressiveSimultaneousWeakenSchedule.pending).toEqual([]);
  });

  it("keeps a capped shared effect scheduled until the target resists", () => {
    let session = createSessionState();
    for (const traitId of ["forca", "agilidade"]) {
      session = applySessionEvent(session, {
        type: "apply-weakened-trait",
        weakenedTrait: {
          id: `power:${progressiveSimultaneousWeakenPower.id}:effect:enfraquecer:trait:${traitId}`,
          participantId: "alice",
          traitId,
          points: 5,
          maximum: 5,
          source: `power:${progressiveSimultaneousWeakenPower.id}:effect:enfraquecer`,
          progressive: true,
        },
      }).state;
    }
    const schedule = createProgressiveSimultaneousWeakenSchedule(
      progressiveSimultaneousWeakenRequest(),
      "1:bob",
      "1:alice",
    );

    const result = advanceEncounterTurn(createStartedEncounter(), session, {
      progressiveSimultaneousWeakenSchedules: [schedule],
      rollProgressiveSimultaneousWeaken: () => 10,
    });

    expect(result.progressiveSimultaneousWeakenSaves[0].status).toBe("capped");
    expect(
      result.progressiveSimultaneousWeakenSchedule.pending[0].dueTurnKey,
    ).toBe("2:alice");
  });

  it("runs persisted normal Affliction recovery at the end of the target turn and removes the schedule on success", () => {
    const schedule = createAfflictionRecoverySchedule(
      afflictionRecoveryRequest(),
    );
    const encounter = applyEncounterEvent(createStartedEncounter(), {
      type: "enqueue-affliction-recovery-schedules",
      schedules: [schedule],
    }).state;
    const session = createSessionWithRecoveryAffliction();
    const recoveryRoller = vi.fn(() => 15);

    const result = advanceEncounterTurn(encounter, session, {
      rollAfflictionRecovery: recoveryRoller,
    });

    expect(result.activeParticipantId).toBe("bob");
    expect(result.afflictionRecoverySaves).toHaveLength(1);
    expect(result.afflictionRecoverySaves[0].status).toBe("ended");
    expect(result.session.participants.alice.conditions).toEqual([]);
    expect(result.afflictionRecoverySchedule.pending).toEqual([]);
    expect(result.encounter.afflictionRecoverySchedule?.pending).toEqual([]);
    expect(recoveryRoller).toHaveBeenCalledWith(schedule.request);
  });

  it("keeps persisted normal Affliction recovery scheduled after a failed end-of-turn save", () => {
    const schedule = createAfflictionRecoverySchedule(
      afflictionRecoveryRequest(),
    );
    const encounter = applyEncounterEvent(createStartedEncounter(), {
      type: "enqueue-affliction-recovery-schedules",
      schedules: [schedule],
    }).state;
    const session = createSessionWithRecoveryAffliction();

    const result = advanceEncounterTurn(encounter, session, {
      rollAfflictionRecovery: () => 1,
    });

    expect(result.afflictionRecoverySaves).toHaveLength(1);
    expect(result.afflictionRecoverySaves[0].status).toBe("maintained");
    expect(result.session.participants.alice.conditions).toHaveLength(1);
    expect(result.afflictionRecoverySchedule.pending).toEqual([schedule]);
    expect(result.encounter.afflictionRecoverySchedule?.pending).toEqual([
      schedule,
    ]);
  });

  it("drops a stale persisted Affliction recovery without rolling when its condition is already gone", () => {
    const schedule = createAfflictionRecoverySchedule(
      afflictionRecoveryRequest(),
    );
    const encounter = applyEncounterEvent(createStartedEncounter(), {
      type: "enqueue-affliction-recovery-schedules",
      schedules: [schedule],
    }).state;
    const recoveryRoller = vi.fn(() => 15);

    const result = advanceEncounterTurn(encounter, createSessionState(), {
      rollAfflictionRecovery: recoveryRoller,
    });

    expect(result.afflictionRecoverySaves).toEqual([]);
    expect(result.afflictionRecoverySchedule.pending).toEqual([]);
    expect(recoveryRoller).not.toHaveBeenCalled();
  });

  it("runs normal Affliction recovery when the scheduled target ends its turn", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithRecoveryAffliction();
    const recoveryRoller = vi.fn(() => 15);
    const options = {
      afflictionRecoverySaves: {
        alice: [afflictionRecoveryRequest()],
      },
      rollAfflictionRecovery: recoveryRoller,
    };

    const result = advanceEncounterTurn(encounter, session, options);

    expect(result.activeParticipantId).toBe("bob");
    expect(result.afflictionRecoverySaves).toHaveLength(1);
    expect(result.afflictionRecoverySaves[0].status).toBe("ended");
    expect(recoveryRoller).toHaveBeenCalledWith(afflictionRecoveryRequest());
    expect(result.session.participants.alice.conditions).toEqual([]);
  });

  it("does not run recovery scheduled for the participant starting the turn", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithRecoveryAffliction("bob");
    const recoveryRoller = vi.fn(() => 15);

    const result = advanceEncounterTurn(encounter, session, {
      afflictionRecoverySaves: {
        bob: [{ ...afflictionRecoveryRequest(), targetId: "bob" }],
      },
      rollAfflictionRecovery: recoveryRoller,
    });

    expect(result.afflictionRecoverySaves).toEqual([]);
    expect(recoveryRoller).not.toHaveBeenCalled();
    expect(result.session.participants.bob.conditions).toHaveLength(1);
  });

  it("does not spend encounter actions for scheduled recovery", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithRecoveryAffliction();
    const actionBudgets = structuredClone(encounter.actionsByParticipant);

    const result = advanceEncounterTurn(encounter, session, {
      afflictionRecoverySaves: {
        alice: [afflictionRecoveryRequest()],
      },
      rollAfflictionRecovery: () => 15,
    });

    expect(result.encounter.actionsByParticipant).toEqual(actionBudgets);
  });

  it("rejects a recovery request whose target key does not match", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithRecoveryAffliction();
    const before = structuredClone(encounter);

    expect(() =>
      advanceEncounterTurn(encounter, session, {
        afflictionRecoverySaves: {
          alice: [{ ...afflictionRecoveryRequest(), targetId: "bob" }],
        },
      }),
    ).toThrow("affliction recovery schedule target must match participant key");
    expect(encounter).toEqual(before);
  });

  it("runs a scheduled Homing retry at the actor's next turn using only a free action", () => {
    const roller = vi.fn(() => 15);
    const result = advanceEncounterTurn(
      createStartedEncounter(),
      createSessionWithParticipants(),
      {
        homingPowerAttacks: { bob: [homingRequest()] },
        rollHomingPowerAttack: roller,
      },
    );

    expect(result.activeParticipantId).toBe("bob");
    expect(result.homingPowerAttacks).toHaveLength(1);
    expect(result.homingPowerAttacks[0].execution.action).toEqual({
      type: "spend-action",
      participantId: "bob",
      actionType: "free",
    });
    expect(roller).toHaveBeenCalledWith(homingRequest());
    expect(result.encounter.actionsByParticipant.bob).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
  });

  it("consumes persisted Homing retries and requeues a failed attempt", () => {
    const request = homingRetryRequestWithTwoAttempts();
    const schedule = createHomingAttackSchedule(
      request,
      "shared-homing-action",
      "shared-homing-action@1:bob",
    );
    const roller = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(20);

    const first = advanceEncounterTurn(
      createStartedEncounter(),
      createSessionWithParticipants(),
      {
        homingAttackSchedules: [schedule],
        rollHomingPowerAttack: roller,
      },
    );

    expect(first.homingPowerAttacks).toHaveLength(1);
    expect(first.homingPowerAttacks[0].execution.resolution.outcome).toBe(
      "miss",
    );
    expect(first.homingAttackSchedule.pending).toHaveLength(1);
    expect(first.homingAttackSchedule.pending[0].dueTurnKey).toBe("2:bob");
    expect(first.homingAttackSchedule.pending[0].occurrenceId).toBe(
      "shared-homing-action@1:bob",
    );

    const between = advanceEncounterTurn(first.encounter, first.session);
    expect(between.activeParticipantId).toBe("alice");
    expect(between.homingPowerAttacks).toEqual([]);
    expect(between.encounter.homingAttackSchedule?.pending).toHaveLength(1);

    const second = advanceEncounterTurn(between.encounter, between.session, {
      rollHomingPowerAttack: roller,
    });
    expect(second.activeParticipantId).toBe("bob");
    expect(second.homingPowerAttacks).toHaveLength(1);
    expect(second.homingPowerAttacks[0].execution.resolution.outcome).toBe(
      "hit",
    );
    expect(second.homingAttackSchedule.pending).toEqual([]);
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it("runs a scheduled Homing Damage retry and propagates its session consequences", () => {
    const roller = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9);
    const result = advanceEncounterTurn(
      createStartedEncounter(),
      createSessionWithParticipants(),
      {
        homingDamageResistances: { bob: [homingDamageRequest()] },
        rollHomingDamageResistance: roller,
      },
    );

    expect(result.activeParticipantId).toBe("bob");
    expect(result.homingDamageResistances).toHaveLength(1);
    expect(result.homingDamageResistances[0].attack.execution.action).toEqual({
      type: "spend-action",
      participantId: "bob",
      actionType: "free",
    });
    expect(result.homingDamageResistances[0].resistance?.outcome).toBe(
      "failed",
    );
    expect(result.session.participants.alice.conditions).toMatchObject([
      { conditionId: "abatido" },
    ]);
    expect(result.encounter.actionsByParticipant.bob).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
    expect(roller).toHaveBeenCalledWith(homingDamageRequest());
  });

  it("runs a scheduled Homing Weaken retry and propagates its trait ledger", () => {
    const roller = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(12);
    const result = advanceEncounterTurn(
      createStartedEncounter(),
      createSessionWithParticipants(),
      {
        homingWeakens: { bob: [homingWeakenRequest()] },
        rollHomingWeaken: roller,
      },
    );

    expect(result.activeParticipantId).toBe("bob");
    expect(result.homingWeakens).toHaveLength(1);
    expect(result.homingWeakens[0].attack.execution.action).toEqual({
      type: "spend-action",
      participantId: "bob",
      actionType: "free",
    });
    expect(result.homingWeakens[0].status).toBe("weakened");
    expect(result.session.participants.alice.weakenedTraits).toMatchObject([
      { participantId: "alice", traitId: "forca", points: 3 },
    ]);
    expect(roller).toHaveBeenCalledWith(homingWeakenRequest());
  });

  it("runs a scheduled multi-target Homing Damage retry for its selected target", () => {
    const request = homingMultiTargetDamageRequest();
    const roller = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9);

    const result = advanceEncounterTurn(
      createStartedEncounter(),
      createSessionWithParticipants(),
      {
        homingMultiTargetDamageResistances: {
          bob: [{ request, targetId: "alice" }],
        },
        rollHomingMultiTargetDamageResistance: (scheduledRequest, targetId) => {
          expect(scheduledRequest).toEqual(request);
          expect(targetId).toBe("alice");
          return roller();
        },
      },
    );

    expect(result.activeParticipantId).toBe("bob");
    expect(result.homingMultiTargetDamageResistances).toHaveLength(1);
    expect(
      result.homingMultiTargetDamageResistances[0].attack.attack.execution
        .action,
    ).toEqual({
      type: "spend-action",
      participantId: "bob",
      actionType: "free",
    });
    expect(
      result.homingMultiTargetDamageResistances[0].attack.resistance?.outcome,
    ).toBe("failed");
    expect(result.session.participants.alice.conditions).toMatchObject([
      { conditionId: "abatido" },
    ]);
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it("consumes persisted multi-target Homing Damage and requeues a missed target", () => {
    const request = homingMultiTargetDamageRequestWithTwoAttempts();
    const schedule = createHomingMultiTargetDamageSchedule(request, "alice");
    const roller = vi
      .fn()
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(20);

    const first = advanceEncounterTurn(
      createStartedEncounter(),
      createSessionWithParticipants(),
      {
        homingMultiTargetDamageSchedules: [schedule],
        rollHomingMultiTargetDamageResistance: (scheduledRequest, targetId) => {
          expect(targetId).toBe("alice");
          expect(scheduledRequest).toEqual(request);
          return roller();
        },
      },
    );

    expect(first.homingMultiTargetDamageResistances).toHaveLength(1);
    expect(
      first.homingMultiTargetDamageResistances[0].attack.attack.execution
        .resolution.outcome,
    ).toBe("miss");
    expect(first.homingMultiTargetDamageSchedule.pending).toHaveLength(1);
    expect(first.homingMultiTargetDamageSchedule.pending[0].targetId).toBe(
      "alice",
    );
    expect(first.homingMultiTargetDamageSchedule.pending[0].dueTurnKey).toBe(
      "2:bob",
    );

    const between = advanceEncounterTurn(first.encounter, first.session);
    expect(between.activeParticipantId).toBe("alice");
    expect(between.homingMultiTargetDamageResistances).toEqual([]);
    expect(
      between.encounter.homingMultiTargetDamageSchedule?.pending,
    ).toHaveLength(1);

    const second = advanceEncounterTurn(between.encounter, between.session, {
      rollHomingMultiTargetDamageResistance: (scheduledRequest, targetId) => {
        expect(targetId).toBe("alice");
        expect(scheduledRequest.attemptsRemaining).toBe(1);
        return roller();
      },
    });

    expect(second.activeParticipantId).toBe("bob");
    expect(second.homingMultiTargetDamageResistances).toHaveLength(1);
    expect(
      second.homingMultiTargetDamageResistances[0].attack.attack.execution
        .resolution.outcome,
    ).toBe("hit");
    expect(second.homingMultiTargetDamageSchedule.pending).toEqual([]);
  });

  it("runs a scheduled multi-target Homing Affliction retry for its selected target", () => {
    const request = homingMultiTargetAfflictionRequest();
    const roller = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9);

    const result = advanceEncounterTurn(
      createStartedEncounter(),
      createSessionWithParticipants(),
      {
        homingMultiTargetAfflictions: {
          bob: [{ request, targetId: "alice" }],
        },
        rollHomingMultiTargetAffliction: (scheduledRequest, targetId) => {
          expect(scheduledRequest).toEqual(request);
          expect(targetId).toBe("alice");
          return roller();
        },
      },
    );

    expect(result.activeParticipantId).toBe("bob");
    expect(result.homingMultiTargetAfflictions).toHaveLength(1);
    expect(
      result.homingMultiTargetAfflictions[0].attack.attack.execution.action,
    ).toEqual({
      type: "spend-action",
      participantId: "bob",
      actionType: "free",
    });
    expect(
      result.homingMultiTargetAfflictions[0].attack.resistance?.outcome,
    ).toBe("failed");
    expect(result.session.participants.alice.conditions).toMatchObject([
      { conditionId: "atordoado" },
    ]);
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it("publishes scheduled automatic failure without requeueing the consumed target", () => {
    const baseRequest = homingMultiTargetAfflictionRequest();
    const request = {
      ...baseRequest,
      uses: [
        {
          use: {
            ...baseRequest.uses[0].use,
            targetCharacter: homingAfflictionTargetCharacter,
          },
        },
      ],
    };
    const schedule = createHomingMultiTargetAfflictionSchedule(
      request,
      "alice",
    );
    const roller = vi.fn(() => 20);

    const result = advanceEncounterTurn(
      createStartedEncounter(),
      createSessionWithAbsentWillTarget(),
      {
        homingMultiTargetAfflictionSchedules: [schedule],
        rollHomingMultiTargetAffliction: (scheduledRequest, targetId) => {
          expect(scheduledRequest).toEqual(request);
          expect(targetId).toBe("alice");
          return roller();
        },
      },
    );

    expect(result.homingMultiTargetAfflictionOutcomes).toHaveLength(1);
    const outcome = result.homingMultiTargetAfflictionOutcomes[0];
    expect(outcome.kind).toBe("automatic-failure");
    if (outcome.kind === "automatic-failure") {
      expect(outcome.attack.execution.resolution.outcome).toBe("hit");
      expect(outcome.resistance).toBeNull();
      expect(outcome.application).toBeNull();
      expect(outcome.absentAbilities).toEqual(["PRE"]);
      expect(outcome.homing).toBeUndefined();
    }
    expect(result.homingMultiTargetAfflictions).toEqual([]);
    expect(result.homingMultiTargetAfflictionSchedule.pending).toEqual([]);
    expect(result.session.participants.alice.conditions).toEqual([]);
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("consumes persisted multi-target Homing Affliction and requeues a missed target", () => {
    const request = homingMultiTargetAfflictionRequestWithTwoAttempts();
    const schedule = createHomingMultiTargetAfflictionSchedule(
      request,
      "alice",
      "shared-affliction-action",
      "shared-affliction-action@1:alice",
    );
    const roller = vi
      .fn()
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(9);

    const first = advanceEncounterTurn(
      createStartedEncounter(),
      createSessionWithParticipants(),
      {
        homingMultiTargetAfflictionSchedules: [schedule],
        rollHomingMultiTargetAffliction: (scheduledRequest, targetId) => {
          expect(targetId).toBe("alice");
          expect(scheduledRequest.uses[0].use.conditionInstanceIdPrefix).toBe(
            "homing-affliction-alice",
          );
          expect(scheduledRequest.attemptsRemaining).toBe(2);
          return roller();
        },
      },
    );

    expect(first.homingMultiTargetAfflictions).toHaveLength(1);
    expect(
      first.homingMultiTargetAfflictions[0].attack.attack.execution.resolution
        .outcome,
    ).toBe("miss");
    expect(first.homingMultiTargetAfflictionSchedule.pending).toHaveLength(1);
    expect(first.homingMultiTargetAfflictionSchedule.pending[0].targetId).toBe(
      "alice",
    );
    expect(
      first.homingMultiTargetAfflictionSchedule.pending[0].occurrenceId,
    ).toBe("shared-affliction-action@1:alice");
    expect(
      first.homingMultiTargetAfflictionSchedule.pending[0].dueTurnKey,
    ).toBe("2:bob");

    const between = advanceEncounterTurn(first.encounter, first.session);
    expect(between.activeParticipantId).toBe("alice");
    expect(between.homingMultiTargetAfflictions).toEqual([]);
    expect(
      between.encounter.homingMultiTargetAfflictionSchedule?.pending,
    ).toHaveLength(1);

    const second = advanceEncounterTurn(between.encounter, between.session, {
      rollHomingMultiTargetAffliction: (scheduledRequest, targetId) => {
        expect(targetId).toBe("alice");
        expect(scheduledRequest.attemptsRemaining).toBe(1);
        return roller();
      },
    });

    expect(second.activeParticipantId).toBe("bob");
    expect(second.homingMultiTargetAfflictions).toHaveLength(1);
    expect(
      second.homingMultiTargetAfflictions[0].attack.attack.execution.resolution
        .outcome,
    ).toBe("hit");
    expect(
      second.homingMultiTargetAfflictions[0].attack.application?.stage,
    ).toMatchObject({
      condition: { conditionId: "atordoado" },
    });
    expect(second.homingMultiTargetAfflictionSchedule.pending).toEqual([]);
  });

  it("consumes persisted multi-target Homing Weaken and requeues a missed target with its rank", () => {
    const request = homingMultiTargetWeakenRequestWithTwoAttempts();
    const schedule = createHomingMultiTargetWeakenSchedule(request, "alice");
    const roller = vi
      .fn()
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(12);

    const first = advanceEncounterTurn(
      createStartedEncounter(),
      createSessionWithParticipants(),
      {
        homingMultiTargetWeakenSchedules: [schedule],
        rollHomingMultiTargetWeaken: (scheduledRequest, targetId) => {
          expect(targetId).toBe("alice");
          expect(scheduledRequest.uses[0].effectRank).toBe(3);
          expect(scheduledRequest.uses[0].use.traitId).toBe("forca");
          expect(scheduledRequest.attemptsRemaining).toBe(2);
          return roller();
        },
      },
    );

    expect(first.homingMultiTargetWeakens).toHaveLength(1);
    expect(first.homingMultiTargetWeakens[0].attack.status).toBe("miss");
    expect(first.homingMultiTargetWeakenSchedule.pending).toHaveLength(1);
    expect(first.homingMultiTargetWeakenSchedule.pending[0].dueTurnKey).toBe(
      "2:bob",
    );

    const between = advanceEncounterTurn(first.encounter, first.session);
    expect(between.activeParticipantId).toBe("alice");
    expect(between.homingMultiTargetWeakens).toEqual([]);
    expect(
      between.encounter.homingMultiTargetWeakenSchedule?.pending,
    ).toHaveLength(1);

    const second = advanceEncounterTurn(between.encounter, between.session, {
      rollHomingMultiTargetWeaken: (scheduledRequest, targetId) => {
        expect(targetId).toBe("alice");
        expect(scheduledRequest.attemptsRemaining).toBe(1);
        expect(scheduledRequest.uses[0].effectRank).toBe(3);
        return roller();
      },
    });

    expect(second.activeParticipantId).toBe("bob");
    expect(second.homingMultiTargetWeakens).toHaveLength(1);
    expect(second.homingMultiTargetWeakens[0].attack.status).toBe("weakened");
    expect(
      second.homingMultiTargetWeakens[0].attack.weakenedTrait,
    ).toMatchObject({
      participantId: "alice",
      traitId: "forca",
      points: 1,
    });
    expect(second.homingMultiTargetWeakenSchedule.pending).toEqual([]);
  });

  it("advances a versioned multi-target Homing union and returns its remaining entries", () => {
    const damageRequest = homingMultiTargetDamageRequestWithTwoAttempts();
    const weakenRequest = homingMultiTargetWeakenRequestWithTwoAttempts();
    const schedule = createHomingMultiTargetScheduleState({
      damage: {
        pending: [
          createHomingMultiTargetDamageSchedule(damageRequest, "alice"),
        ],
      },
      weaken: {
        pending: [
          createHomingMultiTargetWeakenSchedule(weakenRequest, "alice"),
        ],
      },
    });

    const first = advanceEncounterTurn(
      createStartedEncounter(),
      createSessionWithParticipants(),
      {
        homingMultiTargetSchedule: schedule,
        rollHomingMultiTargetDamageResistance: () => 1,
        rollHomingMultiTargetWeaken: () => 1,
      },
    );

    expect(first.homingMultiTargetDamageResistances).toHaveLength(1);
    expect(first.homingMultiTargetWeakens).toHaveLength(1);
    expect(first.homingMultiTargetSchedule.pending).toHaveLength(2);
    expect(first.homingMultiTargetSchedule.pending).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "damage",
          schedule: expect.objectContaining({ targetId: "alice" }),
        }),
        expect.objectContaining({
          kind: "weaken",
          schedule: expect.objectContaining({ targetId: "alice" }),
        }),
      ]),
    );

    const between = advanceEncounterTurn(first.encounter, first.session);
    expect(between.homingMultiTargetSchedule.pending).toHaveLength(2);

    const second = advanceEncounterTurn(between.encounter, between.session, {
      rollHomingMultiTargetDamageResistance: () => 20,
      rollHomingMultiTargetWeaken: () => 20,
    });

    expect(second.homingMultiTargetSchedule.pending).toEqual([]);
  });

  it("does not roll a Homing retry after an explicit lock break", () => {
    const schedule = createHomingMultiTargetDamageSchedule(
      homingMultiTargetDamageRequest(),
      "alice",
    );
    let encounter = createStartedEncounter();
    encounter = applyEncounterEvent(encounter, {
      type: "enqueue-homing-multi-target-damage-schedules",
      schedules: [schedule],
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "break-homing-locks",
      observation: {
        reason: "different-target",
        occurrences: [
          {
            kind: "damage",
            scheduleId: schedule.id,
            occurrenceId: schedule.occurrenceId,
          },
        ],
      },
    }).state;
    const roller = vi.fn(() => 20);

    const result = advanceEncounterTurn(
      encounter,
      createSessionWithParticipants(),
      { rollHomingMultiTargetDamageResistance: roller },
    );

    expect(result.activeParticipantId).toBe("bob");
    expect(result.homingMultiTargetDamageResistances).toEqual([]);
    expect(roller).not.toHaveBeenCalled();
    expect(result.encounter.homingMultiTargetDamageSchedule?.pending).toEqual(
      [],
    );
  });

  it("consumes only one retry for two targets sharing a Homing budget", () => {
    const baseRequest = homingMultiTargetDamageRequestWithTwoAttempts();
    const request = {
      ...baseRequest,
      uses: [
        ...baseRequest.uses,
        {
          use: {
            ...baseRequest.uses[0].use,
            use: {
              ...baseRequest.uses[0].use.use,
              targetId: "cara",
            },
          },
        },
      ],
    };
    const roller = vi.fn().mockReturnValue(1);

    const result = advanceEncounterTurn(
      createStartedEncounterWithSecondTarget(),
      createSessionWithSecondTarget(),
      {
        homingMultiTargetDamageSchedules: [
          createHomingMultiTargetDamageSchedule(request, "alice"),
          createHomingMultiTargetDamageSchedule(request, "cara"),
        ],
        rollHomingMultiTargetDamageResistance: roller,
      },
    );

    expect(result.homingMultiTargetDamageResistances).toHaveLength(1);
    expect(
      result.homingMultiTargetDamageResistances[0].target.use.use.targetId,
    ).toBe("alice");
    expect(roller).toHaveBeenCalledTimes(1);
    expect(result.homingMultiTargetDamageSchedule.pending).toHaveLength(2);
    expect(
      result.homingMultiTargetDamageSchedule.pending.map(
        ({ request: scheduledRequest, targetId, dueTurnKey }) => ({
          attemptsRemaining: scheduledRequest.attemptsRemaining,
          targetId,
          dueTurnKey,
        }),
      ),
    ).toEqual([
      { attemptsRemaining: 1, targetId: "alice", dueTurnKey: "2:bob" },
      { attemptsRemaining: 1, targetId: "cara", dueTurnKey: "2:bob" },
    ]);

    const afterCara = advanceEncounterTurn(result.encounter, result.session);
    const afterAlice = advanceEncounterTurn(
      afterCara.encounter,
      afterCara.session,
    );
    const second = advanceEncounterTurn(
      afterAlice.encounter,
      afterAlice.session,
      {
        rollHomingMultiTargetDamageResistance: () => 20,
      },
    );

    expect(second.homingMultiTargetDamageResistances).toHaveLength(1);
    expect(second.homingMultiTargetDamageSchedule.pending).toEqual([]);
  });

  it("shares the Homing budget for two legacy option targets", () => {
    const baseRequest = homingMultiTargetDamageRequestWithTwoAttempts();
    const request = {
      ...baseRequest,
      uses: [
        ...baseRequest.uses,
        {
          use: {
            ...baseRequest.uses[0].use,
            use: {
              ...baseRequest.uses[0].use.use,
              targetId: "cara",
            },
          },
        },
      ],
    };
    const roller = vi.fn().mockReturnValue(1);

    const result = advanceEncounterTurn(
      createStartedEncounterWithSecondTarget(),
      createSessionWithSecondTarget(),
      {
        homingMultiTargetDamageResistances: {
          bob: [
            { request, targetId: "alice" },
            { request, targetId: "cara" },
          ],
        },
        rollHomingMultiTargetDamageResistance: roller,
      },
    );

    expect(result.homingMultiTargetDamageResistances).toHaveLength(1);
    expect(roller).toHaveBeenCalledTimes(1);
    expect(result.homingMultiTargetDamageSchedule.pending).toHaveLength(2);
    expect(
      result.homingMultiTargetDamageSchedule.pending.map(
        ({ request: scheduledRequest, targetId, dueTurnKey }) => ({
          attemptsRemaining: scheduledRequest.attemptsRemaining,
          targetId,
          dueTurnKey,
        }),
      ),
    ).toEqual([
      { attemptsRemaining: 1, targetId: "alice", dueTurnKey: "2:bob" },
      { attemptsRemaining: 1, targetId: "cara", dueTurnKey: "2:bob" },
    ]);
  });

  it("shares the Homing budget for two persisted Affliction targets", () => {
    const baseRequest = homingMultiTargetAfflictionRequestWithTwoAttempts();
    const request = {
      ...baseRequest,
      uses: [
        ...baseRequest.uses,
        {
          use: {
            ...baseRequest.uses[0].use,
            use: {
              ...baseRequest.uses[0].use.use,
              targetId: "cara",
            },
            conditionInstanceIdPrefix: "homing-affliction-cara",
          },
        },
      ],
    };

    const result = advanceEncounterTurn(
      createStartedEncounterWithSecondTarget(),
      createSessionWithSecondTarget(),
      {
        homingMultiTargetAfflictionSchedules: [
          createHomingMultiTargetAfflictionSchedule(request, "alice"),
          createHomingMultiTargetAfflictionSchedule(request, "cara"),
        ],
        rollHomingMultiTargetAffliction: () => 1,
      },
    );

    expect(result.homingMultiTargetAfflictions).toHaveLength(1);
    expect(result.homingMultiTargetAfflictionSchedule.pending).toHaveLength(2);
    expect(
      result.homingMultiTargetAfflictionSchedule.pending.every(
        ({ request: scheduledRequest, dueTurnKey }) =>
          scheduledRequest.attemptsRemaining === 1 && dueTurnKey === "2:bob",
      ),
    ).toBe(true);
  });

  it("applies the shared budget to versioned union entries", () => {
    const baseRequest = homingMultiTargetDamageRequestWithTwoAttempts();
    const request = {
      ...baseRequest,
      uses: [
        ...baseRequest.uses,
        {
          use: {
            ...baseRequest.uses[0].use,
            use: {
              ...baseRequest.uses[0].use.use,
              targetId: "cara",
            },
          },
        },
      ],
    };
    const schedule = createHomingMultiTargetScheduleState({
      damage: {
        pending: [
          createHomingMultiTargetDamageSchedule(request, "alice"),
          createHomingMultiTargetDamageSchedule(request, "cara"),
        ],
      },
    });

    const result = advanceEncounterTurn(
      createStartedEncounterWithSecondTarget(),
      createSessionWithSecondTarget(),
      {
        homingMultiTargetSchedule: schedule,
        rollHomingMultiTargetDamageResistance: () => 1,
      },
    );

    expect(result.homingMultiTargetDamageResistances).toHaveLength(1);
    expect(result.homingMultiTargetSchedule.pending).toHaveLength(2);
  });

  it("keeps budgets independent for distinct Homing target groups", () => {
    const aliceRequest = homingMultiTargetDamageRequestWithTwoAttempts();
    const caraRequest = {
      ...aliceRequest,
      uses: [
        {
          use: {
            ...aliceRequest.uses[0].use,
            use: {
              ...aliceRequest.uses[0].use.use,
              targetId: "cara",
            },
          },
        },
      ],
    };

    const result = advanceEncounterTurn(
      createStartedEncounterWithSecondTarget(),
      createSessionWithSecondTarget(),
      {
        homingMultiTargetDamageSchedules: [
          createHomingMultiTargetDamageSchedule(aliceRequest, "alice"),
          createHomingMultiTargetDamageSchedule(caraRequest, "cara"),
        ],
        rollHomingMultiTargetDamageResistance: () => 1,
      },
    );

    expect(result.homingMultiTargetDamageResistances).toHaveLength(2);
    expect(result.homingMultiTargetDamageSchedule.pending).toHaveLength(2);
  });

  it("keeps budgets independent for explicit Homing action groups", () => {
    const baseRequest = homingMultiTargetDamageRequestWithTwoAttempts();
    const request = {
      ...baseRequest,
      uses: [
        ...baseRequest.uses,
        {
          use: {
            ...baseRequest.uses[0].use,
            use: {
              ...baseRequest.uses[0].use.use,
              targetId: "cara",
            },
          },
        },
      ],
    };

    const result = advanceEncounterTurn(
      createStartedEncounterWithSecondTarget(),
      createSessionWithSecondTarget(),
      {
        homingMultiTargetDamageSchedules: [
          createHomingMultiTargetDamageSchedule(
            request,
            "alice",
            "action-a-alice",
            "occurrence-a-alice",
            "group-a",
          ),
          createHomingMultiTargetDamageSchedule(
            request,
            "cara",
            "action-a-cara",
            "occurrence-a-cara",
            "group-a",
          ),
          createHomingMultiTargetDamageSchedule(
            request,
            "alice",
            "action-b-alice",
            "occurrence-b-alice",
            "group-b",
          ),
          createHomingMultiTargetDamageSchedule(
            request,
            "cara",
            "action-b-cara",
            "occurrence-b-cara",
            "group-b",
          ),
        ],
        rollHomingMultiTargetDamageResistance: () => 1,
      },
    );

    expect(result.homingMultiTargetDamageResistances).toHaveLength(2);
    expect(
      result.homingMultiTargetDamageSchedule.pending.map(
        ({ targetId, groupId }) => ({ targetId, groupId }),
      ),
    ).toEqual([
      { targetId: "alice", groupId: "group-a" },
      { targetId: "cara", groupId: "group-a" },
      { targetId: "alice", groupId: "group-b" },
      { targetId: "cara", groupId: "group-b" },
    ]);
  });

  it("shares the Homing budget for two persisted Weaken targets", () => {
    const baseRequest = homingMultiTargetWeakenRequestWithTwoAttempts();
    const request = {
      ...baseRequest,
      uses: [
        ...baseRequest.uses,
        {
          ...baseRequest.uses[0],
          use: {
            ...baseRequest.uses[0].use,
            use: {
              ...baseRequest.uses[0].use.use,
              targetId: "cara",
            },
          },
        },
      ],
    };

    const result = advanceEncounterTurn(
      createStartedEncounterWithSecondTarget(),
      createSessionWithSecondTarget(),
      {
        homingMultiTargetWeakenSchedules: [
          createHomingMultiTargetWeakenSchedule(request, "alice"),
          createHomingMultiTargetWeakenSchedule(request, "cara"),
        ],
        rollHomingMultiTargetWeaken: () => 1,
      },
    );

    expect(result.homingMultiTargetWeakens).toHaveLength(1);
    expect(result.homingMultiTargetWeakenSchedule.pending).toHaveLength(2);
    expect(
      result.homingMultiTargetWeakenSchedule.pending.every(
        ({ request: scheduledRequest, dueTurnKey }) =>
          scheduledRequest.attemptsRemaining === 1 && dueTurnKey === "2:bob",
      ),
    ).toBe(true);
  });

  it("runs a scheduled multi-target Homing Weaken retry with its target rank", () => {
    const request = homingMultiTargetWeakenRequest();
    const roller = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(12);

    const result = advanceEncounterTurn(
      createStartedEncounter(),
      createSessionWithParticipants(),
      {
        homingMultiTargetWeakens: {
          bob: [{ request, targetId: "alice" }],
        },
        rollHomingMultiTargetWeaken: (scheduledRequest, targetId) => {
          expect(scheduledRequest).toEqual(request);
          expect(targetId).toBe("alice");
          return roller();
        },
      },
    );

    expect(result.activeParticipantId).toBe("bob");
    expect(result.homingMultiTargetWeakens).toHaveLength(1);
    expect(
      result.homingMultiTargetWeakens[0].attack.attack.execution.action,
    ).toEqual({
      type: "spend-action",
      participantId: "bob",
      actionType: "free",
    });
    expect(result.homingMultiTargetWeakens[0].attack.status).toBe("weakened");
    expect(result.session.participants.alice.weakenedTraits).toMatchObject([
      { participantId: "alice", traitId: "forca", points: 1 },
    ]);
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it("publishes scheduled Weaken automatic failure without requeueing the hit target", () => {
    const baseRequest = homingMultiTargetWeakenRequest();
    const request = {
      ...baseRequest,
      uses: [
        {
          ...baseRequest.uses[0],
          use: {
            ...baseRequest.uses[0].use,
            targetCharacter: homingWeakenTargetCharacter,
          },
        },
      ],
    };
    const schedule = createHomingMultiTargetWeakenSchedule(request, "alice");
    const roller = vi.fn(() => 20);

    const result = advanceEncounterTurn(
      createStartedEncounter(),
      createSessionWithAbsentFortitudeTarget(),
      {
        homingMultiTargetWeakenSchedules: [schedule],
        rollHomingMultiTargetWeaken: (scheduledRequest, targetId) => {
          expect(scheduledRequest).toEqual(request);
          expect(targetId).toBe("alice");
          return roller();
        },
      },
    );

    expect(result.homingMultiTargetWeakenOutcomes).toHaveLength(1);
    const outcome = result.homingMultiTargetWeakenOutcomes[0];
    expect(outcome.kind).toBe("automatic-failure");
    if (outcome.kind === "automatic-failure") {
      expect(outcome.attack.execution.resolution.outcome).toBe("hit");
      expect(outcome.absentAbilities).toEqual(["VIG"]);
      expect(outcome.resistance).toBeNull();
      expect(outcome.lostPoints).toBe(0);
      expect(outcome.homing).toBeUndefined();
    }
    expect(result.homingMultiTargetWeakens).toEqual([]);
    expect(result.homingMultiTargetWeakenSchedule.pending).toEqual([]);
    expect(result.session.participants.alice.weakenedTraits).toBeUndefined();
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("preserves the Weaken outcome when the retry comes from the versioned union", () => {
    const baseRequest = homingMultiTargetWeakenRequest();
    const request = {
      ...baseRequest,
      uses: [
        {
          ...baseRequest.uses[0],
          use: {
            ...baseRequest.uses[0].use,
            targetCharacter: homingWeakenTargetCharacter,
          },
        },
      ],
    };
    const schedule = createHomingMultiTargetWeakenSchedule(request, "alice");
    const result = advanceEncounterTurn(
      createStartedEncounter(),
      createSessionWithAbsentFortitudeTarget(),
      {
        homingMultiTargetSchedule: createHomingMultiTargetScheduleState({
          weaken: { pending: [schedule] },
        }),
        rollHomingMultiTargetWeaken: () => 20,
      },
    );

    expect(result.homingMultiTargetWeakenOutcomes).toHaveLength(1);
    expect(result.homingMultiTargetWeakenOutcomes[0].kind).toBe(
      "automatic-failure",
    );
    expect(result.homingMultiTargetWeakens).toEqual([]);
    expect(result.homingMultiTargetSchedule.pending).toEqual([]);
  });

  it("re-evaluates a Cloud target on its next turn without spending an action", () => {
    const initialEncounter = createStartedCloudEncounter();
    const initialSession = createSessionWithParticipants();
    const schedule = createCloudSchedule(initialEncounter, initialSession);
    let encounter = applyEncounterEvent(initialEncounter, {
      type: "enqueue-cloud-area-schedules",
      schedules: [schedule],
    }).state;
    let session = initialSession;
    const roller = vi.fn(() => 1);

    let result = advanceEncounterTurn(encounter, session, {
      rollCloudArea: roller,
    });
    encounter = result.encounter;
    session = result.session;
    result = advanceEncounterTurn(encounter, session, {
      rollCloudArea: roller,
    });
    encounter = result.encounter;
    session = result.session;
    result = advanceEncounterTurn(encounter, session, {
      rollCloudArea: roller,
    });

    expect(result.activeParticipantId).toBe("bob");
    expect(result.cloudAreaSchedule.pending).toEqual([]);
    expect(result.cloudAreaResolutions).toHaveLength(1);
    expect(result.cloudAreaResolutions[0]).toMatchObject({
      status: "resolved",
      scheduleId: schedule.id,
      targetId: "bob",
      turnKey: "2:bob",
      selected: true,
    });
    expect(result.encounter.cloudAreaResolutions).toHaveLength(1);
    expect(result.encounter.actionsByParticipant.bob?.standard).toBe(1);
    expect(roller).toHaveBeenCalledTimes(2);

    const afterConsumption = advanceEncounterTurn(
      result.encounter,
      result.session,
      { rollCloudArea: roller },
    );
    expect(afterConsumption.cloudAreaResolutions).toEqual([]);
    expect(afterConsumption.encounter.cloudAreaResolutions).toHaveLength(1);
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it("uses the current target position and records an in-area miss without rerolling", () => {
    const initialEncounter = createStartedCloudEncounter();
    const initialSession = createSessionWithParticipants();
    const schedule = createCloudSchedule(initialEncounter, initialSession);
    let encounter = applyEncounterEvent(initialEncounter, {
      type: "enqueue-cloud-area-schedules",
      schedules: [schedule],
    }).state;
    let session = initialSession;
    const roller = vi.fn(() => 1);

    let result = advanceEncounterTurn(encounter, session);
    encounter = applyEncounterEvent(result.encounter, {
      type: "set-position",
      participantId: "bob",
      position: { x: 100, y: 0 },
    }).state;
    session = result.session;
    result = advanceEncounterTurn(encounter, session);
    result = advanceEncounterTurn(result.encounter, result.session, {
      rollCloudArea: roller,
    });

    expect(result.cloudAreaResolutions).toHaveLength(1);
    expect(result.cloudAreaResolutions[0]).toMatchObject({
      status: "resolved",
      selected: false,
      outcome: "not-selected",
      targetId: "bob",
    });
    expect(roller).not.toHaveBeenCalled();
  });

  it("expires a Cloud entry when its target is removed before the due round", () => {
    const initialEncounter = createStartedCloudEncounter();
    const initialSession = createSessionWithParticipants();
    const schedule = createCloudSchedule(initialEncounter, initialSession);
    let encounter = applyEncounterEvent(initialEncounter, {
      type: "enqueue-cloud-area-schedules",
      schedules: [schedule],
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "set-position",
      participantId: "bob",
      position: { x: 15, y: 0 },
    }).state;
    const sessionWithoutBob = {
      participants: {
        alice: initialSession.participants.alice!,
      },
    };

    let result = advanceEncounterTurn(encounter, sessionWithoutBob);
    result = advanceEncounterTurn(result.encounter, result.session);

    expect(result.cloudAreaSchedule.pending).toEqual([]);
    expect(result.cloudAreaResolutions).toMatchObject([
      {
        status: "expired",
        targetId: "bob",
        selected: false,
        outcome: "not-selected",
      },
    ]);
  });

  it("ticks Regeneration only when the initiative order wraps", () => {
    const encounter = createStartedEncounter();
    let session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "alice",
      kind: "character",
      regeneration: {
        powerId: "power-regeneration",
        effectId: "regeneracao",
        rank: 10,
      },
    }).state;
    session = applySessionEvent(session, {
      type: "apply-temporary-modifier",
      modifier: {
        id: "damage-penalty-1",
        participantId: "alice",
        label: "Dano: penalidade de Resistência",
        value: -1,
        appliesTo: ["salvamento"],
        source: "damage-resistance",
      },
    }).state;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "damage-incapacitado",
        participantId: "alice",
        conditionId: "incapacitado",
        label: "Incapacitado",
        components: ["condition"],
        source: "damage-resistance",
      },
    }).state;

    const beforeWrap = advanceEncounterTurn(encounter, session);
    expect(beforeWrap.roundAdvanced).toBe(false);
    expect(beforeWrap.regeneration).toEqual([]);
    expect(beforeWrap.session.participants.alice.regeneration).toMatchObject({
      penaltyProgress: 0,
      conditionProgress: 0,
    });

    const firstTick = advanceEncounterTurn(
      beforeWrap.encounter,
      beforeWrap.session,
    );
    expect(firstTick.roundAdvanced).toBe(true);
    expect(firstTick.regeneration).toMatchObject([
      {
        participantId: "alice",
        removedPenaltyIds: ["damage-penalty-1"],
        removedConditionIds: [],
      },
    ]);

    const nextTurn = advanceEncounterTurn(
      firstTick.encounter,
      firstTick.session,
    );
    const secondTick = advanceEncounterTurn(
      nextTurn.encounter,
      nextTurn.session,
    );
    expect(secondTick.regeneration).toMatchObject([
      {
        participantId: "alice",
        removedPenaltyIds: [],
        removedConditionIds: ["damage-incapacitado"],
      },
    ]);
  });

  it("preserves an approved heroic feat and its debit through Regeneration at round wrap", () => {
    const encounter = createStartedEncounter();
    expect(encounter.activeParticipantId).toBe("alice");
    let session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "alice",
      kind: "character",
      regeneration: {
        powerId: "power-regeneration",
        effectId: "regeneracao",
        rank: 10,
      },
    }).state;
    for (const id of ["damage-penalty-1", "damage-penalty-2"]) {
      session = applySessionEvent(session, {
        type: "apply-temporary-modifier",
        modifier: {
          id,
          participantId: "alice",
          label: "Damage penalty",
          value: -1,
          appliesTo: ["salvamento"],
          source: "damage-resistance",
        },
      }).state;
    }
    const request = {
      id: "feat-request",
      participantId: "alice",
      requestedBy: "alice",
      requestedAt: "2026-11-26T00:00:00Z",
      turnKey: `${encounter.round}:alice`,
      use: "heroic-feat",
      description: "Use Improved Aim.",
      advantageId: "mira_aprimorada",
    } as const;
    const approval = {
      id: request.id,
      actor: "gm",
      now: "2026-11-26T00:01:00Z",
      approved: true,
      outcome: "Improved Aim granted.",
      confirmed: true,
      turnKey: request.turnKey,
      ownTurnActive: true,
      ownedAdvantageIds: [],
    };
    const roll = vi.fn(() => 10);
    const approved = decideHeroPointUse(
      requestHeroPointUse(session, request),
      approval,
      roll,
    );

    const endCurrentTurn = advanceEncounterTurn(encounter, approved);
    const roundWrap = advanceEncounterTurn(
      endCurrentTurn.encounter,
      endCurrentTurn.session,
    );
    expect(roundWrap.roundAdvanced).toBe(true);
    expect(roundWrap.regeneration).toMatchObject([
      { participantId: "alice", removedPenaltyIds: ["damage-penalty-1"] },
    ]);
    expect(roundWrap.session.participants.alice.heroPoints).toBe(0);
    expect(roundWrap.session.heroPointAdjudications).toHaveLength(1);
    expect(roundWrap.session.heroPointAdjudications?.[0]).toMatchObject({
      ...request,
      decision: {
        approved: true,
        outcome: approval.outcome,
        decidedBy: approval.actor,
        feat: { rank: 1, turnsRemaining: 1 },
      },
    });
    expect(decideHeroPointUse(roundWrap.session, approval, roll)).toBe(
      roundWrap.session,
    );

    const endNextTurn = advanceEncounterTurn(
      roundWrap.encounter,
      roundWrap.session,
    );
    const nextRoundWrap = advanceEncounterTurn(
      endNextTurn.encounter,
      endNextTurn.session,
    );
    expect(nextRoundWrap.regeneration).toMatchObject([
      { participantId: "alice", removedPenaltyIds: ["damage-penalty-2"] },
    ]);
    expect(nextRoundWrap.session.participants.alice.heroPoints).toBe(0);
    expect(nextRoundWrap.session.heroPointAdjudications).toHaveLength(1);
    expect(
      nextRoundWrap.session.heroPointAdjudications?.[0].decision?.feat
        ?.turnsRemaining,
    ).toBe(0);
    expect(decideHeroPointUse(nextRoundWrap.session, approval, roll)).toBe(
      nextRoundWrap.session,
    );
    expect(roll).not.toHaveBeenCalled();
  });

  it("carries Persistent Regeneration through the round-wrap recovery path", () => {
    const encounter = createStartedEncounter();
    let session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "alice",
      kind: "character",
      regeneration: {
        powerId: "power-persistent-regeneration",
        effectId: "regeneracao",
        rank: 10,
        persistent: true,
      },
    }).state;
    session = applySessionEvent(session, {
      type: "apply-temporary-modifier",
      modifier: {
        id: "incurable-penalty",
        participantId: "alice",
        label: "Dano: penalidade de Resistência",
        value: -1,
        appliesTo: ["salvamento"],
        source: "damage-resistance",
        incurable: true,
      },
    }).state;

    const beforeWrap = advanceEncounterTurn(encounter, session);
    const tick = advanceEncounterTurn(beforeWrap.encounter, beforeWrap.session);

    expect(tick.regeneration).toMatchObject([
      {
        participantId: "alice",
        removedPenaltyIds: ["incurable-penalty"],
      },
    ]);
    expect(tick.session.participants.alice.regeneration).toMatchObject({
      persistent: true,
    });
  });
});
