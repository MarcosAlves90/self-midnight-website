import { describe, expect, it } from "vitest";

import type { ModifierInstance, Power } from "../../powers";
import type { SecondaryDamageResistanceRequest } from "./execute-power-attack-damage-resistance";
import type { SecondaryWeakenRequest } from "./execute-secondary-power-attack-weaken";
import {
  consumeSecondaryEffectSchedules,
  createSecondaryEffectSchedule,
  enqueueSecondaryEffectSchedules,
  type SecondaryEffectScheduleState,
} from "./secondary-effect-schedule";

const power: Power = {
  id: "secondary-schedule-power",
  name: "Efeito agendado",
  effects: [
    {
      id: "dano",
      name: "Dano",
      baseCost: 1,
      description: "Dano",
      category: "ataque",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
  ],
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
        description: "Repete o efeito.",
      },
    } satisfies ModifierInstance,
  ],
};

function damageRequest(
  overrides: Partial<SecondaryDamageResistanceRequest> = {},
): SecondaryDamageResistanceRequest {
  return {
    use: {
      power,
      actorId: "alice",
      targetId: "bob",
      rule: { effectId: "dano", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
    },
    resistanceModifiers: [],
    initialTurnKey: "1:alice",
    ...overrides,
  };
}

function weakenRequest(
  overrides: Partial<SecondaryWeakenRequest> = {},
): SecondaryWeakenRequest {
  return {
    use: {
      ...damageRequest().use,
      rule: { effectId: "enfraquecer", actionType: "standard" },
    },
    traitId: "forca",
    resistanceModifiers: [],
    initialTurnKey: "1:alice",
    ...overrides,
  };
}

describe("secondary effect schedule", () => {
  it("derives an occurrence and keeps consecutive rounds for the same source", () => {
    const first = createSecondaryEffectSchedule("damage", damageRequest());
    const replacement = createSecondaryEffectSchedule(
      "damage",
      damageRequest({ initialTurnKey: "2:alice" }),
    );
    const otherTarget = createSecondaryEffectSchedule(
      "weaken",
      weakenRequest({
        use: { ...weakenRequest().use, targetId: "carol" },
      }),
    );
    const empty: SecondaryEffectScheduleState = { pending: [] };

    expect(first.dueTurnKey).toBe("2:alice");
    expect(first.id).toBe("damage:secondary-schedule-power:dano:alice:bob");
    expect(first.occurrenceId).toBe(
      "damage:secondary-schedule-power:dano:alice:bob@1:alice",
    );

    const queued = enqueueSecondaryEffectSchedules(empty, [
      first,
      first,
      replacement,
      otherTarget,
    ]);
    expect(queued.pending).toHaveLength(3);
    expect(queued.pending).toEqual([first, replacement, otherTarget]);
  });

  it("consumes the earlier occurrence and leaves the postponed occurrence pending", () => {
    const first = createSecondaryEffectSchedule(
      "damage",
      damageRequest({ initialTurnKey: "1:alice" }),
    );
    const postponed = createSecondaryEffectSchedule(
      "damage",
      damageRequest({ initialTurnKey: "2:alice" }),
    );
    const queued = enqueueSecondaryEffectSchedules({ pending: [] }, [
      first,
      postponed,
    ]);

    const roundTwo = consumeSecondaryEffectSchedules(queued, "2:alice");
    expect(roundTwo.due).toEqual([first]);
    expect(roundTwo.state.pending).toEqual([postponed]);

    const roundThree = consumeSecondaryEffectSchedules(
      roundTwo.state,
      "3:alice",
    );
    expect(roundThree.due).toEqual([postponed]);
    expect(roundThree.state.pending).toEqual([]);
  });

  it("deduplicates a legacy occurrence against its versioned equivalent", () => {
    const current = createSecondaryEffectSchedule("damage", damageRequest());
    const legacy = { ...current };
    delete legacy.occurrenceId;

    const queued = enqueueSecondaryEffectSchedules({ pending: [legacy] }, [
      current,
    ]);

    expect(queued.pending).toEqual([current]);
  });

  it("consumes only the exact due turn and is idempotent after removal", () => {
    const queued = enqueueSecondaryEffectSchedules({ pending: [] }, [
      createSecondaryEffectSchedule("damage", damageRequest()),
    ]);

    const early = consumeSecondaryEffectSchedules(queued, "1:alice");
    expect(early.due).toEqual([]);
    expect(early.state).toEqual(queued);

    const due = consumeSecondaryEffectSchedules(queued, "2:alice");
    expect(due.due).toHaveLength(1);
    expect(due.state.pending).toEqual([]);

    const repeated = consumeSecondaryEffectSchedules(due.state, "2:alice");
    expect(repeated.due).toEqual([]);
    expect(repeated.state).toBe(due.state);
  });
});
