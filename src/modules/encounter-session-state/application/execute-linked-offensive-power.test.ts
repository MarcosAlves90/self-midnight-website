import { setEncounterSecondChanceApproval } from "@/modules/encounter-state/domain/second-chance-approvals";
import { describe, expect, it, vi } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { COMMON_EXTRAS } from "@/lib/powers/modifiers";
import type { Power } from "@/modules/powers";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { executeLinkedOffensivePower } from "./execute-linked-offensive-power";

const power: Power = {
  id: "charge", name: "Pulso", descriptors: ["energia"], rank: 4,
  effects: EFFECTS.filter(({ id }) => id === "dano" || id === "aflicao"),
  modifiers: [{ id: "linked", modifierId: "ligado", modifier: COMMON_EXTRAS.find(({ id }) => id === "ligado")! }],
  effectOptions: { aflicao: { aflicaoResistencia: "vontade", aflicaoGrau1: "tonto",
    aflicaoGrau2: "atordoado", aflicaoGrau3: "incapacitado" } },
};

function setup() {
  const f = disarmFixture();
  return { ...f, request: { actorId: "actor", targetId: "holder", powerId: "charge",
    resolutionId: "server-attack-1", actorCharacter: { ...f.actor, powers: [power] }, targetCharacter: f.holder } };
}

describe("direct Damage and Affliction Linked execution", () => {
  it("spends one action, rolls one attack and resolves two different saves", () => {
    const { encounter, session, request } = setup();
    const roll = vi.fn().mockReturnValueOnce(13).mockReturnValueOnce(11).mockReturnValueOnce(20);
    const result = executeLinkedOffensivePower(encounter, session, request, roll);
    expect(result.attack.resolution.outcome).toBe("hit");
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.components.map(({ effectId, resistance }) => [effectId, resistance?.outcome])).toEqual([
      ["aflicao", "failed"], ["dano", "resisted"],
    ]);
    expect(result.encounter.afflictionRecoverySchedule?.pending).toHaveLength(1);
    expect(result.session.participants.holder.conditions.some(({ conditionId }) => conditionId === "tonto")).toBe(true);
    expect(roll).toHaveBeenCalledTimes(3);
  });

  it("a normal miss spends once, with no saves or follow-up consequences", () => {
    const { encounter, session, request } = setup();
    const roll = vi.fn().mockReturnValue(1);
    const result = executeLinkedOffensivePower(encounter, session, request, roll);
    expect(result.attack.resolution.outcome).toBe("miss");
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.components).toEqual([]);
    expect(result.session.participants.holder).toEqual(session.participants.holder);
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it("rejects a stale sheet link or an invalid path before randomness", () => {
    const { encounter, session, request } = setup();
    const roll = vi.fn();
    expect(() => executeLinkedOffensivePower(encounter, session,
      { ...request, targetCharacter: { ...request.targetCharacter, userId: "other" } }, roll)).toThrow(/ficha/);
    const blocked = { ...encounter, lineOfEffectBlockers: [{ id: "wall",
      start: { x: 1, y: 0 }, end: { x: 1, y: 4 },
    }] };
    expect(() => executeLinkedOffensivePower(blocked, session, request, roll)).toThrow();
    expect(roll).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
  });
});

it("uses one frozen Fortitude check for two components and compares their individual DCs", () => {
  const { encounter, session, request } = setup();
  const linked: Power = { ...power, effects: [...power.effects, EFFECTS.find(({ id }) => id === "enfraquecer")!],
    effectOptions: {
      aflicao: { ...power.effectOptions?.aflicao, aflicaoResistencia: "fortitude" },
      enfraquecer: { rank: 3, enfraquecerAlvo: "VIG" },
    },
  };
  const roll = vi.fn().mockReturnValueOnce(13).mockReturnValueOnce(13).mockReturnValueOnce(20);
  const result = executeLinkedOffensivePower(encounter, session, {
    ...request, actorCharacter: { ...request.actorCharacter, powers: [linked] },
  }, roll);
  expect(roll).toHaveBeenCalledTimes(3); // attack, Fortitude for both, Toughness
  const [affliction, weaken, damage] = result.components;
  expect(affliction.resistance).toMatchObject({ outcome: "failed", check: { total: 13 } });
  expect(weaken.resistance).toMatchObject({ outcome: "resisted", check: { total: 13 } });
  expect(damage.resistance).toMatchObject({ outcome: "resisted", check: { total: 20 } });
});

it.each([17, 5])("uses one retry per shared failed defense and keeps the better check (retry %d)", (retry) => {
  const { encounter, session, request } = setup();
  const linked: Power = { ...power, effects: [...power.effects, EFFECTS.find(({ id }) => id === "enfraquecer")!],
    effectOptions: {
      aflicao: { ...power.effectOptions?.aflicao, aflicaoResistencia: "fortitude" },
      enfraquecer: { rank: 3, enfraquecerAlvo: "VIG" },
    },
  };
  const affliction = { kind: "effect", effectId: "aflicao", descriptor: "energia" } as const;
  const weaken = { kind: "effect", effectId: "enfraquecer", descriptor: "energia" } as const;
  const targetCharacter = { ...request.targetCharacter, advantages: [{
    id: "sc", advantageId: "segunda_chance", ranks: 2, secondChanceFocuses: [affliction, weaken],
  }] };
  const approved = setEncounterSecondChanceApproval(
    setEncounterSecondChanceApproval(encounter, "holder", targetCharacter, affliction, true),
    "holder", targetCharacter, weaken, true,
  );
  const roll = vi.fn().mockReturnValueOnce(13).mockReturnValueOnce(7).mockReturnValueOnce(20)
    .mockReturnValueOnce(retry);
  const result = executeLinkedOffensivePower(approved, session, {
    ...request, targetCharacter, actorCharacter: { ...request.actorCharacter, powers: [linked] },
  }, roll);
  const checks = result.components.map(({ resistance }) => [resistance?.check.total, resistance?.outcome]);
  expect(checks).toEqual(retry === 17
    ? [[17, "resisted"], [17, "resisted"], [20, "resisted"]]
    : [[7, "failed"], [7, "failed"], [20, "resisted"]]);
  expect(result.session.participants.holder.weakenedTraits?.length ?? 0).toBe(retry === 17 ? 0 : 1);
  expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  expect(roll).toHaveBeenCalledTimes(4);
});


it("shares the selected specialty once across the linked attack and rejects conflicting profiles", () => {
  const { encounter, session, request } = setup();
  const configured: Power = { ...power, effectOptions: {
    ...power.effectOptions,
    dano: { attackProfileSkillId: "pulse" },
  } };
  const roller = vi.fn().mockReturnValueOnce(11).mockReturnValue(20);
  const actorCharacter = {
    ...request.actorCharacter, powers: [configured],
    skills: [{ id: "pulse", name: "Pulso", specialization: "Pulso",
      parentId: "COMBATE_CORPO_A_CORPO", attribute: "LUT", value: 3 }],
  };
  const result = executeLinkedOffensivePower(encounter, session, { ...request, actorCharacter }, roller);
  const original = executeLinkedOffensivePower(encounter, session, request, () => 11);
  expect(result.attack.resolution.check.total).toBe(original.attack.resolution.check.total + 3);
  expect(roller).toHaveBeenCalledTimes(3);
  const inconsistent: Power = { ...configured, effectOptions: { ...configured.effectOptions,
    aflicao: { ...configured.effectOptions?.aflicao, attackProfileSkillId: null },
  } };
  const noRoll = vi.fn(() => 11);
  expect(() => executeLinkedOffensivePower(encounter, session, {
    ...request, actorCharacter: { ...actorCharacter, powers: [inconsistent] },
  }, noRoll)).toThrow(/mesmo perfil/);
  expect(noRoll).not.toHaveBeenCalled();
});
