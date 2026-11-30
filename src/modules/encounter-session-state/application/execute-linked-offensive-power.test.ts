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
