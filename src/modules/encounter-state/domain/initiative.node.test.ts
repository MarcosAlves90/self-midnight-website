import assert from "node:assert/strict";
import { test } from "vitest";

import {
  calculateInitiativeModifier,
  compareInitiativeParticipants,
  resolveInitiativeCheck,
  resolveInitiativeTies,
  startEncounterWithInitiative,
  type InitiativeOrderedParticipant,
} from "./initiative";

test("initiative modifier uses Agility and +4 per Improved Initiative rank", () => {
  assert.equal(
    calculateInitiativeModifier({
      agility: 3,
      improvedInitiativeRanks: 2,
    }),
    11,
  );
  assert.equal(
    calculateInitiativeModifier({
      agility: -1,
      improvedInitiativeRanks: 1,
      powerModifier: 2,
    }),
    5,
  );
  assert.throws(
    () =>
      calculateInitiativeModifier({
        agility: 1.5,
        improvedInitiativeRanks: 1,
      }),
    /Agility/i,
  );
  assert.throws(
    () =>
      calculateInitiativeModifier({
        agility: 1,
        improvedInitiativeRanks: -1,
      }),
    /Improved Initiative/i,
  );
});

test("initiative check records d20, modifier, total, and static tie-break traits", () => {
  const resolved = resolveInitiativeCheck(
    {
      id: "hero",
      agility: 4,
      dodge: 8,
      awareness: 2,
      improvedInitiativeRanks: 1,
    },
    () => 13,
  );

  assert.deepEqual(resolved, {
    id: "hero",
    roll: 13,
    modifier: 8,
    initiative: 21,
    initiativeTieBreak: {
      dodge: 8,
      agility: 4,
      awareness: 2,
      rolls: [],
    },
  });

  assert.throws(
    () =>
      resolveInitiativeCheck(
        {
          id: "hero",
          agility: 0,
          dodge: 0,
          awareness: 0,
          improvedInitiativeRanks: 0,
        },
        () => 21,
      ),
    /d20/i,
  );
});

test("initiative comparator follows total, Dodge, Agility, Awareness, then tie rolls", () => {
  const participant = (
    id: string,
    initiative: number,
    dodge: number,
    agility: number,
    awareness: number,
    rolls: number[] = [],
  ): InitiativeOrderedParticipant => ({
    id,
    initiative,
    initiativeTieBreak: { dodge, agility, awareness, rolls },
  });

  assert.ok(
    compareInitiativeParticipants(
      participant("higher-total", 20, 0, 0, 0),
      participant("lower-total", 19, 20, 20, 20),
    ) < 0,
  );
  assert.ok(
    compareInitiativeParticipants(
      participant("higher-dodge", 20, 9, 1, 1),
      participant("lower-dodge", 20, 8, 20, 20),
    ) < 0,
  );
  assert.ok(
    compareInitiativeParticipants(
      participant("higher-agility", 20, 8, 5, 1),
      participant("lower-agility", 20, 8, 4, 20),
    ) < 0,
  );
  assert.ok(
    compareInitiativeParticipants(
      participant("higher-awareness", 20, 8, 4, 7),
      participant("lower-awareness", 20, 8, 4, 6),
    ) < 0,
  );
  assert.ok(
    compareInitiativeParticipants(
      participant("higher-tie-roll", 20, 8, 4, 6, [10, 19]),
      participant("lower-tie-roll", 20, 8, 4, 6, [10, 3]),
    ) < 0,
  );
});

test("remaining ties reroll only the still-tied subset until order is resolved", () => {
  const base = [
    resolveInitiativeCheck(
      {
        id: "alice",
        agility: 4,
        dodge: 8,
        awareness: 3,
        improvedInitiativeRanks: 0,
      },
      () => 10,
    ),
    resolveInitiativeCheck(
      {
        id: "bob",
        agility: 4,
        dodge: 8,
        awareness: 3,
        improvedInitiativeRanks: 0,
      },
      () => 10,
    ),
    resolveInitiativeCheck(
      {
        id: "cara",
        agility: 3,
        dodge: 7,
        awareness: 3,
        improvedInitiativeRanks: 0,
      },
      () => 10,
    ),
  ];
  const rolls = [12, 12, 5, 17];
  const resolved = resolveInitiativeTies(base, () => {
    const next = rolls.shift();
    assert.notEqual(next, undefined);
    return next!;
  });

  const alice = resolved.find((entry) => entry.id === "alice");
  const bob = resolved.find((entry) => entry.id === "bob");
  const cara = resolved.find((entry) => entry.id === "cara");

  assert.deepEqual(alice?.initiativeTieBreak.rolls, [12, 5]);
  assert.deepEqual(bob?.initiativeTieBreak.rolls, [12, 17]);
  assert.deepEqual(cara?.initiativeTieBreak.rolls, []);
  assert.deepEqual(
    [...resolved].sort(compareInitiativeParticipants).map((entry) => entry.id),
    ["bob", "alice", "cara"],
  );
});

test("one Seize Initiative user goes first without an initiative check", () => {
  let rollCount = 0;
  const result = startEncounterWithInitiative(
    [
      {
        id: "seizer",
        initiative: 0,
        initiativeProfile: {
          id: "seizer",
          agility: 2,
          dodge: 4,
          awareness: 1,
          improvedInitiativeRanks: 0,
        },
        seizeInitiativeUsed: true,
      },
      {
        id: "other",
        initiative: 0,
        initiativeProfile: {
          id: "other",
          agility: 1,
          dodge: 3,
          awareness: 1,
          improvedInitiativeRanks: 0,
        },
        seizeInitiativeUsed: false,
      },
    ],
    () => {
      rollCount += 1;
      return 5;
    },
  );

  assert.deepEqual(result.initiativeOrder, ["seizer", "other"]);
  assert.equal(
    result.participants.find((participant) => participant.id === "seizer")
      ?.initiativeCheckSkipped,
    true,
  );
  assert.equal(rollCount, 1);
});

test("multiple Seize Initiative users roll normally and precede non-users", () => {
  const rolls = [2, 20, 3];
  const result = startEncounterWithInitiative(
    [
      {
        id: "seizer-low",
        initiative: 0,
        initiativeProfile: {
          id: "seizer-low",
          agility: 0,
          dodge: 1,
          awareness: 0,
          improvedInitiativeRanks: 0,
        },
        seizeInitiativeUsed: true,
      },
      {
        id: "non-user",
        initiative: 0,
        initiativeProfile: {
          id: "non-user",
          agility: 0,
          dodge: 1,
          awareness: 0,
          improvedInitiativeRanks: 0,
        },
        seizeInitiativeUsed: false,
      },
      {
        id: "seizer-high",
        initiative: 0,
        initiativeProfile: {
          id: "seizer-high",
          agility: 0,
          dodge: 1,
          awareness: 0,
          improvedInitiativeRanks: 0,
        },
        seizeInitiativeUsed: true,
      },
    ],
    () => {
      const next = rolls.shift();
      assert.notEqual(next, undefined);
      return next!;
    },
  );

  assert.deepEqual(result.initiativeOrder, [
    "seizer-high",
    "seizer-low",
    "non-user",
  ]);
  assert.equal(rolls.length, 0);
  assert.ok(
    result.participants.every(
      (participant) => participant.initiativeCheckSkipped !== true,
    ),
  );
});

test("Seize Initiative elections require a matching frozen character profile", () => {
  assert.throws(
    () =>
      startEncounterWithInitiative(
        [
          {
            id: "seizer",
            initiative: 0,
            seizeInitiativeUsed: true,
          },
        ],
        () => 10,
      ),
    /initiative profile/i,
  );
  assert.throws(
    () =>
      startEncounterWithInitiative(
        [
          {
            id: "seizer",
            initiative: 0,
            seizeInitiativeUsed: true,
            initiativeProfile: {
              id: "another-id",
              agility: 0,
              dodge: 0,
              awareness: 0,
              improvedInitiativeRanks: 0,
            },
          },
        ],
        () => 10,
      ),
    /profile id/i,
  );
});

test("legacy tiebreaker remains available when structured tie data is absent", () => {
  assert.ok(
    compareInitiativeParticipants(
      { id: "legacy-a", initiative: 12, tiebreaker: 2 },
      { id: "legacy-b", initiative: 12, tiebreaker: 1 },
    ) < 0,
  );
  assert.ok(
    compareInitiativeParticipants(
      { id: "a", initiative: 12 },
      { id: "b", initiative: 12 },
    ) < 0,
  );
});

test("character-backed API input never accepts client initiative authority", async () => {
  const { parseCreateEncounterInput } =
    await import("../../../app/api/encounters/encounter-api");

  assert.deepEqual(
    parseCreateEncounterInput({
      title: " Cena ",
      participants: [{ userId: "user-1", characterId: "character-1" }],
    }),
    {
      title: "Cena",
      participants: [{ userId: "user-1", characterId: "character-1" }],
    },
  );

  for (const injected of [
    { initiative: 99 },
    { tiebreaker: 99 },
    { label: "Cliente manda" },
  ]) {
    assert.throws(
      () =>
        parseCreateEncounterInput({
          title: "Cena",
          participants: [
            {
              userId: "user-1",
              characterId: "character-1",
              ...injected,
            },
          ],
        }),
      /não pode definir/i,
    );
  }
});

test("initiative presentation observes exact real dice and never the skipped or prefilled totals", () => {
  const input = [
    { id: "seizer", initiative: 100, seizeInitiativeUsed: true },
    { id: "alice", initiative: 0 },
    { id: "bob", initiative: 0 },
    { id: "prefilled", initiative: 20 },
  ].map((row) => row.id === "prefilled" ? row : {
    ...row,
    initiativeProfile: { id: row.id, agility: 2, dodge: 4, awareness: 1, improvedInitiativeRanks: 2 },
  });
  const script = [6, 6, 11, 17];
  const seen: unknown[] = [];
  const result = startEncounterWithInitiative(input, () => script.shift()!, (roll) => seen.push(roll));
  assert.deepEqual(seen, [
    { participantId: "alice", faces: [6, 11] }, { participantId: "bob", faces: [6, 17] },
  ]);
  assert.equal(result.participants.find((item) => item.id === "alice")?.initiative, 16);
  assert.equal(result.participants.find((item) => item.id === "seizer")?.initiativeCheckSkipped, true);
  assert.deepEqual(script, []);
});
