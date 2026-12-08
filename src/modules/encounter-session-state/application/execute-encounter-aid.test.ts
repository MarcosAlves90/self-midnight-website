import { describe, expect, it, vi } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { executeEncounterAid } from "./execute-encounter-aid";
import { disarmCharacter } from "./unarmed-disarm.test-fixture";

function fixture(foeX: number, allyX = foeX + 4) {
  let encounter = createEncounterState("aid");
  let session = createSessionState();
  for (const [id, x, initiative] of [["hero", 0, 20], ["foe", foeX, 10], ["ally", allyX, 5]] as const) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant", participant: { id, label: id, userId: id, characterId: "char-" + id, position: { x, y: 0 }, initiative },
    }).state;
    session = applySessionEvent(session, { type: "register-participant", participantId: id, kind: "character" }).state;
  }
  encounter = applyEncounterEvent(encounter, { type: "start-encounter" }).state;
  const supporter = disarmCharacter("hero", 0, 7);
  supporter.attributes = supporter.attributes.map((attribute) => attribute.id === "DES" ? { ...attribute, value: 4 } : attribute);
  supporter.advantages = [{ id: "ranged", advantageId: "ataque_a_distancia", ranks: 1 }];
  supporter.powers = [{ id: "ray", name: "Raio de teste", rank: 2, descriptors: ["ficcional"], modifiers: [],
    effects: [{ ...EFFECTS.find(({ id }) => id === "dano")!, range: "distancia" }],
  }];
  const request = { participantId: "hero", targetId: "foe", allyId: "ally", benefit: "defense" as const };
  return { encounter, session, supporter, request };
}

describe("verified positioning for Aid", () => {
  it("uses ranged attack at medium range, including the ranged advantage and range penalty", () => {
    const { encounter, session, supporter, request } = fixture(60);
    const die = vi.fn(() => 17);
    const result = executeEncounterAid(encounter, session, request, supporter, die);
    expect(result.encounter.lastAid).toMatchObject({ checkTotal: 20, bonus: 5 });
    expect(die).toHaveBeenCalledTimes(1);
    expect(result.session.participants.foe.conditions).toEqual([]);
  });

  it.each([[202, 205], [30, 40]])("rejects invalid reach for supporter or ally (%i, %i) before rolling", (foeX, allyX) => {
    const { encounter, session, supporter, request } = fixture(foeX, allyX);
    const die = vi.fn(() => 20);
    expect(() => executeEncounterAid(encounter, session, request, supporter, die)).toThrow(/alcance/);
    expect(die).not.toHaveBeenCalled();
  });

  it.each([
    ["inspire", 0, 7, 9, 0],
    ["inspire", 0, 16, 18, 2],
    ["inspire", 0, 18, 20, 5],
    ["impaired", 0, 11, 9, 0],
    ["impaired", 0, 12, 10, 2],
    ["impaired", 4, 18, 20, 5],
  ] as const)("counts %s once near the Aid success and grade boundaries", (kind, fighting, natural, checkTotal, bonus) => {
    const { encounter, session, supporter, request } = fixture(4);
    supporter.powers = [];
    supporter.advantages = [];
    supporter.attributes = supporter.attributes.map((a) => a.id === "LUT" ? { ...a, value: fighting } : a);
    const modified = kind === "inspire"
      ? { ...session, fortuneScene: { inspirations: [{ actorId: "ally", allyIds: ["hero"], rank: 2, active: true }] } }
      : applySessionEvent(session, {
        type: "apply-condition", condition: { id: "test-impairment", participantId: "hero", conditionId: "impaired",
          label: "Prejudicado", components: ["condition"] },
      }).state;
    const result = executeEncounterAid(encounter, modified, request, supporter, () => natural);
    expect(result.encounter.lastAid).toMatchObject({ checkTotal, bonus });
  });

  it("does not infer ranged eligibility without a verified source", () => {
    const { encounter, session, supporter, request } = fixture(30);
    const die = vi.fn(() => 20);
    expect(() => executeEncounterAid(encounter, session, request, { ...supporter, powers: [] }, die)).toThrow(/perfil/);
    expect(die).not.toHaveBeenCalled();
  });
});
