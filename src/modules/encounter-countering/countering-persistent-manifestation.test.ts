import { createConcentrationWeakenRecord } from "@/modules/power-uses/domain/concentration-weaken-ledger";
import { expect, it } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import {
  createSecondaryEffectSchedule,
  createPowerConcentrationAffliction,
} from "@/modules/power-uses";
import type { Power } from "@/modules/powers";
import {
  endPersistentCounteringManifestation,
  findPersistentCounteringManifestation,
  listPersistentCounteringManifestations,
} from "./countering-persistent-manifestation";

const power: Power = {
  id: "fogo",
  name: "Fogo",
  rank: 5,
  descriptors: ["calor"],
  modifiers: [],
  effects: [
    {
      id: "dano",
      name: "Dano",
      baseCost: 1,
      description: "",
      category: "ataque",
      action: "padrao",
      range: "distancia",
      duration: "instantaneo",
    },
  ],
};
function setup() {
  let state = createEncounterState("museum");
  for (const [index, id] of ["owner", "subject", "other"].entries()) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label: id, initiative: 10 - index },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}
function pulse(targetId: string, round = 1) {
  return createSecondaryEffectSchedule("damage", {
    use: {
      power,
      actorId: "owner",
      targetId,
      rule: { effectId: "dano", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
    },
    resistanceModifiers: [],
    initialTurnKey: `${round}:owner`,
    damageRank: 7,
  });
}
function queue(schedule: ReturnType<typeof pulse>[]) {
  return applyEncounterEvent(setup(), {
    type: "enqueue-secondary-effect-schedules",
    schedules: schedule,
  }).state;
}

it("identifies original actor, target and effective rank and removes only that still-pending pulse", () => {
  const state = queue([pulse("subject"), pulse("other")]);
  const listed = listPersistentCounteringManifestations(state);
  const match = listed.find(
    ({ reference }) => reference.subjectId === "subject",
  )!;
  expect(match).toMatchObject({
    rank: 7,
    descriptors: ["calor"],
    reference: { participantId: "owner", powerId: "fogo", effectId: "dano" },
  });
  expect(
    findPersistentCounteringManifestation(state, {
      ...match.reference,
      participantId: "other",
    }),
  ).toBeUndefined();
  expect(
    findPersistentCounteringManifestation(state, {
      ...match.reference,
      subjectId: "other",
    }),
  ).toBeUndefined();
  const after = endPersistentCounteringManifestation(
    state,
    match.reference,
    match.binding,
  );
  expect(
    after.secondaryEffectSchedule?.pending.map(
      ({ request }) => request.use.targetId,
    ),
  ).toEqual(["other"]);
  expect(state.secondaryEffectSchedule?.pending).toHaveLength(2);
  expect(() =>
    endPersistentCounteringManifestation(after, match.reference, match.binding),
  ).toThrow(/mudou|existir/);
  expect(power).toMatchObject({ id: "fogo", rank: 5, descriptors: ["calor"] });
});

it("does not treat a newer pulse as a continuation of authorizing an expired occurrence", () => {
  const prior = listPersistentCounteringManifestations(
    queue([pulse("subject")]),
  )[0]!;
  const updated = queue([pulse("subject", 2)]);
  expect(() =>
    endPersistentCounteringManifestation(
      updated,
      prior.reference,
      prior.binding,
    ),
  ).toThrow(/mudou|existir/);
  const now = listPersistentCounteringManifestations(updated)[0]!;
  expect(now.reference.occurrenceId).not.toBe(prior.reference.occurrenceId);
  expect(() =>
    endPersistentCounteringManifestation(updated, now.reference, prior.binding),
  ).toThrow(/mudou|existir/);
});

it("ends a concentration from its exact origin without ending a second cast on that subject", () => {
  const state = setup();
  const concentrationPower: Power = {
    ...power,
    id: "ligacao",
    effects: [{ ...power.effects[0]!, id: "aflicao", name: "Aflição" }],
    modifiers: [
      {
        id: "concentration-1",
        modifierId: "concentracao-aflicao",
        modifier: {
          id: "concentracao-aflicao",
          name: "Concentração",
          type: "extra",
          costPerRank: 1,
          description: "",
        },
        options: { rank: 1 },
      },
    ],
  };
  const [first, second] = ["first-cast", "second-cast"].map(
    (conditionInstanceIdPrefix) =>
      createPowerConcentrationAffliction(
        state,
        {
          actorId: "owner",
          targetId: "subject",
          power: concentrationPower,
          effectId: "aflicao",
          effectRank: 6,
          conditionInstanceIdPrefix,
          resistanceModifiers: [],
        },
        "1:owner",
      ),
  );
  const active = applyEncounterEvent(state, {
    type: "enqueue-concentration-afflictions",
    concentrations: [first!, second!],
  }).state;
  const match = listPersistentCounteringManifestations(active)[0]!;
  expect(match).toMatchObject({
    rank: 6,
    reference: { kind: "concentration-affliction", powerId: "ligacao" },
  });
  const next = endPersistentCounteringManifestation(
    active,
    match.reference,
    match.binding,
  );
  expect(next.concentrationAfflictions).toEqual([second]);
});

it("separates Affliction and Weaken secondary pulses even when they have the same target", () => {
  const base = pulse("subject").request;
  const secondaryPower = (effectId: string): Power => ({
    ...power,
    id: effectId,
    effects: [{ ...power.effects[0]!, id: effectId, name: effectId }],
  });
  const affliction = createSecondaryEffectSchedule("affliction", {
    use: {
      ...base.use,
      power: secondaryPower("aflicao"),
      rule: { ...base.use.rule, effectId: "aflicao" },
    },
    resistanceModifiers: [],
    initialTurnKey: base.initialTurnKey,
    effectRank: 6,
    save: "fortitude",
    stages: [],
    conditionInstanceIdPrefix: "exact-affliction",
  });
  const weaken = createSecondaryEffectSchedule("weaken", {
    use: {
      ...base.use,
      power: secondaryPower("enfraquecer"),
      rule: { ...base.use.rule, effectId: "enfraquecer" },
    },
    resistanceModifiers: [],
    initialTurnKey: base.initialTurnKey,
    effectRank: 8,
    traitId: "FOR",
  });
  const before = applyEncounterEvent(setup(), {
    type: "enqueue-secondary-effect-schedules",
    schedules: [affliction, weaken],
  }).state;
  const listed = listPersistentCounteringManifestations(before);
  expect(listed.map(({ rank }) => rank)).toEqual([6, 8]);
  const selected = listed[1]!;
  const result = endPersistentCounteringManifestation(
    before,
    selected.reference,
    selected.binding,
  );
  expect(result.secondaryEffectSchedule?.pending).toEqual([affliction]);
});

it("ends only the identified Concentration Weaken maintenance, keyed by its actual trait and occurrence", () => {
  const source: Power = {
    ...power,
    id: "weaken",
    effects: [{ ...power.effects[0]!, id: "enfraquecer", name: "Enfraquecer" }],
  };
  const start = setup();
  const records = ["FOR", "DES"].map((traitId) =>
    createConcentrationWeakenRecord(start.id, start.round, {
      power: source,
      actorId: "owner",
      targetId: "subject",
      effectId: "enfraquecer",
      traitId,
      resistanceModifiers: [],
      confirmedHitRank: 7,
    }),
  );
  const before = records.reduce(
    (state, concentration) =>
      applyEncounterEvent(state, {
        type: "upsert-concentration-weaken",
        concentration,
      }).state,
    start,
  );
  const found = listPersistentCounteringManifestations(before)[0]!;
  expect(found).toMatchObject({
    rank: 7,
    reference: { kind: "concentration-weaken", occurrenceId: records[0]!.id },
  });
  expect(
    endPersistentCounteringManifestation(before, found.reference, found.binding)
      .concentrationWeakens,
  ).toEqual([records[1]]);
});
