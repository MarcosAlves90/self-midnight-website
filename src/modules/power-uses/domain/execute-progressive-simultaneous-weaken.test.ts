import { describe, expect, it, vi } from "vitest";

import {
  applySessionEvent,
  createSessionState,
  type SessionState,
  type WeakenedTrait,
} from "../../session-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import { executeProgressiveSimultaneousPowerWeaken as publicExecutor } from "../index";
import {
  executeProgressiveSimultaneousPowerWeaken,
  type ProgressiveSimultaneousPowerWeakenRequest,
} from "./execute-progressive-simultaneous-weaken";

const effect: Effect = {
  id: "enfraquecer",
  name: "Enfraquecer",
  baseCost: 1,
  description: "Reduz uma característica",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

function modifierInstance(
  id: string,
  modifierId: "amplo" | "simultaneo" | "progressiva",
): ModifierInstance {
  return {
    id,
    modifierId,
    modifier: {
      id: modifierId,
      name: modifierId,
      type: "extra",
      costPerRank: modifierId === "progressiva" ? 2 : 1,
      appliesTo: ["enfraquecer"],
      description: modifierId,
    },
  };
}

const progressiveSimultaneousPower: Power = {
  id: "power-progressive-simultaneous-weaken-1",
  name: "Dreno progressivo simultâneo",
  effects: [effect],
  rank: 5,
  descriptors: ["sombrio"],
  modifiers: [
    modifierInstance("broad-1", "amplo"),
    modifierInstance("simultaneous-1", "simultaneo"),
    modifierInstance("progressive-1", "progressiva"),
  ],
  effectOptions: {
    enfraquecer: {
      enfraquecerResistencia: "fortitude",
      enfraquecerAlvo: "forca",
    },
  },
};

const missingSimultaneousPower: Power = {
  ...progressiveSimultaneousPower,
  id: "power-progressive-without-simultaneous",
  modifiers: [
    modifierInstance("broad-1", "amplo"),
    modifierInstance("progressive-1", "progressiva"),
  ],
};

function sessionWithProgressiveTraits(
  values: Record<string, number> = { forca: 3, agilidade: 3 },
): SessionState {
  let session = createSessionState();
  for (const [traitId, points] of Object.entries(values)) {
    const weakenedTrait: WeakenedTrait = {
      id: `power:${progressiveSimultaneousPower.id}:effect:enfraquecer:trait:${traitId}`,
      participantId: "villain-1",
      traitId,
      points,
      maximum: progressiveSimultaneousPower.rank,
      source: `power:${progressiveSimultaneousPower.id}:effect:enfraquecer`,
      descriptors: ["sombrio"],
      progressive: true,
    };
    session = applySessionEvent(session, {
      type: "apply-weakened-trait",
      weakenedTrait,
    }).state;
  }
  return session;
}

function objectSession(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "villain-1",
    kind: "object",
  }).state;
}

function request(
  overrides: Partial<ProgressiveSimultaneousPowerWeakenRequest> = {},
): ProgressiveSimultaneousPowerWeakenRequest {
  return {
    power: progressiveSimultaneousPower,
    actorId: "hero-1",
    targetId: "villain-1",
    effectId: "enfraquecer",
    traitIds: ["forca", "agilidade"],
    resistanceModifiers: [],
    ...overrides,
  };
}

describe("executeProgressiveSimultaneousPowerWeaken", () => {
  it("is available from the public power-uses barrel", () => {
    expect(publicExecutor).toBe(executeProgressiveSimultaneousPowerWeaken);
  });

  it("uses one shared save to progress every active affected trait", () => {
    const roller = vi.fn(() => 10);

    const result = executeProgressiveSimultaneousPowerWeaken(
      sessionWithProgressiveTraits(),
      request(),
      roller,
    );

    expect(result.status).toBe("progressed");
    expect(result.lostPoints).toBe(4);
    expect(roller).toHaveBeenCalledTimes(1);
    expect(
      result.weakenedTraits.map((trait) => [trait.traitId, trait.points]),
    ).toEqual([
      ["forca", 5],
      ["agilidade", 5],
    ]);
    expect(result.events).toHaveLength(2);
  });

  it("ends every active affected trait after one successful shared save", () => {
    const result = executeProgressiveSimultaneousPowerWeaken(
      sessionWithProgressiveTraits(),
      request(),
      () => 20,
    );

    expect(result.status).toBe("ended");
    expect(result.lostPoints).toBe(0);
    expect(result.weakenedTraits).toHaveLength(2);
    expect(result.session.participants["villain-1"].weakenedTraits).toEqual([
      expect.objectContaining({ traitId: "forca", points: 3 }),
      expect.objectContaining({ traitId: "agilidade", points: 3 }),
    ]);
    expect(
      result.session.participants["villain-1"].weakenedTraits?.some(
        (trait) => trait.progressive,
      ),
    ).toBe(false);
  });

  it("caps each trait independently while sharing the failed-save margin", () => {
    const result = executeProgressiveSimultaneousPowerWeaken(
      sessionWithProgressiveTraits({ forca: 5, agilidade: 3 }),
      request(),
      () => 10,
    );

    expect(result.status).toBe("progressed");
    expect(result.lostPoints).toBe(2);
    expect(result.weakenedTraits).toEqual([
      expect.objectContaining({ traitId: "agilidade", points: 5 }),
    ]);
  });

  it("blocks only the explicitly debilitated ability in a shared progression", () => {
    const session = applySessionEvent(sessionWithProgressiveTraits(), {
      type: "apply-condition",
      condition: {
        id: "debilitated-strength-1",
        participantId: "villain-1",
        conditionId: "debilitated-strength",
        label: "Debilitated Strength",
        components: ["debilitated"],
      },
    }).state;
    const result = executeProgressiveSimultaneousPowerWeaken(
      session,
      request(),
      () => 10,
    );

    expect(result.status).toBe("progressed");
    expect(result.lostPoints).toBe(2);
    expect(result.weakenedTraits).toEqual([
      expect.objectContaining({ traitId: "agilidade", points: 5 }),
    ]);
  });

  it("consumes a matching temporary save modifier once", () => {
    const session = applySessionEvent(sessionWithProgressiveTraits(), {
      type: "apply-temporary-modifier",
      modifier: {
        id: "save-bonus-1",
        participantId: "villain-1",
        label: "Cobertura parcial",
        value: 1,
        appliesTo: ["salvamento"],
        consumption: "next-applicable-check",
      },
    }).state;

    const result = executeProgressiveSimultaneousPowerWeaken(
      session,
      request(),
      () => 10,
    );

    expect(result.resistance.check.total).toBe(11);
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [],
    );
    expect(
      result.events.filter(
        (event) => event.type === "remove-temporary-modifier",
      ),
    ).toHaveLength(1);
  });

  it("requires every affected trait to have active Progressive state before rolling", () => {
    const roller = vi.fn(() => 10);
    const session = sessionWithProgressiveTraits({ forca: 3 });

    expect(() =>
      executeProgressiveSimultaneousPowerWeaken(session, request(), roller),
    ).toThrow("progressive simultaneous weaken target has no active effect");
    expect(roller).not.toHaveBeenCalled();
  });

  it("requires the Simultaneous modifier before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      executeProgressiveSimultaneousPowerWeaken(
        sessionWithProgressiveTraits(),
        request({
          power: missingSimultaneousPower,
        }),
        roller,
      ),
    ).toThrow("progressive simultaneous weaken requires simultaneo modifier");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects object targets without Affects Objects before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      executeProgressiveSimultaneousPowerWeaken(
        objectSession(),
        request(),
        roller,
      ),
    ).toThrow("progressive weaken requires afeta-objetos for object target");
    expect(roller).not.toHaveBeenCalled();
  });
});
