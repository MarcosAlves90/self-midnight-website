import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  ABILITY_IDS,
  createBaseAbilityRankSnapshot,
} from "./ability-rank-snapshot";
import { getSessionAbilityRankProjection } from "./session-debilitated-ability";
import { collectSessionAttackAbilityModifiers } from "./session-attack-modifiers";
import { clampSessionWeakenLoss } from "./session-weaken-limit";
import {
  applySessionEvent,
  advanceSessionTurnDurations,
  createSessionState,
  getWeakenedTraitPoints,
} from "./session-state";
import { projectCharacterDefenses } from "../../character-defense/domain/project-character-defenses";
import { getCharacterSkillCheckModifiers } from "../../skill-resolution/domain/resolve-character-skill";

function registered(baseRank = 3) {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero",
    kind: "character",
    baseAbilityRanks: createBaseAbilityRankSnapshot(
      ABILITY_IDS.map((id) => ({ id, value: baseRank })),
    ),
  }).state;
}
function weak(
  state: ReturnType<typeof registered>,
  traitId: string,
  points: number,
  id = traitId,
  participantId = "hero",
) {
  if (points === 0) return state;
  return applySessionEvent(state, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id,
      participantId,
      traitId,
      points,
      maximum: 24,
      source: `power:${id}`,
    },
  }).state;
}
const attack = {
  attackerId: "hero",
  targetId: "target",
  range: "close" as const,
};

describe("intrinsic ability Weaken power-point units", () => {
  it("projects two lost PP as one Fighting rank before attack modifiers", () => {
    const state = weak(registered(), "LUT", 2);
    const before = structuredClone(state);
    expect(collectSessionAttackAbilityModifiers(state, attack)).toEqual([
      { label: "Luta enfraquecida", value: -1 },
    ]);
    expect(getWeakenedTraitPoints(state, "hero", "LUT")).toBe(2);
    expect(state).toEqual(before);
  });

  it("rounds remaining ability rank down for one PP", () => {
    const state = weak(registered(), "LUT", 1);
    expect(getSessionAbilityRankProjection(state, "hero", "LUT")).toMatchObject(
      {
        baseRank: 3,
        weakenedPoints: 1,
        effectiveRank: 2,
      },
    );
  });

  describe.each(ABILITY_IDS)("ability %s", (abilityId) => {
    it.each([
      [0, 0],
      [1, 1],
      [2, 1],
      [3, 2],
      [4, 2],
    ] as const)(
      "retains %i PP while projecting %i whole lost ranks from the remaining rank",
      (points, lostRanks) => {
        const state = weak(registered(), abilityId, points);
        const before = structuredClone(state);
        expect(
          getSessionAbilityRankProjection(state, "hero", abilityId),
        ).toMatchObject({
          status: "known",
          baseRank: 3,
          weakenedPoints: points,
          effectiveRank: 3 - lostRanks,
          debilitated: false,
        });
        expect(getWeakenedTraitPoints(state, "hero", abilityId)).toBe(points);
        expect(state).toEqual(before);
      },
    );
  });

  it("aggregates two one-PP sources and aliases before flooring the remaining rank", () => {
    let state = weak(registered(), "fighting", 1, "first");
    expect(collectSessionAttackAbilityModifiers(state, attack)).toEqual([
      { label: "Luta enfraquecida", value: -1 },
    ]);
    state = weak(state, "lut", 1, "second");
    state = weak(state, "DES", 4, "unrelated-trait");
    state = weak(state, "LUT", 6, "unrelated-participant", "other");
    expect(getWeakenedTraitPoints(state, "hero", "LUT")).toBe(2);
    expect(collectSessionAttackAbilityModifiers(state, attack)).toEqual([
      { label: "Luta enfraquecida", value: -1 },
    ]);
    const recovered = advanceSessionTurnDurations(state, "hero");
    expect(getWeakenedTraitPoints(recovered, "hero", "LUT")).toBe(1);
    expect(collectSessionAttackAbilityModifiers(recovered, attack)).toEqual([
      { label: "Luta enfraquecida", value: -1 },
    ]);
    expect(getWeakenedTraitPoints(state, "hero", "LUT")).toBe(2);
    expect(getWeakenedTraitPoints(recovered, "other", "LUT")).toBe(6);
    expect(recovered.participants.hero.baseAbilityRanks).toEqual(
      state.participants.hero.baseAbilityRanks,
    );
  });

  it.each([
    [10, -5, false],
    [11, -6, true],
    [12, -6, true],
  ] as const)(
    "uses %i PP for remaining rank %i and debilitation %s",
    (points, effectiveRank, debilitated) => {
      const state = weak(registered(0), "vigor", points);
      expect(
        getSessionAbilityRankProjection(state, "hero", "VIG"),
      ).toMatchObject({ weakenedPoints: points, effectiveRank, debilitated });
      expect(clampSessionWeakenLoss(state, "hero", "VIG", 2)).toBe(
        debilitated ? 0 : 2,
      );
    },
  );

  it("floors the remaining negative rank and reprojects after raw PP recovery", () => {
    const debilitated = weak(registered(-5), "VIG", 1);
    expect(
      getSessionAbilityRankProjection(debilitated, "hero", "VIG"),
    ).toMatchObject({ effectiveRank: -6, debilitated: true });
    const recovered = advanceSessionTurnDurations(debilitated, "hero");
    expect(
      getSessionAbilityRankProjection(recovered, "hero", "VIG"),
    ).toMatchObject({
      weakenedPoints: 0,
      effectiveRank: -5,
      debilitated: false,
    });
    expect(recovered.participants.hero.weakenedTraits ?? []).toEqual([]);
  });

  it("retains the odd PP remainder so recovery restores a rank and another loss can leave rank unchanged", () => {
    const threeLost = weak(registered(4), "LUT", 3);
    expect(
      getSessionAbilityRankProjection(threeLost, "hero", "LUT"),
    ).toMatchObject({ weakenedPoints: 3, effectiveRank: 2 });

    const recoveredOnePP = advanceSessionTurnDurations(threeLost, "hero");
    expect(
      getSessionAbilityRankProjection(recoveredOnePP, "hero", "LUT"),
    ).toMatchObject({ weakenedPoints: 2, effectiveRank: 3 });

    const oneMorePP = weak(threeLost, "LUT", 1, "second-source");
    expect(
      getSessionAbilityRankProjection(oneMorePP, "hero", "LUT"),
    ).toMatchObject({ weakenedPoints: 4, effectiveRank: 2 });
    expect(getWeakenedTraitPoints(threeLost, "hero", "LUT")).toBe(3);
  });

  it("does not require a snapshot to correct attacks or invent a legacy base rank", () => {
    const state = weak(createSessionState(), "DES", 2);
    expect(getSessionAbilityRankProjection(state, "hero", "DES")).toMatchObject(
      { status: "unavailable" },
    );
    expect(
      collectSessionAttackAbilityModifiers(state, {
        ...attack,
        range: "ranged",
      }),
    ).toEqual([{ label: "Destreza enfraquecida", value: -1 }]);
  });

  it("applies Vulnerable after the ability projection with its own round-up rule", () => {
    const state = applySessionEvent(weak(registered(), "AGI", 3), {
      type: "apply-condition",
      condition: {
        id: "vulnerable",
        participantId: "hero",
        conditionId: "vulnerable",
        label: "Vulnerable",
        components: ["defesa-ativa"],
      },
    }).state;
    expect(
      projectCharacterDefenses({
        attributes: [{ id: "AGI", value: 5 }],
        defenses: { esquiva: 1 },
        session: state,
        participantId: "hero",
      }).esquiva,
    ).toMatchObject({ weakened: 2, total: 2 });
  });

  it("converts only the intrinsic ability component of a weakened skill check", () => {
    const state = weak(weak(registered(), "INT", 3), "INVESTIGACAO", 2);
    const skill = {
      id: "INVESTIGACAO",
      name: "Investigação",
      attribute: "INT",
      value: 4,
      others: 0,
      onlyTrained: true,
    };
    const attributes = [
      {
        id: "INT",
        name: "Intelecto",
        abbreviation: "INT",
        color: "",
        value: 3,
        type: "attribute" as const,
      },
    ];
    expect(
      getCharacterSkillCheckModifiers({
        skill,
        attributes,
        session: state,
        participantId: "hero",
      }),
    ).toEqual([
      { label: "Intelecto", value: 1 },
      { label: "Investigação", value: 2 },
    ]);
    expect(getWeakenedTraitPoints(state, "hero", "INVESTIGACAO")).toBe(2);
  });

  it("preserves custom non-ability attribute weakening rather than guessing its cost", () => {
    const state = weak(registered(), "custom-attribute", 2);
    const skill = {
      id: "custom-skill",
      name: "Custom skill",
      attribute: "custom-attribute",
      value: 4,
      others: 0,
      onlyTrained: true,
    };
    const attributes = [
      {
        id: "custom-attribute",
        name: "Custom attribute",
        abbreviation: "CUSTOM",
        color: "",
        value: 3,
        type: "attribute" as const,
      },
    ];
    expect(
      getCharacterSkillCheckModifiers({
        skill,
        attributes,
        session: state,
        participantId: "hero",
      }),
    ).toEqual([
      { label: "Custom attribute", value: 1 },
      { label: "Custom skill", value: 4 },
    ]);
  });

  it("round-trips the unchanged raw PP ledger and projects its retained odd remainder", () => {
    const state = weak(registered(), "LUT", 3);
    const reloaded = JSON.parse(JSON.stringify(state)) as typeof state;
    expect(reloaded.participants.hero.weakenedTraits?.[0]).toMatchObject({
      points: 3,
      maximum: 24,
    });
    expect(collectSessionAttackAbilityModifiers(reloaded, attack)).toEqual([
      { label: "Luta enfraquecida", value: -2 },
    ]);
    expect(reloaded).toEqual(state);
  });

  it("documents the aggregate floor convention as a Midnight decision, not confirmed RAW", () => {
    const path = resolve(
      process.cwd(),
      ".polis/contracts/weaken-ability-point-projection/decision.md",
    );
    expect(existsSync(path)).toBe(true);
    const text = readFileSync(path, "utf8");
    expect(text).toContain("Decisão do Midnight");
    expect(text).toContain("floor(baseRank-totalPP/2)");
    expect(text).toContain("Não é RAW confirmado");
    expect(text).toContain("Decisão anterior supersedida");
  });
});
