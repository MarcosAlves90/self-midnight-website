import { expect, it } from "vitest";
import type { CounteringRecord } from "@/modules/encounter-countering/countering-types";
import type { AttackResolution, TeamAttackResolution } from "@/modules/combat-resolution";
import { projectAdjudicatedCounteringDice, projectOwnAttackDice, projectOwnAttackExecutionDice, projectOwnAttackWithRecoilDice, projectOwnCureDice, projectOwnSingleCheckDice, projectOwnTeamAttackDice } from "./actor-attack-dice";

function attack(d20: number, { routine = false, fixed = false } = {}) {
  return {
    request: routine ? { attackRollSource: "minion-routine" } : {},
    check: { request: { d20, ...(fixed ? { rollSource: "ultimate-effort" } : {}) }, total: 23 },
    opposedDefense: { d20: 16 },
  };
}

it("projects the requesting attacker's consumed face, not its total or another entity's die", () => {
  const engine = { attack: { execution: { resolution: attack(4) } }, resistance: { d20: 12 },
    moribundFortitude: { d20: 3 }, counter: { d20: 1 } };
  expect(projectOwnAttackDice(engine, "actor")).toEqual({ faces: [4], subjectIds: ["actor"] });
});

it("keeps the nested attack dice across targets, not fixed outcomes or hostile resistances", () => {
  const engine = { attacks: [
    { attack: { resolution: attack(6) }, resistance: { d20: 2 } },
    { attack: { resolution: attack(10, { routine: true }) } },
    { attack: { resolution: attack(20, { fixed: true }) } },
    { attack: { resolution: attack(19) }, resistance: { d20: 7 } },
  ] };
  expect(projectOwnAttackDice(engine, "owner")).toEqual({ faces: [6, 19], subjectIds: ["owner"] });
});

it("withholds unknown branches, unrolled attack checks, and pure area saves", () => {
  expect(projectOwnAttackDice(undefined, "actor")).toBeUndefined();
  expect(projectOwnAttackDice({ targets: [{ dodge: { d20: 7 } }] }, "actor")).toBeUndefined();
  expect(projectOwnAttackDice({ attack: { execution: {
    resolution: attack(10), defenseless: { mode: "routine" },
  } } }, "actor")).toBeUndefined();
  expect(projectOwnAttackDice({ attack: { execution: { resolution: attack(0) } } }, "actor")).toBeUndefined();
});

it("accepts a single hosted execution (such as one Linked attack), excluding a routine result", () => {
  const resolution = attack(17) as unknown as AttackResolution;
  expect(projectOwnAttackExecutionDice({ resolution }, "chosen")).toEqual({ faces: [17], subjectIds: ["chosen"] });
  expect(projectOwnAttackExecutionDice({ resolution, defenseless: { mode: "routine" } }, "chosen")).toBeUndefined();
});

it("withholds effects that contain only target saves or an unclassified opposed result", () => {
  expect(projectOwnAttackDice({ resistance: { check: { request: { d20: 12 } } } }, "actor")).toBeUndefined();
  expect(projectOwnAttackDice({ counter: { left: { d20: 1 }, right: { d20: 20 } } }, "actor")).toBeUndefined();
});

it("preserves exactly the consumed face for a classified private check", () => {
  expect(projectOwnSingleCheckDice([19], "sleeper")).toEqual({ faces: [19], subjectIds: ["sleeper"] });
  expect(projectOwnSingleCheckDice([], "sleeper")).toBeUndefined();
  expect(projectOwnSingleCheckDice([19, 2], "sleeper")).toBeUndefined();
  expect(projectOwnSingleCheckDice([21], "sleeper")).toBeUndefined();
});

it("ignores incomplete projections without breaking the ordinary action", () => {
  expect(projectOwnAttackDice({ attack: { execution: { resolution: { request: {}, check: {} } } } }, "actor")).toBeUndefined();
  expect(projectOwnAttackDice({ attacks: [null, { attack: { resolution: {} } }] }, "actor")).toBeUndefined();
});

it("shows the healer's two distance checks in order, a touch miss as one die, and no automatic effect", () => {
  expect(projectOwnCureDice([7, 18], "at-distance", "healer")).toEqual({ faces: [7, 18], subjectIds: ["healer"] });
  expect(projectOwnCureDice([2], "at-distance", "healer")).toEqual({ faces: [2], subjectIds: ["healer"] });
  expect(projectOwnCureDice([2, 4, 6], "at-distance", "healer")).toBeUndefined();
  expect(projectOwnCureDice([2], "stabilize", "healer")).toBeUndefined();
  expect(projectOwnCureDice([17], "area", "healer")).toEqual({ faces: [17], subjectIds: ["healer"] });
});

it("shows only a fresh adjudicated Countering draw, including a genuinely rolled tiebreak", () => {
  const record = {
    status: "resolved", counter: { participantId: "counter" }, source: { participantId: "source" },
    subjectId: "subject", result: { firstD20: 9, secondD20: 14, tieBreakD20: 3 },
  } as CounteringRecord;
  expect(projectAdjudicatedCounteringDice(record, 3)).toEqual({
    faces: [9, 14, 3], subjectIds: ["counter", "source", "subject"],
  });
  expect(projectAdjudicatedCounteringDice(record, 0)).toBeUndefined();
  expect(projectAdjudicatedCounteringDice({ ...record, status: "rejected" }, 3)).toBeUndefined();
});

it("projects only the verified requesting team member, not allies or automatic checks", () => {
  const resolution = { members: [
    { request: { attack: { attackerId: "ally" } }, attack: attack(7) },
    { request: { attack: { attackerId: "actor" } }, attack: attack(18) },
    { request: { attack: { attackerId: "automatic" } }, attack: null },
  ] } as unknown as TeamAttackResolution;
  expect(projectOwnTeamAttackDice(resolution, "actor")).toEqual({ faces: [18], subjectIds: ["actor"] });
  expect(projectOwnTeamAttackDice(resolution, "automatic")).toBeUndefined();
  expect(projectOwnTeamAttackDice(resolution, "outsider")).toBeUndefined();
});

it("keeps an actual attack and the same actor's recoil, but not an unrolled finishing check", () => {
  const resolution = attack(13) as unknown as AttackResolution;
  expect(projectOwnAttackWithRecoilDice({ resolution }, "actor", 6)).toEqual({ faces: [13, 6], subjectIds: ["actor"] });
  expect(projectOwnAttackWithRecoilDice({ resolution, defenseless: { mode: "routine" } }, "actor")).toBeUndefined();
});
