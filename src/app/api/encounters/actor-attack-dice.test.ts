import { expect, it } from "vitest";
import { projectOwnAttackDice } from "./actor-attack-dice";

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
