import { describe, expect, it } from "vitest";

import { applyEncounterEvent, createEncounterState } from "./encounter-state";
import {
  appendEncounterEventRecord,
  classifyEncounterEventRecordWrite,
  createEncounterEventRecord,
  createEncounterEventJournal,
  parseEncounterEventJournal,
  replayEncounterEventJournal,
  serializeEncounterEventJournal,
  type EncounterEventRecord,
} from "./encounter-event-journal";
import type { EncounterEvent, EncounterParticipant } from "./types";
import type { Power } from "../../powers";
import { createHomingAttackSchedule } from "../../power-uses/domain/homing-attack-schedule";
import { createHomingMultiTargetDamageSchedule } from "../../power-uses/domain/homing-multi-target-damage-schedule";
import { createHomingMultiTargetAfflictionSchedule } from "../../power-uses/domain/homing-multi-target-affliction-schedule";
import { createHomingMultiTargetWeakenSchedule } from "../../power-uses/domain/homing-multi-target-weaken-schedule";
import { createHomingMultiTargetScheduleState } from "../../power-uses/domain/homing-multi-target-schedule";
import { createProgressivePowerWeakenSchedule } from "../../power-uses/domain/progressive-weaken-schedule";
import { createPowerConcentrationAffliction } from "../../power-uses/domain/execute-concentration-power-affliction";
import { getPowerConcentrationAfflictionIdentity } from "../../power-uses/domain/concentration-affliction-ledger";

const alice: EncounterParticipant = {
  id: "alice",
  label: "Alice",
  initiative: 12,
  tiebreaker: 2,
};

const bob: EncounterParticipant = {
  id: "bob",
  label: "Bob",
  initiative: 10,
  tiebreaker: 1,
};

const power: Power = {
  id: "progressive-weaken",
  name: "Dreno",
  effects: [],
  rank: 5,
  descriptors: [],
  modifiers: [],
};

const progressiveSchedule = createProgressivePowerWeakenSchedule(
  {
    power,
    actorId: "bob",
    targetId: "alice",
    effectId: "enfraquecer",
    traitId: "forca",
    resistanceModifiers: [],
  },
  "1:bob",
  "1:alice",
);

const concentrationPower: Power = {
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

function startedEncounter(): ReturnType<typeof createEncounterState> {
  let state = createEncounterState("scene-1");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: alice,
  }).state;
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: bob,
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

const concentrationAffliction = createPowerConcentrationAffliction(
  startedEncounter(),
  {
    actorId: "alice",
    targetId: "bob",
    power: concentrationPower,
    effectId: "aflicao",
    effectRank: 5,
    conditionInstanceIdPrefix: "concentration-affliction:1",
    resistanceModifiers: [],
  },
  "1:alice",
);

const homingPower: Power = {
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
};

const homingSchedule = createHomingAttackSchedule({
  use: {
    power: homingPower,
    actorId: "bob",
    targetId: "alice",
    rule: { effectId: "rajada", actionType: "standard" },
    modifiers: [],
    targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
  },
  attemptsRemaining: 1,
  nextTurnKey: "1:bob",
});

const homingMultiTargetDamageSchedule = createHomingMultiTargetDamageSchedule(
  {
    uses: [
      {
        use: {
          use: {
            power: {
              id: "homing-damage-power",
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
            },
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
  },
  "alice",
);

const homingMultiTargetAfflictionSchedule =
  createHomingMultiTargetAfflictionSchedule(
    {
      uses: ["alice", "cara"].map((targetId) => ({
        use: {
          use: {
            power: {
              id: "homing-affliction-power",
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
            },
            actorId: "bob",
            targetId,
            rule: { effectId: "aflicao", actionType: "standard" },
            modifiers: [],
            targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
          },
          resistanceModifiers: [],
          conditionInstanceIdPrefix: `journal-${targetId}`,
        },
      })),
      attemptsRemaining: 1,
      nextTurnKey: "1:bob",
    },
    "alice",
  );

const homingMultiTargetWeakenSchedule = createHomingMultiTargetWeakenSchedule(
  {
    uses: ["alice", "cara"].map((targetId, index) => ({
      use: {
        use: {
          power: {
            id: "homing-weaken-power",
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
          },
          actorId: "bob",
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
    nextTurnKey: "1:bob",
  },
  "alice",
);

function record(
  eventId: string,
  revision: number,
  event: EncounterEvent,
): EncounterEventRecord {
  return {
    eventId,
    revision,
    recordedAt: 1_000 + revision,
    source: "test",
    event,
  };
}

function startedEncounterEvents(): readonly EncounterEvent[] {
  return [
    { type: "add-participant", participant: alice },
    { type: "add-participant", participant: bob },
    { type: "start-encounter" },
    {
      type: "enqueue-progressive-weaken-schedules",
      schedules: [progressiveSchedule],
    },
  ];
}

function applyEvents(events: readonly EncounterEvent[]) {
  return events.reduce(
    (state, event) => applyEncounterEvent(state, event).state,
    createEncounterState("scene-1"),
  );
}

describe("encounter event journal", () => {
  it("cria um record com metadados do caller e cópia defensiva do evento", () => {
    const event: EncounterEvent = {
      type: "add-participant",
      participant: alice,
    };

    const record = createEncounterEventRecord(event, {
      eventId: "event-1",
      revision: 7,
      recordedAt: 2_000,
      source: "encounter-worker",
    });

    expect(record).toEqual({
      eventId: "event-1",
      revision: 7,
      recordedAt: 2_000,
      source: "encounter-worker",
      event,
    });
    expect(record.event).not.toBe(event);
    expect(
      (record.event as Extract<EncounterEvent, { type: "add-participant" }>)
        .participant,
    ).not.toBe(alice);

    expect(() =>
      createEncounterEventRecord(event, {
        eventId: " ",
        revision: 7,
        recordedAt: 2_000,
        source: "encounter-worker",
      }),
    ).toThrow("encounter event record id must be a non-empty string");
  });

  it("serializa e reproduz o ledger de Aflição com Concentração", () => {
    const events: readonly EncounterEvent[] = [
      { type: "add-participant", participant: alice },
      { type: "add-participant", participant: bob },
      { type: "start-encounter" },
      {
        type: "enqueue-concentration-afflictions",
        concentrations: [concentrationAffliction],
      },
      {
        type: "remove-concentration-affliction",
        concentrationId: getPowerConcentrationAfflictionIdentity(
          concentrationAffliction,
        ),
      },
    ];
    const journal = createEncounterEventJournal(
      events.map((event, index) =>
        record(`concentration-affliction-${index + 1}`, index + 1, event),
      ),
    );

    const serialized = serializeEncounterEventJournal(journal);
    const parsed = parseEncounterEventJournal(serialized);
    const replayed = replayEncounterEventJournal(
      parsed,
      createEncounterState("scene-1"),
    );

    expect(parsed.records.at(-1)?.event).toEqual(events.at(-1));
    expect(replayed).toEqual(applyEvents(events));
    expect(replayed.concentrationAfflictions).toEqual([]);
  });

  it("ordena, serializa e reproduz uma agenda progressiva sem perdê-la", () => {
    const events = startedEncounterEvents();
    const journal = createEncounterEventJournal([
      record("schedule", 4, events[3]),
      record("start", 3, events[2]),
      record("bob", 2, events[1]),
      record("alice", 1, events[0]),
    ]);

    const parsed = parseEncounterEventJournal(
      serializeEncounterEventJournal(journal),
    );
    const replayed = replayEncounterEventJournal(
      parsed,
      createEncounterState("scene-1"),
    );

    expect(parsed.records.map(({ revision }) => revision)).toEqual([
      1, 2, 3, 4,
    ]);
    expect(replayed).toEqual(applyEvents(events));
    expect(replayed.progressiveWeakenSchedule?.pending).toEqual([
      progressiveSchedule,
    ]);
  });

  it("serializa e reproduz uma fila Homing sem perder a tentativa", () => {
    const events: readonly EncounterEvent[] = [
      { type: "add-participant", participant: alice },
      { type: "add-participant", participant: bob },
      { type: "start-encounter" },
      {
        type: "enqueue-homing-attack-schedules",
        schedules: [homingSchedule],
      },
    ];
    const journal = createEncounterEventJournal(
      events.map((event, index) =>
        record(`homing-${index + 1}`, index + 1, event),
      ),
    );

    const replayed = replayEncounterEventJournal(
      parseEncounterEventJournal(serializeEncounterEventJournal(journal)),
      createEncounterState("scene-1"),
    );

    expect(replayed).toEqual(applyEvents(events));
    expect(replayed.homingAttackSchedule?.pending).toEqual([homingSchedule]);
  });

  it("serializa e reproduz a quebra observada de um lock Homing", () => {
    const events: readonly EncounterEvent[] = [
      { type: "add-participant", participant: alice },
      { type: "add-participant", participant: bob },
      { type: "start-encounter" },
      {
        type: "enqueue-homing-attack-schedules",
        schedules: [homingSchedule],
      },
      {
        type: "break-homing-locks",
        observation: {
          reason: "countered",
          occurrences: [
            {
              kind: "single",
              scheduleId: homingSchedule.id,
              occurrenceId: homingSchedule.occurrenceId,
            },
          ],
        },
      },
    ];
    const journal = createEncounterEventJournal(
      events.map((event, index) =>
        record(`homing-break-${index + 1}`, index + 1, event),
      ),
    );

    const serialized = serializeEncounterEventJournal(journal);
    const parsed = parseEncounterEventJournal(serialized);
    const replayed = replayEncounterEventJournal(
      parsed,
      createEncounterState("scene-1"),
    );

    expect(parsed.records.at(-1)?.event).toEqual(events.at(-1));
    expect(replayed).toEqual(applyEvents(events));
    expect(replayed.homingAttackSchedule?.pending).toEqual([]);
  });

  it("serializa e reproduz a quebra Homing multi-alvo no grupo exato", () => {
    const groupedSchedule = createHomingMultiTargetDamageSchedule(
      homingMultiTargetDamageSchedule.request,
      homingMultiTargetDamageSchedule.targetId,
      homingMultiTargetDamageSchedule.id,
      homingMultiTargetDamageSchedule.occurrenceId,
      "group-a",
    );
    const events: readonly EncounterEvent[] = [
      { type: "add-participant", participant: alice },
      { type: "add-participant", participant: bob },
      { type: "start-encounter" },
      {
        type: "enqueue-homing-multi-target-damage-schedules",
        schedules: [groupedSchedule],
      },
      {
        type: "break-homing-locks",
        observation: {
          reason: "different-target",
          occurrences: [
            {
              kind: "damage",
              scheduleId: groupedSchedule.id,
              occurrenceId: groupedSchedule.occurrenceId,
              groupId: "group-a",
            },
          ],
        },
      },
    ];
    const journal = createEncounterEventJournal(
      events.map((event, index) =>
        record(`homing-group-break-${index + 1}`, index + 1, event),
      ),
    );

    const serialized = serializeEncounterEventJournal(journal);
    const parsed = parseEncounterEventJournal(serialized);
    const replayed = replayEncounterEventJournal(
      parsed,
      createEncounterState("scene-1"),
    );

    expect(parsed.records.at(-1)?.event).toEqual(events.at(-1));
    expect(replayed).toEqual(applyEvents(events));
    expect(replayed.homingMultiTargetDamageSchedule?.pending).toEqual([]);
  });

  it("serializa e reproduz o alvo selecionado de Homing + Dano multi-alvo", () => {
    const events: readonly EncounterEvent[] = [
      { type: "add-participant", participant: alice },
      { type: "add-participant", participant: bob },
      { type: "start-encounter" },
      {
        type: "enqueue-homing-multi-target-damage-schedules",
        schedules: [homingMultiTargetDamageSchedule],
      },
    ];
    const journal = createEncounterEventJournal(
      events.map((event, index) =>
        record(`homing-damage-${index + 1}`, index + 1, event),
      ),
    );

    const replayed = replayEncounterEventJournal(
      parseEncounterEventJournal(serializeEncounterEventJournal(journal)),
      createEncounterState("scene-1"),
    );

    expect(replayed).toEqual(applyEvents(events));
    expect(replayed.homingMultiTargetDamageSchedule?.pending).toEqual([
      homingMultiTargetDamageSchedule,
    ]);
  });

  it("serializa e reproduz o alvo selecionado de Homing + Aflição multi-alvo", () => {
    const events: readonly EncounterEvent[] = [
      { type: "add-participant", participant: alice },
      { type: "add-participant", participant: bob },
      {
        type: "add-participant",
        participant: { ...alice, id: "cara", label: "Cara" },
      },
      { type: "start-encounter" },
      {
        type: "enqueue-homing-multi-target-affliction-schedules",
        schedules: [homingMultiTargetAfflictionSchedule],
      },
    ];
    const journal = createEncounterEventJournal(
      events.map((event, index) =>
        record(`homing-affliction-${index + 1}`, index + 1, event),
      ),
    );

    const replayed = replayEncounterEventJournal(
      parseEncounterEventJournal(serializeEncounterEventJournal(journal)),
      createEncounterState("scene-1"),
    );

    expect(replayed).toEqual(applyEvents(events));
    expect(replayed.homingMultiTargetAfflictionSchedule?.pending).toEqual([
      homingMultiTargetAfflictionSchedule,
    ]);
  });

  it("serializa e reproduz o alvo selecionado de Homing + Enfraquecer multi-alvo", () => {
    const events: readonly EncounterEvent[] = [
      { type: "add-participant", participant: alice },
      { type: "add-participant", participant: bob },
      { type: "start-encounter" },
      {
        type: "enqueue-homing-multi-target-weaken-schedules",
        schedules: [homingMultiTargetWeakenSchedule],
      },
    ];
    const journal = createEncounterEventJournal(
      events.map((event, index) =>
        record(`homing-weaken-${index + 1}`, index + 1, event),
      ),
    );

    const replayed = replayEncounterEventJournal(
      parseEncounterEventJournal(serializeEncounterEventJournal(journal)),
      createEncounterState("scene-1"),
    );

    expect(replayed).toEqual(applyEvents(events));
    expect(replayed.homingMultiTargetWeakenSchedule?.pending).toEqual([
      homingMultiTargetWeakenSchedule,
    ]);
  });

  it("serializa e reproduz a união versionada nos estados especializados", () => {
    const schedule = createHomingMultiTargetScheduleState({
      damage: { pending: [homingMultiTargetDamageSchedule] },
      affliction: { pending: [homingMultiTargetAfflictionSchedule] },
      weaken: { pending: [homingMultiTargetWeakenSchedule] },
    });
    const events: readonly EncounterEvent[] = [
      { type: "add-participant", participant: alice },
      { type: "add-participant", participant: bob },
      {
        type: "add-participant",
        participant: { ...alice, id: "cara", label: "Cara" },
      },
      { type: "start-encounter" },
      { type: "replace-homing-multi-target-schedule", schedule },
    ];
    const journal = createEncounterEventJournal(
      events.map((event, index) =>
        record(`homing-union-${index + 1}`, index + 1, event),
      ),
    );

    const replayed = replayEncounterEventJournal(
      parseEncounterEventJournal(serializeEncounterEventJournal(journal)),
      createEncounterState("scene-1"),
    );

    expect(replayed).toEqual(applyEvents(events));
    expect(replayed.homingMultiTargetDamageSchedule?.pending).toEqual([
      homingMultiTargetDamageSchedule,
    ]);
    expect(replayed.homingMultiTargetAfflictionSchedule?.pending).toEqual([
      homingMultiTargetAfflictionSchedule,
    ]);
    expect(replayed.homingMultiTargetWeakenSchedule?.pending).toEqual([
      homingMultiTargetWeakenSchedule,
    ]);
  });

  it("mantém o journal imutável ao clonar registros e ao anexar eventos", () => {
    const first = record("alice", 1, {
      type: "add-participant",
      participant: structuredClone(alice),
    });
    const journal = createEncounterEventJournal([first]);
    const appended = appendEncounterEventRecord(
      journal,
      record("bob", 2, { type: "add-participant", participant: bob }),
    );

    if (first.event.type !== "add-participant") {
      throw new Error("test fixture must add a participant");
    }
    first.event.participant.label = "mutated";

    expect(journal.records).toHaveLength(1);
    expect(journal.records[0].event).toEqual({
      type: "add-participant",
      participant: alice,
    });
    expect(appended.records).toHaveLength(2);
    expect(() =>
      appendEncounterEventRecord(
        appended,
        structuredClone(appended.records[1]),
      ),
    ).toThrow("encounter event record already exists");
  });

  it("rejeita ids e revisões duplicados antes do replay", () => {
    const aliceRecord = record("alice", 1, {
      type: "add-participant",
      participant: alice,
    });
    const bobRecord = record("bob", 2, {
      type: "add-participant",
      participant: bob,
    });

    expect(() =>
      createEncounterEventJournal([
        aliceRecord,
        { ...bobRecord, eventId: aliceRecord.eventId },
      ]),
    ).toThrow("encounter event id is duplicated");
    expect(() =>
      createEncounterEventJournal([
        aliceRecord,
        { ...bobRecord, revision: aliceRecord.revision },
      ]),
    ).toThrow("encounter event revision is duplicated");
  });

  it("classifica append, retry equivalente e retry conflitante", () => {
    const eventRecord = record("alice", 1, {
      type: "add-participant",
      participant: alice,
    });

    expect(classifyEncounterEventRecordWrite(undefined, eventRecord)).toBe(
      "append",
    );
    expect(
      classifyEncounterEventRecordWrite(
        eventRecord,
        structuredClone(eventRecord),
      ),
    ).toBe("duplicate");
    expect(
      classifyEncounterEventRecordWrite(eventRecord, {
        ...eventRecord,
        source: "other-adapter",
      }),
    ).toBe("conflict");
    expect(() =>
      classifyEncounterEventRecordWrite(
        { ...eventRecord, eventId: "different" },
        eventRecord,
      ),
    ).toThrow("encounter event record ids must match");
  });

  it("rejeita JSON inválido e versões de journal não suportadas", () => {
    expect(() => parseEncounterEventJournal("not-json")).toThrow(
      "encounter event journal JSON is invalid",
    );
    expect(() =>
      parseEncounterEventJournal(JSON.stringify({ version: 2, records: [] })),
    ).toThrow("encounter event journal version is unsupported");
  });

  it("não muta o estado inicial durante o replay", () => {
    const initialState = createEncounterState("scene-1");
    const before = structuredClone(initialState);

    replayEncounterEventJournal(
      createEncounterEventJournal([
        record("alice", 1, {
          type: "add-participant",
          participant: alice,
        }),
      ]),
      initialState,
    );

    expect(initialState).toEqual(before);
  });
});
