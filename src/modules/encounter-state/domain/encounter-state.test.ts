import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
  startEncounterStateWithInitiative,
} from "./encounter-state";
import { applyAuthorizedHomingLockBreak } from "./homing-lock-break";
import type {
  ActionBudget,
  EncounterEvent,
  EncounterParticipant,
  EncounterState,
} from "./types";
import type { Power } from "../../powers";
import {
  createHomingAttackSchedule,
  type HomingAttackSchedule,
} from "../../power-uses/domain/homing-attack-schedule";
import {
  createHomingMultiTargetDamageSchedule,
  type HomingMultiTargetDamageSchedule,
} from "../../power-uses/domain/homing-multi-target-damage-schedule";
import type { PowerHomingMultiTargetDamageResistanceRequest } from "../../power-uses/domain/execute-power-attack-homing-multi-target-damage";
import {
  createHomingMultiTargetAfflictionSchedule,
  type HomingMultiTargetAfflictionSchedule,
} from "../../power-uses/domain/homing-multi-target-affliction-schedule";
import type { PowerHomingMultiTargetAfflictionRequest } from "../../power-uses/domain/execute-power-attack-homing-multi-target-affliction";
import {
  createHomingMultiTargetWeakenSchedule,
  type HomingMultiTargetWeakenSchedule,
} from "../../power-uses/domain/homing-multi-target-weaken-schedule";
import type { PowerHomingMultiTargetWeakenRequest } from "../../power-uses/domain/execute-power-attack-homing-multi-target-weaken";
import { createHomingMultiTargetScheduleState } from "../../power-uses/domain/homing-multi-target-schedule";
import type { SecondaryEffectSchedule } from "../../power-uses/domain/secondary-effect-schedule";
import {
  createPowerConcentrationAffliction,
  type PowerConcentrationAffliction,
} from "../../power-uses/domain/execute-concentration-power-affliction";
import { getPowerConcentrationAfflictionIdentity } from "../../power-uses/domain/concentration-affliction-ledger";
import type { CloudAreaScheduleState } from "../../power-uses/domain/cloud-area-schedule";
import {
  createProgressiveSimultaneousWeakenSchedule,
  type ProgressiveSimultaneousWeakenSchedule,
} from "../../power-uses/domain/progressive-simultaneous-weaken-schedule";

const alice: EncounterParticipant = {
  id: "alice",
  label: "Alice",
  initiative: 12,
  tiebreaker: 2,
};

const bob: EncounterParticipant = {
  id: "bob",
  label: "Bob",
  initiative: 12,
  tiebreaker: 2,
};

const cara: EncounterParticipant = {
  id: "cara",
  label: "Cara",
  initiative: 18,
  tiebreaker: 0,
};

const secondarySchedule: SecondaryEffectSchedule = {
  id: "damage:power-1:dano:alice:bob",
  kind: "damage",
  initialTurnKey: "1:alice",
  dueTurnKey: "2:alice",
  request: {
    use: {
      power: {
        id: "power-1",
        name: "Rajada",
        effects: [],
        rank: 5,
        descriptors: [],
        modifiers: [],
      },
      actorId: "alice",
      targetId: "bob",
      rule: { effectId: "dano", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
    },
    resistanceModifiers: [],
    initialTurnKey: "1:alice",
  },
};

const homingSchedule: HomingAttackSchedule = createHomingAttackSchedule({
  use: {
    power: {
      id: "homing-power",
      name: "Rajada teleguiada",
      effects: [
        {
          id: "rajada",
          name: "Rajada",
          baseCost: 1,
          description: "Ataque à distância",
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
            description: "Tenta novamente no próximo turno",
          },
        },
      ],
    },
    actorId: "alice",
    targetId: "bob",
    rule: { effectId: "rajada", actionType: "standard" },
    modifiers: [],
    targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
  },
  attemptsRemaining: 1,
  nextTurnKey: "2:alice",
});

const homingMultiTargetDamagePower: Power = {
  id: "homing-multi-target-damage-power",
  name: "Rajada de dano teleguiada",
  effects: [
    {
      id: "dano",
      name: "Dano",
      baseCost: 1,
      description: "Ataque à distância",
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
        description: "Tenta novamente no próximo turno",
      },
    },
  ],
};

const homingMultiTargetDamageRequest: PowerHomingMultiTargetDamageResistanceRequest =
  {
    uses: [
      {
        use: {
          use: {
            power: homingMultiTargetDamagePower,
            actorId: "alice",
            targetId: "bob",
            rule: { effectId: "dano", actionType: "standard" },
            modifiers: [],
            targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
          },
          resistanceModifiers: [],
        },
      },
    ],
    attemptsRemaining: 1,
    nextTurnKey: "2:alice",
  };

const homingMultiTargetDamageSchedule: HomingMultiTargetDamageSchedule =
  createHomingMultiTargetDamageSchedule(homingMultiTargetDamageRequest, "bob");

const homingMultiTargetAfflictionPower: Power = {
  id: "homing-multi-target-affliction-power",
  name: "Laço mental teleguiado",
  effects: [
    {
      id: "aflicao",
      name: "Aflição",
      baseCost: 1,
      description: "Ataque à distância",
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
        description: "Tenta novamente no próximo turno",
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

function createHomingMultiTargetAfflictionRequest(): PowerHomingMultiTargetAfflictionRequest {
  return {
    uses: ["bob", "cara"].map((targetId) => ({
      use: {
        use: {
          power: homingMultiTargetAfflictionPower,
          actorId: "alice",
          targetId,
          rule: { effectId: "aflicao", actionType: "standard" },
          modifiers: [],
          targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
        },
        resistanceModifiers: [],
        conditionInstanceIdPrefix: `homing-${targetId}`,
      },
    })),
    attemptsRemaining: 1,
    nextTurnKey: "2:alice",
  };
}

const homingMultiTargetAfflictionSchedule: HomingMultiTargetAfflictionSchedule =
  createHomingMultiTargetAfflictionSchedule(
    createHomingMultiTargetAfflictionRequest(),
    "bob",
  );

const homingMultiTargetWeakenPower: Power = {
  id: "homing-multi-target-weaken-power",
  name: "Dreno teleguiado",
  effects: [
    {
      id: "enfraquecer",
      name: "Enfraquecer",
      baseCost: 1,
      description: "Ataque à distância",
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
        description: "Tenta novamente no próximo turno",
      },
    },
  ],
};

function createHomingMultiTargetWeakenRequest(): PowerHomingMultiTargetWeakenRequest {
  return {
    uses: ["bob", "cara"].map((targetId, index) => ({
      use: {
        use: {
          power: homingMultiTargetWeakenPower,
          actorId: "alice",
          targetId,
          rule: { effectId: "enfraquecer", actionType: "standard" },
          modifiers: [],
          targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
        },
        traitId: "forca",
        resistanceModifiers: [],
      },
      effectRank: index === 0 ? 3 : 2,
    })),
    attemptsRemaining: 1,
    nextTurnKey: "2:alice",
  };
}

const homingMultiTargetWeakenSchedule: HomingMultiTargetWeakenSchedule =
  createHomingMultiTargetWeakenSchedule(
    createHomingMultiTargetWeakenRequest(),
    "bob",
  );

const progressiveSimultaneousPower: Power = {
  id: "progressive-simultaneous-power",
  name: "Dreno",
  effects: [],
  rank: 5,
  descriptors: [],
  modifiers: [],
};

const progressiveSimultaneousSchedule: ProgressiveSimultaneousWeakenSchedule =
  createProgressiveSimultaneousWeakenSchedule(
    {
      power: progressiveSimultaneousPower,
      actorId: "bob",
      targetId: "alice",
      effectId: "enfraquecer",
      traitIds: ["forca", "agilidade"],
      resistanceModifiers: [],
    },
    "1:bob",
    "1:alice",
  );

const concentrationAfflictionPower: Power = {
  id: "concentration-affliction-power",
  name: "Laço persistente",
  effects: [
    {
      id: "aflicao",
      name: "Aflição",
      baseCost: 1,
      description: "Mantém a condição com concentração.",
      category: "controle",
      action: "padrao",
      range: "distancia",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: ["mental"],
  modifiers: [
    {
      id: "concentracao-aflicao-1",
      modifierId: "concentracao-aflicao",
      modifier: {
        id: "concentracao-aflicao",
        name: "Concentração",
        type: "extra",
        costPerRank: 1,
        description: "Mantém a Aflição com uma ação padrão.",
      },
      appliesTo: ["aflicao"],
    },
  ],
};

function apply(
  state: ReturnType<typeof createEncounterState>,
  event: EncounterEvent,
) {
  return applyEncounterEvent(state, event);
}

function createStartedEncounterForSchedule(): EncounterState {
  let state = createEncounterState("scene-1");
  state = apply(state, {
    type: "add-participant",
    participant: alice,
  }).state;
  state = apply(state, {
    type: "add-participant",
    participant: bob,
  }).state;
  return apply(state, { type: "start-encounter" }).state;
}

function createConcentrationAffliction(
  encounter = createStartedEncounterForSchedule(),
): PowerConcentrationAffliction {
  return createPowerConcentrationAffliction(
    encounter,
    {
      actorId: "alice",
      targetId: "bob",
      power: concentrationAfflictionPower,
      effectId: "aflicao",
      effectRank: 5,
      conditionInstanceIdPrefix: "concentration-affliction:1",
      resistanceModifiers: [],
    },
    "1:alice",
  );
}

describe("encounter state", () => {
  it("creates an empty encounter with a valid id", () => {
    expect(createEncounterState("scene-1")).toEqual({
      id: "scene-1",
      started: false,
      round: 0,
      participants: {},
      initiativeOrder: [],
      activeParticipantId: null,
      actionsByParticipant: {},
    });
  });

  it("persists consecutive secondary schedules without mutating the input", () => {
    let state = createStartedEncounterForSchedule();
    const first = apply(state, {
      type: "enqueue-secondary-effect-schedules",
      schedules: [secondarySchedule],
    });

    expect(first.changed).toBe(true);
    expect(first.state.secondaryEffectSchedule?.pending).toEqual([
      secondarySchedule,
    ]);
    expect(first.state.secondaryEffectSchedule?.pending).not.toBe(
      state.secondaryEffectSchedule?.pending,
    );

    const replacement = {
      ...secondarySchedule,
      dueTurnKey: "3:alice",
      request: { ...secondarySchedule.request, initialTurnKey: "2:alice" },
      initialTurnKey: "2:alice",
    };
    const replaced = apply(first.state, {
      type: "enqueue-secondary-effect-schedules",
      schedules: [replacement],
    });

    expect(replaced.state.secondaryEffectSchedule?.pending).toEqual([
      replacement,
    ]);
  });

  it("persists and reconciles active Affliction concentration tokens", () => {
    const state = createStartedEncounterForSchedule();
    const concentration = createConcentrationAffliction(state);
    const before = structuredClone(state);

    const queued = apply(state, {
      type: "enqueue-concentration-afflictions",
      concentrations: [concentration],
    });

    expect(state).toEqual(before);
    expect(queued.changed).toBe(true);
    expect(queued.state.concentrationAfflictions).toEqual([concentration]);
    expect(queued.state.concentrationAfflictions).not.toBe(
      state.concentrationAfflictions,
    );

    const replacement = {
      ...concentration,
      nextMaintenanceTurnKey: "3:alice",
    };
    const reconciled = apply(queued.state, {
      type: "enqueue-concentration-afflictions",
      concentrations: [replacement],
    });

    expect(reconciled.state.concentrationAfflictions).toEqual([replacement]);
    expect(reconciled.state.concentrationAfflictions).toHaveLength(1);

    const removed = apply(reconciled.state, {
      type: "remove-concentration-affliction",
      concentrationId: getPowerConcentrationAfflictionIdentity(replacement),
    });

    expect(removed.changed).toBe(true);
    expect(removed.state.concentrationAfflictions).toEqual([]);
  });

  it("rejects invalid concentration tokens before mutating the encounter", () => {
    const state = createStartedEncounterForSchedule();
    const concentration = createConcentrationAffliction(state);
    const before = structuredClone(state);

    expect(() =>
      apply(state, {
        type: "enqueue-concentration-afflictions",
        concentrations: [{ ...concentration, targetId: "missing-participant" }],
      }),
    ).toThrow("concentration affliction target was not found");
    expect(state).toEqual(before);

    expect(() =>
      apply(state, {
        type: "enqueue-concentration-afflictions",
        concentrations: [concentration, concentration],
      }),
    ).toThrow("concentration affliction occurrences must be unique");
    expect(state).toEqual(before);
  });

  it("persists and consumes a Homing retry through encounter events", () => {
    let state = createStartedEncounterForSchedule();
    const queued = apply(state, {
      type: "enqueue-homing-attack-schedules",
      schedules: [homingSchedule],
    });

    expect(queued.changed).toBe(true);
    expect(queued.state.homingAttackSchedule?.pending).toEqual([
      homingSchedule,
    ]);
    expect(queued.state.homingAttackSchedule?.pending).not.toBe(
      state.homingAttackSchedule?.pending,
    );

    const consumed = apply(queued.state, {
      type: "consume-homing-attack-schedules",
      dueTurnKey: "2:alice",
    });

    expect(consumed.changed).toBe(true);
    expect(consumed.state.homingAttackSchedule?.pending).toEqual([]);
  });

  it("persists and consumes a target-specific multi-target Dano retry", () => {
    let state = createStartedEncounterForSchedule();
    const queued = apply(state, {
      type: "enqueue-homing-multi-target-damage-schedules",
      schedules: [homingMultiTargetDamageSchedule],
    });

    expect(queued.changed).toBe(true);
    expect(queued.state.homingMultiTargetDamageSchedule?.pending).toEqual([
      homingMultiTargetDamageSchedule,
    ]);

    const consumed = apply(queued.state, {
      type: "consume-homing-multi-target-damage-schedules",
      dueTurnKey: "2:alice",
    });

    expect(consumed.changed).toBe(true);
    expect(consumed.state.homingMultiTargetDamageSchedule?.pending).toEqual([]);
  });

  it("persists and consumes a target-specific multi-target Aflição retry", () => {
    let state = createStartedEncounterForSchedule();
    const queued = apply(state, {
      type: "enqueue-homing-multi-target-affliction-schedules",
      schedules: [homingMultiTargetAfflictionSchedule],
    });

    expect(queued.changed).toBe(true);
    expect(queued.state.homingMultiTargetAfflictionSchedule?.pending).toEqual([
      homingMultiTargetAfflictionSchedule,
    ]);

    const consumed = apply(queued.state, {
      type: "consume-homing-multi-target-affliction-schedules",
      dueTurnKey: "2:alice",
    });

    expect(consumed.changed).toBe(true);
    expect(consumed.state.homingMultiTargetAfflictionSchedule?.pending).toEqual(
      [],
    );
  });

  it("persists and consumes progressive simultaneous schedules", () => {
    let state = createStartedEncounterForSchedule();
    state = apply(state, {
      type: "enqueue-progressive-simultaneous-weaken-schedules",
      schedules: [progressiveSimultaneousSchedule],
    }).state;

    expect(state.progressiveSimultaneousWeakenSchedule?.pending).toEqual([
      progressiveSimultaneousSchedule,
    ]);

    const consumed = apply(state, {
      type: "consume-progressive-simultaneous-weaken-schedules",
      dueTurnKey: "1:alice",
    });

    expect(consumed.changed).toBe(true);
    expect(
      consumed.state.progressiveSimultaneousWeakenSchedule?.pending,
    ).toEqual([]);
  });

  it("persists and consumes a target-specific multi-target Enfraquecer retry", () => {
    let state = createStartedEncounterForSchedule();
    const queued = apply(state, {
      type: "enqueue-homing-multi-target-weaken-schedules",
      schedules: [homingMultiTargetWeakenSchedule],
    });

    expect(queued.changed).toBe(true);
    expect(queued.state.homingMultiTargetWeakenSchedule?.pending).toEqual([
      homingMultiTargetWeakenSchedule,
    ]);
    expect(
      queued.state.homingMultiTargetWeakenSchedule?.pending[0].request.uses[0],
    ).toMatchObject({
      effectRank: 3,
      use: { traitId: "forca" },
    });

    const consumed = apply(queued.state, {
      type: "consume-homing-multi-target-weaken-schedules",
      dueTurnKey: "2:alice",
    });

    expect(consumed.changed).toBe(true);
    expect(consumed.state.homingMultiTargetWeakenSchedule?.pending).toEqual([]);
  });

  it("bridges the versioned union through specialized states without mutation", () => {
    const state = createStartedEncounterForSchedule();
    const before = structuredClone(state);
    const schedule = createHomingMultiTargetScheduleState({
      damage: { pending: [homingMultiTargetDamageSchedule] },
      affliction: { pending: [homingMultiTargetAfflictionSchedule] },
      weaken: { pending: [homingMultiTargetWeakenSchedule] },
    });

    const replaced = apply(state, {
      type: "replace-homing-multi-target-schedule",
      schedule,
    });

    expect(state).toEqual(before);
    expect(replaced.changed).toBe(true);
    expect(replaced.state.homingMultiTargetDamageSchedule?.pending).toEqual([
      homingMultiTargetDamageSchedule,
    ]);
    expect(replaced.state.homingMultiTargetAfflictionSchedule?.pending).toEqual(
      [homingMultiTargetAfflictionSchedule],
    );
    expect(replaced.state.homingMultiTargetWeakenSchedule?.pending).toEqual([
      homingMultiTargetWeakenSchedule,
    ]);

    const wrongTurn = apply(replaced.state, {
      type: "consume-homing-multi-target-schedules",
      dueTurnKey: "3:alice",
    });
    expect(wrongTurn.changed).toBe(false);
    expect(wrongTurn.state).toBe(replaced.state);

    const consumed = apply(replaced.state, {
      type: "consume-homing-multi-target-schedules",
      dueTurnKey: "2:alice",
    });
    expect(consumed.changed).toBe(true);
    expect(consumed.state.homingMultiTargetDamageSchedule?.pending).toEqual([]);
    expect(consumed.state.homingMultiTargetAfflictionSchedule?.pending).toEqual(
      [],
    );
    expect(consumed.state.homingMultiTargetWeakenSchedule?.pending).toEqual([]);
  });

  it("records an explicit Homing lock break for selected schedule occurrences", () => {
    let state = createStartedEncounterForSchedule();
    state = apply(state, {
      type: "enqueue-homing-attack-schedules",
      schedules: [homingSchedule],
    }).state;
    state = apply(state, {
      type: "replace-homing-multi-target-schedule",
      schedule: createHomingMultiTargetScheduleState({
        damage: { pending: [homingMultiTargetDamageSchedule] },
        affliction: { pending: [homingMultiTargetAfflictionSchedule] },
        weaken: { pending: [homingMultiTargetWeakenSchedule] },
      }),
    }).state;
    const before = structuredClone(state);
    const event = {
      type: "break-homing-locks" as const,
      observation: {
        reason: "concealment" as const,
        occurrences: [
          {
            kind: "single" as const,
            scheduleId: homingSchedule.id,
            occurrenceId: homingSchedule.occurrenceId,
          },
          {
            kind: "damage" as const,
            scheduleId: homingMultiTargetDamageSchedule.id,
            occurrenceId: homingMultiTargetDamageSchedule.occurrenceId,
          },
          {
            kind: "weaken" as const,
            scheduleId: homingMultiTargetWeakenSchedule.id,
            occurrenceId: homingMultiTargetWeakenSchedule.occurrenceId,
          },
        ],
      },
    };

    const broken = apply(state, event);

    expect(state).toEqual(before);
    expect(broken.changed).toBe(true);
    expect(broken.state.homingAttackSchedule?.pending).toEqual([]);
    expect(broken.state.homingMultiTargetDamageSchedule?.pending).toEqual([]);
    expect(broken.state.homingMultiTargetAfflictionSchedule?.pending).toEqual([
      homingMultiTargetAfflictionSchedule,
    ]);
    expect(broken.state.homingMultiTargetWeakenSchedule?.pending).toEqual([]);

    const afflictionBroken = apply(broken.state, {
      type: "break-homing-locks",
      observation: {
        reason: "countered",
        occurrences: [
          {
            kind: "affliction",
            scheduleId: homingMultiTargetAfflictionSchedule.id,
            occurrenceId: homingMultiTargetAfflictionSchedule.occurrenceId,
          },
        ],
      },
    });
    expect(afflictionBroken.changed).toBe(true);
    expect(
      afflictionBroken.state.homingMultiTargetAfflictionSchedule?.pending,
    ).toEqual([]);

    const replay = apply(afflictionBroken.state, {
      type: "break-homing-locks",
      observation: {
        reason: "countered",
        occurrences: [
          {
            kind: "affliction",
            scheduleId: homingMultiTargetAfflictionSchedule.id,
          },
        ],
      },
    });
    expect(replay.changed).toBe(false);
    expect(replay.state).toBe(afflictionBroken.state);
  });

  it("breaks only the authorized durable Homing occurrence", () => {
    const first = {
      ...homingMultiTargetAfflictionSchedule,
      id: "shared-affliction-action",
      occurrenceId: "shared-affliction-action@first",
    };
    const second = {
      ...first,
      occurrenceId: "shared-affliction-action@second",
    };
    let state = createStartedEncounterForSchedule();
    state = apply(state, {
      type: "enqueue-homing-multi-target-affliction-schedules",
      schedules: [first, second],
    }).state;

    const broken = apply(state, {
      type: "break-homing-locks",
      observation: {
        reason: "different-target",
        occurrences: [
          {
            kind: "affliction",
            scheduleId: first.id,
            occurrenceId: first.occurrenceId,
          },
        ],
      },
    });

    expect(broken.state.homingMultiTargetAfflictionSchedule?.pending).toEqual([
      second,
    ]);
  });

  it("rejects invalid Homing lock observations before mutating state", () => {
    let state = createStartedEncounterForSchedule();
    state = apply(state, {
      type: "enqueue-homing-attack-schedules",
      schedules: [homingSchedule],
    }).state;
    const before = structuredClone(state);

    expect(() =>
      apply(state, {
        type: "break-homing-locks",
        observation: {
          reason: "unknown" as never,
          occurrences: [{ kind: "single", scheduleId: homingSchedule.id }],
        },
      }),
    ).toThrow("homing lock break reason is unsupported");
    expect(state).toEqual(before);

    expect(() =>
      apply(state, {
        type: "break-homing-locks",
        observation: {
          reason: "concealment",
          occurrences: [
            { kind: "single", scheduleId: homingSchedule.id },
            { kind: "single", scheduleId: homingSchedule.id },
          ],
        },
      }),
    ).toThrow("homing lock break occurrences must be unique");
    expect(state).toEqual(before);

    const unknownOccurrence = apply(state, {
      type: "break-homing-locks",
      observation: {
        reason: "countered",
        occurrences: [{ kind: "single", scheduleId: "missing-schedule" }],
      },
    });
    expect(unknownOccurrence.changed).toBe(false);
    expect(unknownOccurrence.state).toBe(state);
  });

  it("requires an authorized observer before applying a Homing lock break", () => {
    let state = createStartedEncounterForSchedule();
    state = apply(state, {
      type: "enqueue-homing-attack-schedules",
      schedules: [homingSchedule],
    }).state;
    const observation = {
      observerId: "game-master",
      reason: "countered" as const,
      occurrences: [
        {
          kind: "single" as const,
          scheduleId: homingSchedule.id,
          occurrenceId: homingSchedule.occurrenceId,
        },
      ],
    };
    const before = structuredClone(state);

    expect(() =>
      applyAuthorizedHomingLockBreak(state, observation, {
        authorizedObserverIds: ["alice"],
      }),
    ).toThrow("homing lock break observer is not authorized");
    expect(state).toEqual(before);

    expect(() =>
      applyAuthorizedHomingLockBreak(state, observation, {
        authorizedObserverIds: [""],
      }),
    ).toThrow("authorized homing lock break observer id must not be empty");
    expect(state).toEqual(before);

    expect(() =>
      applyAuthorizedHomingLockBreak(
        state,
        {
          reason: "countered",
          occurrences: [{ kind: "single", scheduleId: homingSchedule.id }],
        },
        { authorizedObserverIds: ["game-master"] },
      ),
    ).toThrow("homing lock break observer id is required");
    expect(state).toEqual(before);

    const authorized = applyAuthorizedHomingLockBreak(state, observation, {
      authorizedObserverIds: ["game-master"],
    });
    expect(authorized.changed).toBe(true);
    expect(authorized.state.homingAttackSchedule?.pending).toEqual([]);
  });

  it("consumes only the exact due turn and is idempotent", () => {
    let state = createStartedEncounterForSchedule();
    state = apply(state, {
      type: "enqueue-secondary-effect-schedules",
      schedules: [secondarySchedule],
    }).state;

    const wrongTurn = apply(state, {
      type: "consume-secondary-effect-schedules",
      dueTurnKey: "2:bob",
    });
    expect(wrongTurn.changed).toBe(false);
    expect(wrongTurn.state).toBe(state);

    const consumed = apply(state, {
      type: "consume-secondary-effect-schedules",
      dueTurnKey: "2:alice",
    });
    expect(consumed.changed).toBe(true);
    expect(consumed.state.secondaryEffectSchedule?.pending).toEqual([]);

    const replay = apply(consumed.state, {
      type: "consume-secondary-effect-schedules",
      dueTurnKey: "2:alice",
    });
    expect(replay.changed).toBe(false);
    expect(replay.state).toBe(consumed.state);
  });

  it("accepts legacy encounters without a persisted schedule", () => {
    const state = createStartedEncounterForSchedule();
    expect(state.secondaryEffectSchedule).toBeUndefined();
    expect(() =>
      apply(state, {
        type: "consume-secondary-effect-schedules",
        dueTurnKey: "2:alice",
      }),
    ).not.toThrow();
  });

  it("orders participants by initiative, tiebreaker, and id", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "add-participant", participant: cara }).state;
    state = apply(state, {
      type: "add-participant",
      participant: { ...alice, initiative: 18, tiebreaker: 3 },
    }).state;

    expect(state.initiativeOrder).toEqual(["alice", "cara", "bob"]);
  });

  it("uses locale-independent lexical ordering for the final tie", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, {
      type: "add-participant",
      participant: { ...alice, id: "ä", initiative: 12 },
    }).state;
    state = apply(state, {
      type: "add-participant",
      participant: { ...bob, id: "z", initiative: 12 },
    }).state;

    expect(state.initiativeOrder).toEqual(["z", "ä"]);
  });

  it("supports special object-key participant ids", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, {
      type: "add-participant",
      participant: { ...alice, id: "__proto__" },
    }).state;
    state = apply(state, {
      type: "add-participant",
      participant: { ...bob, id: "constructor" },
    }).state;

    expect(
      Object.prototype.hasOwnProperty.call(state.participants, "__proto__"),
    ).toBe(true);
    expect(state.participants["__proto__"]).toMatchObject({ id: "__proto__" });
    expect(state.participants.constructor).toMatchObject({ id: "constructor" });
  });

  it("rejects participants with inherited required fields", () => {
    const inherited = Object.create({
      id: "inherited",
      label: "Inherited",
      initiative: 10,
    }) as EncounterParticipant;

    expect(() =>
      applyEncounterEvent(createEncounterState("scene-1"), {
        type: "add-participant",
        participant: inherited,
      }),
    ).toThrow("participant fields must be own properties");
  });

  it("uses zero as the missing tiebreaker", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, {
      type: "add-participant",
      participant: { ...bob, initiative: 12, tiebreaker: 1 },
    }).state;
    state = apply(state, {
      type: "add-participant",
      participant: { ...alice, initiative: 12, tiebreaker: undefined },
    }).state;

    expect(state.initiativeOrder).toEqual(["bob", "alice"]);
  });

  it.each([
    ["id", { ...alice, id: "" }, /participant id/],
    ["label", { ...alice, label: "  " }, /participant label/],
    ["initiative NaN", { ...alice, initiative: Number.NaN }, /initiative/],
    ["initiative fractional", { ...alice, initiative: 1.5 }, /initiative/],
    [
      "initiative infinite",
      { ...alice, initiative: Number.POSITIVE_INFINITY },
      /initiative/,
    ],
    ["tiebreaker fractional", { ...alice, tiebreaker: 1.5 }, /tiebreaker/],
    ["tiebreaker infinite", { ...alice, tiebreaker: Infinity }, /tiebreaker/],
  ] as const)(
    "rejects invalid participant %s",
    (_field, participant, error) => {
      expect(() =>
        applyEncounterEvent(createEncounterState("scene-1"), {
          type: "add-participant",
          participant,
        }),
      ).toThrow(error);
    },
  );

  it("validates and snapshots trained stand-up profiles and Instant Up eligibility", () => {
    const profile = {
      agility: 2,
      acrobatics: { ranks: 1, otherBonus: 2 },
    };
    const participant = {
      ...alice,
      userId: "user-1",
      characterId: "character-1",
      standUpProfile: profile,
      canStandUpInstantly: true,
    };
    const state = applyEncounterEvent(createEncounterState("scene-1"), {
      type: "add-participant",
      participant,
    }).state;

    profile.acrobatics.ranks = 4;
    expect(state.participants[participant.id]?.standUpProfile).toEqual({
      agility: 2,
      acrobatics: { ranks: 1, otherBonus: 2 },
    });
    expect(state.participants[participant.id]?.canStandUpInstantly).toBe(true);

    expect(() =>
      applyEncounterEvent(createEncounterState("scene-invalid-profile"), {
        type: "add-participant",
        participant: {
          ...participant,
          standUpProfile: { agility: 2, acrobatics: { ranks: 0 } },
        },
      }),
    ).toThrow(/requires training/);
  });

  it("rejects an empty encounter id", () => {
    expect(() => createEncounterState("  ")).toThrow(/encounter id/);
  });

  it("adds, changes initiative, and removes participants before starting", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, {
      type: "add-participant",
      participant: alice,
    }).state;
    state = apply(state, {
      type: "add-participant",
      participant: bob,
    }).state;

    const changed = apply(state, {
      type: "set-initiative",
      participantId: "bob",
      initiative: 20,
      tiebreaker: 4,
    });
    expect(changed).toEqual({
      changed: true,
      state: {
        id: "scene-1",
        started: false,
        round: 0,
        participants: {
          alice,
          bob: { ...bob, initiative: 20, tiebreaker: 4 },
        },
        initiativeOrder: ["bob", "alice"],
        activeParticipantId: null,
        actionsByParticipant: {},
      },
    });

    const removed = apply(changed.state, {
      type: "remove-participant",
      participantId: "alice",
    });
    expect(removed.state.participants).toEqual({
      bob: { ...bob, initiative: 20, tiebreaker: 4 },
    });
    expect(removed.state.initiativeOrder).toEqual(["bob"]);
  });

  it("rejects roster changes after the encounter starts", () => {
    let state = apply(
      apply(createEncounterState("scene-1"), {
        type: "add-participant",
        participant: alice,
      }).state,
      { type: "start-encounter" },
    ).state;

    expect(() =>
      apply(state, { type: "add-participant", participant: bob }),
    ).toThrow(/already started/);
    expect(() =>
      apply(state, {
        type: "set-initiative",
        participantId: "alice",
        initiative: 20,
      }),
    ).toThrow(/already started/);
    expect(() =>
      apply(state, { type: "remove-participant", participantId: "alice" }),
    ).toThrow(/already started/);
    expect(() =>
      apply(state, { type: "remove-participant", participantId: "missing" }),
    ).toThrow(/already started/);
  });

  it("starts with the first participant and round one", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: cara }).state;

    const result = apply(state, { type: "start-encounter" });

    expect(result).toEqual({
      changed: true,
      state: {
        ...state,
        started: true,
        round: 1,
        activeParticipantId: "cara",
        actionsByParticipant: {
          alice: { standard: 1, move: 1, free: 1 },
          cara: { standard: 1, move: 1, free: 1 },
        },
      },
    });
  });

  it("records Seize Initiative and starts with its sole user first without rolling for them", () => {
    const seizer: EncounterParticipant = {
      id: "seizer",
      userId: "user-1",
      characterId: "character-1",
      label: "Seizer",
      initiative: 0,
      initiativeProfile: {
        id: "seizer",
        agility: 2,
        dodge: 5,
        awareness: 2,
        improvedInitiativeRanks: 0,
      },
      canSeizeInitiative: true,
    };
    const other: EncounterParticipant = {
      id: "other",
      userId: "user-2",
      characterId: "character-2",
      label: "Other",
      initiative: 0,
      initiativeProfile: {
        id: "other",
        agility: 1,
        dodge: 4,
        awareness: 1,
        improvedInitiativeRanks: 0,
      },
    };
    let state = apply(createEncounterState("scene-seize"), {
      type: "add-participant",
      participant: seizer,
    }).state;
    state = apply(state, { type: "add-participant", participant: other }).state;
    state = apply(state, {
      type: "seize-initiative",
      participantId: "seizer",
    }).state;

    const rolls = [7];
    const started = startEncounterStateWithInitiative(state, () => {
      const next = rolls.shift();
      expect(next).toBeDefined();
      return next ?? 1;
    });

    expect(rolls).toEqual([]);
    expect(started.changed).toBe(true);
    expect(started.state.started).toBe(true);
    expect(started.state.activeParticipantId).toBe("seizer");
    expect(started.state.initiativeOrder).toEqual(["seizer", "other"]);
    expect(started.state.participants.seizer.initiativeCheckSkipped).toBe(true);
    expect(started.state.participants.seizer.initiative).toBe(0);
    expect(started.state.participants.other.initiative).toBe(8);
  });

  it("rejects Seize Initiative for ineligible, repeated, and started participants", () => {
    const eligible: EncounterParticipant = {
      id: "eligible",
      userId: "user-1",
      characterId: "character-1",
      label: "Eligible",
      initiative: 0,
      canSeizeInitiative: true,
      initiativeProfile: {
        id: "eligible",
        agility: 0,
        dodge: 0,
        awareness: 0,
        improvedInitiativeRanks: 0,
      },
    };
    const ineligible: EncounterParticipant = {
      id: "ineligible",
      userId: "user-2",
      characterId: "character-2",
      label: "Ineligible",
      initiative: 0,
      initiativeProfile: {
        id: "ineligible",
        agility: 0,
        dodge: 0,
        awareness: 0,
        improvedInitiativeRanks: 0,
      },
    };
    let state = apply(createEncounterState("scene-seize-invalid"), {
      type: "add-participant",
      participant: eligible,
    }).state;
    state = apply(state, {
      type: "add-participant",
      participant: ineligible,
    }).state;

    expect(() =>
      apply(state, { type: "seize-initiative", participantId: "ineligible" }),
    ).toThrow(/does not have Seize Initiative/i);
    state = apply(state, {
      type: "seize-initiative",
      participantId: "eligible",
    }).state;
    expect(() =>
      apply(state, { type: "seize-initiative", participantId: "eligible" }),
    ).toThrow(/already used/i);
    const started = apply(state, { type: "start-encounter" }).state;
    expect(() =>
      apply(started, { type: "seize-initiative", participantId: "eligible" }),
    ).toThrow(/already started/i);
  });

  it("rejects starting without participants and advancing before start", () => {
    expect(() =>
      apply(createEncounterState("scene-1"), { type: "start-encounter" }),
    ).toThrow(/participants/);
    expect(() =>
      apply(createEncounterState("scene-1"), { type: "advance-turn" }),
    ).toThrow(/started/);
  });

  it("rejects an initiative order that does not match the roster", () => {
    const inconsistent = {
      ...createEncounterState("scene-1"),
      participants: { alice },
      initiativeOrder: ["ghost"],
    } as EncounterState;

    expect(() => apply(inconsistent, { type: "start-encounter" })).toThrow(
      "initiative order must match participants",
    );
  });

  it("rejects an active cursor that is absent from the initiative order", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "start-encounter" }).state;
    const inconsistent = {
      ...state,
      activeParticipantId: "ghost",
    } as EncounterState;

    expect(() => apply(inconsistent, { type: "advance-turn" })).toThrow(
      "active participant is not in initiative order",
    );
  });

  it("rejects null and undefined runtime events", () => {
    expect(() =>
      applyEncounterEvent(
        createEncounterState("scene-1"),
        null as unknown as EncounterEvent,
      ),
    ).toThrow("encounter event must be an object");
    expect(() =>
      applyEncounterEvent(
        createEncounterState("scene-1"),
        undefined as unknown as EncounterEvent,
      ),
    ).toThrow("encounter event must be an object");
    expect(() =>
      applyEncounterEvent(createEncounterState("scene-1"), {
        type: "future-event",
      } as unknown as EncounterEvent),
    ).toThrow("encounter event type is invalid");
  });

  it("advances to the next participant", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;

    const result = apply(state, { type: "advance-turn" });

    expect(result.state).toMatchObject({
      round: 1,
      activeParticipantId: "bob",
    });
    expect(result.changed).toBe(true);
  });

  it("wraps to the first participant and increments the round", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;
    state = apply(state, { type: "advance-turn" }).state;

    const result = apply(state, { type: "advance-turn" });

    expect(result.state).toMatchObject({
      round: 2,
      activeParticipantId: "alice",
    });
  });

  it("makes repeated start idempotent", () => {
    let state = apply(
      apply(createEncounterState("scene-1"), {
        type: "add-participant",
        participant: alice,
      }).state,
      { type: "start-encounter" },
    ).state;

    const result = apply(state, { type: "start-encounter" });

    expect(result).toEqual({ state, changed: false });
  });

  it("makes removing an absent participant idempotent", () => {
    const state = createEncounterState("scene-1");
    const result = apply(state, {
      type: "remove-participant",
      participantId: "missing",
    });

    expect(result).toEqual({ state, changed: false });
  });

  it("does not mutate states, events, or nested participant data", () => {
    const initial = createEncounterState("scene-1");
    const participant = { ...alice };
    const event: EncounterEvent = {
      type: "add-participant",
      participant,
    };

    const added = apply(initial, event);
    const started = apply(added.state, { type: "start-encounter" });
    const advanced = apply(started.state, { type: "advance-turn" });

    expect(initial).toEqual({
      id: "scene-1",
      started: false,
      round: 0,
      participants: {},
      initiativeOrder: [],
      activeParticipantId: null,
      actionsByParticipant: {},
    });
    expect(event).toEqual({ type: "add-participant", participant });
    expect(added.state.participants.alice).toEqual(participant);
    expect(added.state.participants.alice).not.toBe(participant);
    expect(added.state.participants).not.toBe(initial.participants);
    expect(added.state.initiativeOrder).not.toBe(initial.initiativeOrder);
    expect(started.state).not.toBe(added.state);
    expect(advanced.state).not.toBe(started.state);
    expect(started.state.initiativeOrder).not.toBe(
      advanced.state.initiativeOrder,
    );
  });

  it("does not alias existing participants across transitions", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    const withBob = apply(state, {
      type: "add-participant",
      participant: bob,
    }).state;

    withBob.participants.alice.label = "Alterada";
    expect(state.participants.alice.label).toBe("Alice");

    const withoutBob = apply(withBob, {
      type: "remove-participant",
      participantId: "bob",
    }).state;
    withoutBob.participants.alice.label = "Alterada novamente";
    expect(withBob.participants.alice.label).toBe("Alterada");
  });

  it("spends only the selected action slot of the active participant", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, {
      type: "add-participant",
      participant: alice,
    }).state;
    state = apply(state, {
      type: "add-participant",
      participant: bob,
    }).state;
    state = apply(state, { type: "start-encounter" }).state;

    state = apply(state, {
      type: "spend-action",
      participantId: "alice",
      actionType: "standard",
    }).state;
    expect(state.actionsByParticipant.alice).toEqual({
      standard: 0,
      move: 1,
      free: 1,
    });

    state = apply(state, {
      type: "spend-action",
      participantId: "alice",
      actionType: "move",
    }).state;
    expect(state.actionsByParticipant.alice).toEqual({
      standard: 0,
      move: 0,
      free: 1,
    });

    const freeAction = apply(state, {
      type: "spend-action",
      participantId: "alice",
      actionType: "free",
    });
    expect(freeAction).toEqual({ changed: false, state });
    state = freeAction.state;
    expect(state.actionsByParticipant.alice).toEqual({
      standard: 0,
      move: 0,
      free: 1,
    });
    expect(state.actionsByParticipant.bob).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
  });

  it("allows spending only during the matching active turn", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, {
      type: "add-participant",
      participant: alice,
    }).state;
    state = apply(state, {
      type: "add-participant",
      participant: bob,
    }).state;

    expect(() =>
      apply(state, {
        type: "spend-action",
        participantId: "alice",
        actionType: "standard",
      }),
    ).toThrow(/started/);

    state = apply(state, { type: "start-encounter" }).state;

    expect(() =>
      apply(state, {
        type: "spend-action",
        participantId: "bob",
        actionType: "standard",
      }),
    ).toThrow(/active participant/);
    expect(() =>
      apply(state, {
        type: "spend-action",
        participantId: "missing",
        actionType: "standard",
      }),
    ).toThrow(/participant/);
    expect(() =>
      apply(state, {
        type: "spend-action",
        participantId: "alice",
        actionType: "invalid",
      } as unknown as EncounterEvent),
    ).toThrow(/action type/);
  });

  it("rejects an invalid action nature before spending an action", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, {
      type: "add-participant",
      participant: alice,
    }).state;
    state = apply(state, { type: "start-encounter" }).state;

    expect(() =>
      apply(state, {
        type: "spend-action",
        participantId: "alice",
        actionType: "standard",
        actionNature: "psychic" as never,
      }),
    ).toThrow(/action nature/);
    expect(state.actionsByParticipant.alice.standard).toBe(1);
  });

  it("rejects spending an exhausted action without going negative", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, {
      type: "add-participant",
      participant: alice,
    }).state;
    state = apply(state, { type: "start-encounter" }).state;
    state = apply(state, {
      type: "spend-action",
      participantId: "alice",
      actionType: "standard",
    }).state;
    const exhausted = state;

    expect(() =>
      apply(state, {
        type: "spend-action",
        participantId: "alice",
        actionType: "standard",
      }),
    ).toThrow(/standard action/);
    expect(exhausted.actionsByParticipant.alice.standard).toBe(0);
    expect(
      exhausted.actionsByParticipant.alice.standard,
    ).toBeGreaterThanOrEqual(0);
  });

  it("converts one standard action into an additional move action", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;
    const before = state;
    const event: EncounterEvent = {
      type: "convert-action",
      participantId: "alice",
      from: "standard",
      to: "move",
    };

    const result = apply(state, event);

    expect(result).toEqual({
      changed: true,
      state: {
        ...state,
        actionsByParticipant: {
          alice: { standard: 0, move: 2, free: 1 },
          bob: { standard: 1, move: 1, free: 1 },
        },
      },
    });
    expect(before.actionsByParticipant.alice).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
    expect(event).toEqual({
      type: "convert-action",
      participantId: "alice",
      from: "standard",
      to: "move",
    });
  });

  it("allows multiple free actions without consuming the compatibility marker", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "start-encounter" }).state;

    const first = apply(state, {
      type: "spend-action",
      participantId: "alice",
      actionType: "free",
    });
    const second = apply(first.state, {
      type: "spend-action",
      participantId: "alice",
      actionType: "free",
    });

    expect(first.changed).toBe(false);
    expect(second.changed).toBe(false);
    expect(second.state).toBe(first.state);
    expect(second.state.actionsByParticipant.alice).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
  });

  it("allows a reaction outside the active turn without consuming a budget", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;
    state = apply(state, {
      type: "record-reaction-trigger",
      trigger: {
        id: "attack-1",
        kind: "targeted",
        participantId: "bob",
      },
    } as never).state;
    const before = state;
    const event = {
      type: "spend-action",
      participantId: "bob",
      actionType: "reaction",
      reactionTrigger: {
        id: "attack-1",
        kind: "targeted",
        participantId: "bob",
      },
    } as unknown as EncounterEvent;

    const result = apply(state, event);

    expect(result).toEqual({ changed: false, state: before });
    expect(result.state.actionsByParticipant).toEqual({
      alice: { standard: 1, move: 1, free: 1 },
      bob: { standard: 1, move: 1, free: 1 },
    });
    expect(event).toEqual({
      type: "spend-action",
      participantId: "bob",
      actionType: "reaction",
      reactionTrigger: {
        id: "attack-1",
        kind: "targeted",
        participantId: "bob",
      },
    });

    expect(() => apply(createEncounterState("scene-2"), event)).toThrow(
      /started/,
    );
    expect(() =>
      apply(result.state, {
        ...event,
        participantId: "missing",
      } as unknown as EncounterEvent),
    ).toThrow(/participant/);
  });

  it("requires the reaction trigger to identify its participant", () => {
    let state = createEncounterState("scene-3");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;

    expect(() =>
      apply(state, {
        type: "spend-action",
        participantId: "bob",
        actionType: "reaction",
        reactionTrigger: { id: "attack-1", kind: "attacked" } as never,
      }),
    ).toThrow("reaction trigger participant id must be a non-empty string");
  });

  it("records a reaction trigger without mutating the previous state", () => {
    let state = createEncounterState("scene-4");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;
    const trigger = {
      id: "attack-2",
      kind: "attacked",
      participantId: "bob",
    };

    const result = apply(state, {
      type: "record-reaction-trigger",
      trigger,
    } as never);

    expect(result.changed).toBe(true);
    expect(result.state.reactionTriggersById).toEqual({
      "attack-2": trigger,
    });
    expect(state.reactionTriggersById).toBeUndefined();
  });

  it("preserves a valid reaction trigger source without mutating the input", () => {
    let state = createEncounterState("scene-4-origin");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;
    const trigger = {
      id: "attack-origin-1",
      kind: "attacked",
      participantId: "bob",
      sourceParticipantId: "alice",
    };

    const result = apply(state, {
      type: "record-reaction-trigger",
      trigger,
    } as never);

    expect(result.state.reactionTriggersById).toEqual({
      "attack-origin-1": trigger,
    });
    expect(result.state.reactionTriggersById?.["attack-origin-1"]).not.toBe(
      trigger,
    );
  });

  it("rejects a reaction trigger whose source participant does not exist", () => {
    let state = createEncounterState("scene-4-missing-origin");
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;

    expect(() =>
      apply(state, {
        type: "record-reaction-trigger",
        trigger: {
          id: "attack-origin-2",
          kind: "attacked",
          participantId: "bob",
          sourceParticipantId: "missing",
        },
      } as never),
    ).toThrow("reaction trigger source participant was not found");
  });

  it("requires a non-empty source participant id when supplied", () => {
    let state = createEncounterState("scene-4-empty-origin");
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;

    expect(() =>
      apply(state, {
        type: "record-reaction-trigger",
        trigger: {
          id: "attack-origin-2-empty",
          kind: "attacked",
          participantId: "bob",
          sourceParticipantId: "  ",
        },
      } as never),
    ).toThrow(
      "reaction trigger source participant id must be a non-empty string",
    );
  });

  it("rejects a reaction with a divergent source before changing the budget", () => {
    let state = createEncounterState("scene-4-divergent-origin");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;
    state = apply(state, {
      type: "record-reaction-trigger",
      trigger: {
        id: "attack-origin-3",
        kind: "attacked",
        participantId: "bob",
        sourceParticipantId: "alice",
      },
    } as never).state;

    expect(() =>
      apply(state, {
        type: "spend-action",
        participantId: "bob",
        actionType: "reaction",
        reactionTrigger: {
          id: "attack-origin-3",
          kind: "attacked",
          participantId: "bob",
          sourceParticipantId: "another-source",
        },
      }),
    ).toThrow("reaction trigger does not match recorded event");
    expect(state.actionsByParticipant.bob).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
  });

  it("keeps a legacy reaction request compatible with a source-aware trigger", () => {
    let state = createEncounterState("scene-4-legacy-origin");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;
    state = apply(state, {
      type: "record-reaction-trigger",
      trigger: {
        id: "attack-origin-4",
        kind: "attacked",
        participantId: "bob",
        sourceParticipantId: "alice",
      },
    } as never).state;

    const result = apply(state, {
      type: "spend-action",
      participantId: "bob",
      actionType: "reaction",
      reactionTrigger: {
        id: "attack-origin-4",
        kind: "attacked",
        participantId: "bob",
      },
    });

    expect(result).toEqual({ changed: false, state });
  });

  it("rejects a duplicate reaction trigger id", () => {
    let state = createEncounterState("scene-6");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;
    const trigger = {
      id: "attack-3",
      kind: "attacked",
      participantId: "bob",
    };
    state = apply(state, {
      type: "record-reaction-trigger",
      trigger,
    } as never).state;

    expect(() =>
      apply(state, {
        type: "record-reaction-trigger",
        trigger,
      } as never),
    ).toThrow("reaction trigger id is already recorded");
  });

  it("rejects a reaction whose payload differs from the recorded event", () => {
    let state = createEncounterState("scene-7");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;
    state = apply(state, {
      type: "record-reaction-trigger",
      trigger: {
        id: "attack-4",
        kind: "attacked",
        participantId: "bob",
      },
    } as never).state;

    expect(() =>
      apply(state, {
        type: "spend-action",
        participantId: "bob",
        actionType: "reaction",
        reactionTrigger: {
          id: "attack-4",
          kind: "touched",
          participantId: "bob",
        },
      }),
    ).toThrow("reaction trigger does not match recorded event");
  });

  it("rejects a reaction without a previously recorded trigger", () => {
    let state = createEncounterState("scene-5");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;

    expect(() =>
      apply(state, {
        type: "spend-action",
        participantId: "bob",
        actionType: "reaction",
        reactionTrigger: {
          id: "unrecorded-1",
          kind: "attacked",
          participantId: "bob",
        },
      }),
    ).toThrow("reaction trigger was not recorded");
  });

  it("grants one extra standard or move action from extra effort", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;

    const standard = apply(state, {
      type: "grant-action",
      participantId: "alice",
      actionType: "standard",
      source: "extra-effort",
    });
    const move = apply(standard.state, {
      type: "grant-action",
      participantId: "alice",
      actionType: "move",
      source: "extra-effort",
    });

    expect(standard.state.actionsByParticipant.alice).toEqual({
      standard: 2,
      move: 1,
      free: 1,
    });
    expect(move.state.actionsByParticipant.alice).toEqual({
      standard: 2,
      move: 2,
      free: 1,
    });
    expect(move.state.actionsByParticipant.bob).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
  });

  it("rejects extra action grants outside the active turn or source", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;

    const event = {
      type: "grant-action",
      participantId: "alice",
      actionType: "standard",
      source: "extra-effort",
    } as const;
    expect(() => apply(state, event)).toThrow(/started/);

    state = apply(state, { type: "start-encounter" }).state;
    expect(() => apply(state, { ...event, participantId: "bob" })).toThrow(
      /active participant/,
    );
    expect(() =>
      apply(state, {
        ...event,
        source: "hero-point",
      } as unknown as EncounterEvent),
    ).toThrow(/source/);
    expect(() =>
      apply(state, {
        ...event,
        actionType: "free",
      } as unknown as EncounterEvent),
    ).toThrow(/grant type/);
  });

  it("requires the active participant and an available standard action", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;

    expect(() =>
      apply(state, {
        type: "convert-action",
        participantId: "alice",
        from: "standard",
        to: "move",
      }),
    ).toThrow(/started/);

    state = apply(state, { type: "start-encounter" }).state;
    expect(() =>
      apply(state, {
        type: "convert-action",
        participantId: "bob",
        from: "standard",
        to: "move",
      }),
    ).toThrow(/active participant/);

    state = apply(state, {
      type: "spend-action",
      participantId: "alice",
      actionType: "standard",
    }).state;
    const exhausted = state;
    expect(() =>
      apply(state, {
        type: "convert-action",
        participantId: "alice",
        from: "standard",
        to: "move",
      }),
    ).toThrow(/standard action/);
    expect(exhausted.actionsByParticipant.alice).toEqual({
      standard: 0,
      move: 1,
      free: 1,
    });
  });

  it("rejects unsupported action conversion directions", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "start-encounter" }).state;

    expect(() =>
      apply(state, {
        type: "convert-action",
        participantId: "alice",
        from: "move",
        to: "standard",
      } as unknown as EncounterEvent),
    ).toThrow(/conversion/);
  });

  it("resets only the new active participant when advancing the turn", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, {
      type: "add-participant",
      participant: alice,
    }).state;
    state = apply(state, {
      type: "add-participant",
      participant: bob,
    }).state;
    state = apply(state, { type: "start-encounter" }).state;
    state = apply(state, {
      type: "spend-action",
      participantId: "alice",
      actionType: "standard",
    }).state;
    state = apply(state, {
      type: "spend-action",
      participantId: "alice",
      actionType: "free",
    }).state;

    const bobTurn = apply(state, { type: "advance-turn" }).state;
    expect(bobTurn).toMatchObject({
      round: 1,
      activeParticipantId: "bob",
      actionsByParticipant: {
        alice: { standard: 0, move: 1, free: 1 },
        bob: { standard: 1, move: 1, free: 1 },
      },
    });

    const spentBob = apply(bobTurn, {
      type: "spend-action",
      participantId: "bob",
      actionType: "move",
    }).state;
    const aliceTurn = apply(spentBob, { type: "advance-turn" }).state;

    expect(aliceTurn).toMatchObject({
      round: 2,
      activeParticipantId: "alice",
      actionsByParticipant: {
        alice: { standard: 1, move: 1, free: 1 },
        bob: { standard: 1, move: 0, free: 1 },
      },
    });
  });

  it("keeps action budgets immutable across spending transitions", () => {
    let state = createEncounterState("scene-1");
    const participant = { ...alice };
    state = apply(state, {
      type: "add-participant",
      participant,
    }).state;
    state = apply(state, { type: "start-encounter" }).state;
    const event: EncounterEvent = {
      type: "spend-action",
      participantId: "alice",
      actionType: "standard",
    };
    const before = state;

    const result = apply(state, event);

    expect(result.state).not.toBe(before);
    expect(result.state.actionsByParticipant).not.toBe(
      before.actionsByParticipant,
    );
    expect(result.state.actionsByParticipant.alice).not.toBe(
      before.actionsByParticipant.alice,
    );
    expect(before.actionsByParticipant.alice).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
    expect(before.participants.alice).toEqual(participant);
    expect(event).toEqual({
      type: "spend-action",
      participantId: "alice",
      actionType: "standard",
    });

    const changedBudget = result.state.actionsByParticipant
      .alice as ActionBudget;
    changedBudget.standard = 99;
    expect(before.actionsByParticipant.alice.standard).toBe(1);
    expect(before.participants.alice.label).toBe("Alice");
  });

  it("supports special participant ids in action budgets", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, {
      type: "add-participant",
      participant: { ...alice, id: "__proto__", initiative: 20 },
    }).state;
    state = apply(state, { type: "start-encounter" }).state;

    expect(
      Object.prototype.hasOwnProperty.call(
        state.actionsByParticipant,
        "__proto__",
      ),
    ).toBe(true);
    expect(state.actionsByParticipant["__proto__"]).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });

    const result = apply(state, {
      type: "spend-action",
      participantId: "__proto__",
      actionType: "free",
    });
    expect(result.state.actionsByParticipant["__proto__"].free).toBe(1);
  });

  it("rejects invalid runtime spend-action payloads safely", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, {
      type: "add-participant",
      participant: alice,
    }).state;
    state = apply(state, { type: "start-encounter" }).state;

    expect(() =>
      apply(state, {
        type: "spend-action",
        participantId: null,
        actionType: "standard",
      } as unknown as EncounterEvent),
    ).toThrow(/participant id/);
    expect(() =>
      apply(state, {
        type: "spend-action",
        participantId: "alice",
        actionType: null,
      } as unknown as EncounterEvent),
    ).toThrow(/action type/);
  });

  it("rejects incomplete, extra, or invalid action budgets before advancing", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;

    expect(() =>
      apply(
        {
          ...state,
          actionsByParticipant: {
            alice: { standard: 1, move: 1, free: 1 },
            ghost: { standard: 1, move: 1, free: 1 },
          },
        },
        { type: "advance-turn" },
      ),
    ).toThrow("action budgets must match participants");

    expect(() =>
      apply(
        {
          ...state,
          actionsByParticipant: {
            alice: { standard: 1, move: 1, free: 1 },
            bob: { standard: -1, move: 1, free: 1 },
          },
        },
        { type: "advance-turn" },
      ),
    ).toThrow("action budget is invalid");
  });

  it("does not mask invalid pre-start budgets when starting", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    const inconsistent = {
      ...state,
      actionsByParticipant: {
        ghost: { standard: 1, move: 1, free: 1 },
      },
    } as EncounterState;

    expect(() => apply(inconsistent, { type: "start-encounter" })).toThrow(
      "action budgets must be empty before starting",
    );
  });

  it("consumes a full action atomically from standard and move balances", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "start-encounter" }).state;
    const before = structuredClone(state);

    const result = apply(state, {
      type: "spend-action",
      participantId: "alice",
      actionType: "full",
    });

    expect(result.changed).toBe(true);
    expect(result.state.actionsByParticipant.alice).toEqual({
      standard: 0,
      move: 0,
      free: 1,
    });
    expect(state).toEqual(before);
  });

  it("rejects a full action without changing either balance", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "start-encounter" }).state;
    state = apply(state, {
      type: "spend-action",
      participantId: "alice",
      actionType: "move",
    }).state;
    const before = structuredClone(state);

    expect(() =>
      apply(state, {
        type: "spend-action",
        participantId: "alice",
        actionType: "full",
      }),
    ).toThrow("full action requires standard and move actions");
    expect(state).toEqual(before);
  });

  it("starts a legacy pre-action state with a missing budget map", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    const legacy = {
      ...state,
      actionsByParticipant: undefined,
    } as unknown as EncounterState;

    const started = apply(legacy, { type: "start-encounter" }).state;

    expect(started.actionsByParticipant.alice).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
  });

  it("stores and clears integer-foot positions without consuming turn state", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, {
      type: "add-participant",
      participant: alice,
    }).state;
    state = apply(state, {
      type: "add-participant",
      participant: bob,
    }).state;
    state = apply(state, { type: "start-encounter" }).state;
    const before = structuredClone(state);

    const moved = apply(state, {
      type: "set-position",
      participantId: "alice",
      position: { x: 0, y: 30 },
    } as EncounterEvent);

    expect(moved.changed).toBe(true);
    expect(moved.state.participants.alice.position).toEqual({ x: 0, y: 30 });
    expect(moved.state.activeParticipantId).toBe(before.activeParticipantId);
    expect(moved.state.actionsByParticipant).toEqual(
      before.actionsByParticipant,
    );
    expect(state).toEqual(before);

    const cleared = apply(moved.state, {
      type: "set-position",
      participantId: "alice",
      position: null,
    } as EncounterEvent);

    expect(cleared.state.participants.alice).toEqual(alice);
    expect(moved.state.participants.alice.position).toEqual({ x: 0, y: 30 });
  });

  it("rejects invalid spatial positions before mutating the state", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, {
      type: "add-participant",
      participant: alice,
    }).state;
    state = apply(state, { type: "start-encounter" }).state;
    const before = structuredClone(state);

    expect(() =>
      apply(state, {
        type: "set-position",
        participantId: "alice",
        position: { x: 1.5, y: 0 },
      } as EncounterEvent),
    ).toThrow("position");
    expect(() =>
      apply(state, {
        type: "set-position",
        participantId: "missing",
        position: { x: 0, y: 0 },
      } as EncounterEvent),
    ).toThrow("participant");
    expect(state).toEqual(before);
  });

  it("stores and removes line-of-effect blockers without changing turn state", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;
    state = apply(state, {
      type: "set-position",
      participantId: "alice",
      position: { x: 0, y: 0 },
    }).state;
    const before = structuredClone(state);
    const blocker = {
      id: "wall-a",
      start: { x: 15, y: -10 },
      end: { x: 15, y: 10 },
    } as const;

    const added = apply(state, {
      type: "add-line-of-effect-blocker",
      blocker,
    });

    expect(added.changed).toBe(true);
    expect(added.state.lineOfEffectBlockers).toEqual([blocker]);
    expect(added.state.activeParticipantId).toBe(before.activeParticipantId);
    expect(added.state.actionsByParticipant).toEqual(
      before.actionsByParticipant,
    );
    expect(added.state.participants).toEqual(before.participants);
    expect(state).toEqual(before);
    expect(added.state.lineOfEffectBlockers).not.toBe(
      state.lineOfEffectBlockers,
    );

    const removed = apply(added.state, {
      type: "remove-line-of-effect-blocker",
      blockerId: "wall-a",
    });

    expect(removed.changed).toBe(true);
    expect(removed.state.lineOfEffectBlockers).toBeUndefined();
    expect(added.state.lineOfEffectBlockers).toEqual([blocker]);
  });

  it("rejects duplicate, degenerate, and unknown line-of-effect blockers", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;
    const blocker = {
      id: "wall-a",
      start: { x: 15, y: -10 },
      end: { x: 15, y: 10 },
    } as const;
    state = apply(state, {
      type: "add-line-of-effect-blocker",
      blocker,
    }).state;
    const before = structuredClone(state);

    expect(() =>
      apply(state, { type: "add-line-of-effect-blocker", blocker }),
    ).toThrow(/unique|already|duplicate/i);
    expect(() =>
      apply(state, {
        type: "add-line-of-effect-blocker",
        blocker: {
          id: "degenerate",
          start: { x: 1, y: 1 },
          end: { x: 1, y: 1 },
        },
      }),
    ).toThrow(/blocker|segment/i);
    expect(() =>
      apply(state, {
        type: "remove-line-of-effect-blocker",
        blockerId: "missing",
      }),
    ).toThrow(/blocker/i);
    expect(state).toEqual(before);
  });

  it("stores and removes explicit perception blockers without changing turn state", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;
    const before = structuredClone(state);

    const added = apply(state, {
      type: "add-perception-blocker",
      participantId: "bob",
      sense: "visual",
    } as unknown as EncounterEvent);

    expect(added.changed).toBe(true);
    expect(added.state.perceptionBlockers).toEqual([
      { participantId: "bob", sense: "visual" },
    ]);
    expect(added.state.activeParticipantId).toBe(before.activeParticipantId);
    expect(added.state.actionsByParticipant).toEqual(
      before.actionsByParticipant,
    );
    expect(state).toEqual(before);

    const removed = apply(added.state, {
      type: "remove-perception-blocker",
      participantId: "bob",
      sense: "visual",
    } as unknown as EncounterEvent);

    expect(removed.changed).toBe(true);
    expect(removed.state.perceptionBlockers).toBeUndefined();
    expect(added.state.perceptionBlockers).toEqual([
      { participantId: "bob", sense: "visual" },
    ]);
  });

  it("rejects invalid perception blockers before mutating the state", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;
    state = apply(state, {
      type: "add-perception-blocker",
      participantId: "bob",
      sense: "visual",
    } as unknown as EncounterEvent).state;
    const before = structuredClone(state);

    expect(() =>
      apply(state, {
        type: "add-perception-blocker",
        participantId: "bob",
        sense: "visual",
      } as unknown as EncounterEvent),
    ).toThrow(/unique|duplicate/i);
    expect(() =>
      apply(state, {
        type: "add-perception-blocker",
        participantId: "bob",
        sense: " ",
      } as unknown as EncounterEvent),
    ).toThrow(/sense|sentido/i);
    expect(() =>
      apply(state, {
        type: "add-perception-blocker",
        participantId: "missing",
        sense: "auditory",
      } as unknown as EncounterEvent),
    ).toThrow(/participant/i);
    expect(() =>
      apply(state, {
        type: "remove-perception-blocker",
        participantId: "bob",
        sense: "auditory",
      } as unknown as EncounterEvent),
    ).toThrow(/perception|blocker|sentido/i);
    expect(state).toEqual(before);
  });

  it("persists and consumes the optional versioned Cloud schedule without changing legacy fields", () => {
    let state = createEncounterState("scene-1");
    state = apply(state, { type: "add-participant", participant: alice }).state;
    state = apply(state, { type: "add-participant", participant: bob }).state;
    state = apply(state, { type: "start-encounter" }).state;
    const schedule: CloudAreaScheduleState = { version: 1, pending: [] };

    const replaced = apply(state, {
      type: "replace-cloud-area-schedule",
      schedule,
    });
    expect(replaced.changed).toBe(true);
    expect(replaced.state.cloudAreaSchedule).toEqual(schedule);

    const consumed = apply(replaced.state, {
      type: "consume-cloud-area-schedules",
      dueTurnKey: "2:bob",
    });
    expect(consumed.changed).toBe(false);
    expect(consumed.state.cloudAreaSchedule).toEqual(schedule);
    expect(consumed.state.actionsByParticipant).toEqual(
      replaced.state.actionsByParticipant,
    );
  });

  it("Power Attack posture survives other turns and expires at the owner's next turn", () => {
    const started = createStartedEncounterForSchedule();
    const actorId = started.activeParticipantId;
    if (!actorId) throw new Error("encounter actor is missing");
    const participant = started.participants[actorId];
    if (!participant) throw new Error("encounter participant is missing");
    const withPosture = {
      ...started,
      participants: {
        ...started.participants,
        [actorId]: {
          ...participant,
          powerAttackManeuver: { penalty: 2 },
        },
      },
    } as unknown as EncounterState;
    const readPosture = (state: EncounterState) =>
      (
        state.participants[actorId] as
          | (EncounterParticipant & {
              powerAttackManeuver?: { penalty: number };
            })
          | undefined
      )?.powerAttackManeuver;

    const otherParticipantTurn = apply(withPosture, { type: "advance-turn" });
    expect(otherParticipantTurn.state.activeParticipantId).not.toBe(actorId);
    expect(readPosture(otherParticipantTurn.state)).toEqual({ penalty: 2 });

    const ownersNextTurn = apply(otherParticipantTurn.state, {
      type: "advance-turn",
    });
    expect(ownersNextTurn.state.activeParticipantId).toBe(actorId);
    expect(readPosture(ownersNextTurn.state)).toBeUndefined();
  });
});
