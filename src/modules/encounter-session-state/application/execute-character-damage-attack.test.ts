import { createAssetFromCatalog } from "@/modules/character-assets/domain/equipment-catalog";
import { createCharacterEncounterSessionRegistration } from "./create-encounter-session";
import { recordRedirectTrick, wasTrickedForRedirect } from "@/modules/encounter-state/domain/redirect-trick";
import { executeUltimateEffort } from "@/modules/hero-point-uses/domain/execute-ultimate-effort";
import { executeExtraordinaryPair } from "@/modules/extra-effort-uses/domain/execute-extraordinary-pair";
import { adjudicateDeviceLifecycle } from "@/modules/asset-uses/domain/device-lifecycle";
import { describe, expect, it, vi } from "vitest";
import { SESSION_EQUIPMENT_PRESETS } from "../../character-assets/domain/session-equipment";
import { createCharacterSavingThrowModifier } from "../../combat-resolution";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
  declarePowerAttackManeuver,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import { setEnhancedTraitSources } from "@/modules/power-uses/domain/enhanced-trait-session";
import { reviewDirectDamageMember } from "../../powers/domain/static-array-readiness";
import {
  executeCharacterDamageAttack,
  listCharacterDamageAttackOptions,
} from "./execute-character-damage-attack";

import { resolveEncounterDamageExtraEffort } from "./resolve-encounter-damage-extra-effort";

const attributes = [
  ["FOR", 1],
  ["VIG", 2],
  ["AGI", 3],
  ["DES", 4],
  ["LUT", 5],
  ["INT", 0],
  ["PRO", 1],
  ["PRE", 0],
].map(([id, value]) => ({
  id: String(id),
  name: String(id),
  abbreviation: String(id),
  color: "",
  value: Number(value),
  type: "attribute" as const,
}));

function damagePower(overrides: Partial<Power> = {}): Power {
  return {
    id: "blast",
    name: "Rajada",
    rank: 5,
    descriptors: [],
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
    ...overrides,
  };
}

function character(id: string, power = damagePower()): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: structuredClone(attributes),
    skills: [],
    powers: [power],
    advantages: [],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
    },
    customDescriptors: [],
  };
}

function startedEncounter() {
  let state = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["actor", 20],
    ["target", 10],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        label: id,
        initiative,
        characterId: `char-${id}`,
        position: id === "actor" ? { x: 0, y: 0 } : { x: 3, y: 4 },
      },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session() {
  let state = createSessionState();
  for (const id of ["actor", "target"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

describe("ordinary unarmed Damage from a linked sheet", () => {
  const unarmedId = "scene-ordinary-unarmed";
  const skill = (specialization: string, value: number) => ({
    id: "custom-" + specialization, parentId: "COMBATE_CORPO_A_CORPO",
    name: "Combate corpo a corpo", specialization, attribute: "LUT", value, others: 0, onlyTrained: false,
  });
  const closeScene = () => applyEncounterEvent(startedEncounter(), {
    type: "set-position", participantId: "target", position: { x: 1, y: 0 },
  }).state;

  it("uses only Unarmed specialization, Parry, and Strength without adding a purchased power", () => {
    const actor = { ...character("actor"), powers: [], skills: [skill("Desarmado", 3), skill("Espadas", 12)] };
    const target = character("target");
    target.defenses = { aparar: 3, esquiva: 20, fortitude: 0, resistencia: 0, vontade: 0 };
    const choices = listCharacterDamageAttackOptions(actor, { session: session(), actorId: "actor", includeOrdinaryUnarmed: true });
    expect(choices).toEqual([expect.objectContaining({ powerId: unarmedId, effectId: "dano" })]);
    const dice = [12, 5];
    const result = executeCharacterDamageAttack(closeScene(), session(), {
      actorId: "actor", targetId: "target", powerId: unarmedId, effectId: "dano",
      actorCharacter: actor, targetCharacter: target,
    }, () => dice.shift()!);
    expect(result.summary).toMatchObject({ outcome: "hit", attackTotal: 20, defenseClass: 18,
      resistance: { difficultyClass: 16 } });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(actor.powers).toEqual([]);
  });

  it("keeps the exact PL boundary and blocks unarmed selections that lack the necessary abilities", () => {
    const actor = { ...character("actor"), skills: [skill("Desarmado", 14)] };
    const get = (sheet: CharacterDocument) => listCharacterDamageAttackOptions(sheet, {
      session: session(), actorId: "actor", includeOrdinaryUnarmed: true,
    }).map(({ powerId }) => powerId);
    expect(new Set(get(actor))).toEqual(new Set(["blast", unarmedId]));
    expect(get({ ...actor, skills: [skill("Desarmado", 15)] })).toEqual(["blast"]);
    expect(get({ ...actor, attributes: actor.attributes.filter(({ id }) => id !== "FOR") })).toEqual(["blast"]);
  });

  it("rejects out-of-reach and replayed attacks before rolling again", () => {
    const request = { actorId: "actor", targetId: "target", powerId: unarmedId, effectId: "dano",
      actorCharacter: { ...character("actor"), powers: [] }, targetCharacter: character("target") };
    const rolls = vi.fn(() => 12);
    const distant = applyEncounterEvent(startedEncounter(), {
      type: "set-position", participantId: "target", position: { x: 25, y: 0 },
    }).state;
    expect(() => executeCharacterDamageAttack(distant, session(), request, rolls)).toThrow();
    expect(rolls).not.toHaveBeenCalled();
    const hit = executeCharacterDamageAttack(closeScene(), session(), request, rolls);
    rolls.mockClear();
    expect(() => executeCharacterDamageAttack(hit.encounter, hit.session, request, rolls)).toThrow();
    expect(rolls).not.toHaveBeenCalled();
  });

  it.each(["enhanced", "growth"] as const)("checks active %s Strength against a freshly loaded sheet before dice", async (kind) => {
    const { setEnhancedTraitSources } = await import("@/modules/power-uses/domain/enhanced-trait-session");
    const { setPersonalSizeSnapshot } = await import("@/modules/power-uses/domain/personal-size-session");
    const power = { powerId: kind, maintainedRound: 1 };
    const scene = kind === "enhanced"
      ? setEnhancedTraitSources(session(), "actor", [{ ...power, kind: "ability", pointsPerRank: 2,
        additions: [{ traitId: "FOR", rank: 2 }] }])
      : setPersonalSizeSnapshot(session(), "actor", { ...power, effect: "crescimento", rank: 2, normalSizeRank: -2 });
    const withStrength = (strength: number): CharacterDocument => {
      const actor = character("actor");
      return { ...actor, powers: [], skills: [], attributes: actor.attributes.map((attribute) => ({
        ...attribute, value: attribute.id === "FOR" ? strength : attribute.id === "LUT" ? 10 : attribute.value,
      })) };
    };
    const list = (actor: CharacterDocument) => listCharacterDamageAttackOptions(actor, {
      session: scene, actorId: "actor", includeOrdinaryUnarmed: true,
    });
    expect(list(withStrength(8))).toMatchObject([{ powerId: unarmedId, rank: 10 }]);
    expect(list(withStrength(9))).toEqual([]);
    const roll = vi.fn(() => 15);
    expect(() => executeCharacterDamageAttack(closeScene(), scene, {
      actorId: "actor", targetId: "target", powerId: unarmedId, effectId: "dano",
      actorCharacter: withStrength(9), targetCharacter: character("target"),
    }, roll)).toThrow();
    expect(roll).not.toHaveBeenCalled();
  });

  it("adds Enhanced Fighting and the matching specialization, without accepting an unsupported custom trait grant", async () => {
    const { setEnhancedTraitSources } = await import("@/modules/power-uses/domain/enhanced-trait-session");
    const unarmed = skill("Desarmado", 3);
    expect(() => setEnhancedTraitSources(session(), "actor", [{ powerId: "forged-skill", kind: "skill", pointsPerRank: 0.5,
      maintainedRound: 1, additions: [{ traitId: unarmed.id, rank: 2 }] }])).toThrow();
    const scene = setEnhancedTraitSources(session(), "actor", [{ powerId: "expert", kind: "ability", pointsPerRank: 2,
      maintainedRound: 1, additions: [{ traitId: "LUT", rank: 2 }] }]);
    const actor = { ...character("actor"), powers: [], skills: [unarmed] };
    const values = [12, 5];
    const summary = executeCharacterDamageAttack(closeScene(), scene, {
      actorId: "actor", targetId: "target", powerId: unarmedId, effectId: "dano",
      actorCharacter: actor, targetCharacter: character("target"),
    }, () => values.shift()!).summary;
    expect(summary).toMatchObject({ attackTotal: 22 });
    expect(listCharacterDamageAttackOptions({ ...actor, skills: [{ ...unarmed, value: 13 }] },
      { session: scene, actorId: "actor", includeOrdinaryUnarmed: true })).toEqual([]);
  });
});

it("applies Prone Fighting to an adjacent target on the Damage attack path", () => {
  const base = session();
  const prone = applySessionEvent(base, {
    type: "apply-condition",
    condition: {
      id: "fall",
      participantId: "target",
      conditionId: "prone",
      label: "Caído",
      components: ["movement", "attack"],
    },
  }).state;
  const trained = applySessionEvent(prone, {
    type: "register-participant",
    participantId: "target",
    kind: "character",
    proneFighting: true,
  }).state;
  const power = damagePower();
  power.effects = power.effects.map((effect) => ({ ...effect, range: "perto" }));
  const request = {
    actorId: "actor",
    targetId: "target",
    powerId: "blast",
    effectId: "dano",
    actorCharacter: character("actor", power),
    targetCharacter: character("target"),
  };
  const roll = () => 12;
  const normal = executeCharacterDamageAttack(startedEncounter(), prone, request, roll);
  const fromTheGround = executeCharacterDamageAttack(startedEncounter(), trained, request, roll);
  expect(normal.summary.attackTotal).toBe(fromTheGround.summary.attackTotal + 5);
});

it("captures only a real direct miss against the same trickster, freezing the modifiers and consuming the trick", () => {
  const scene = recordRedirectTrick(startedEncounter(), "target", "actor", "ready");
  const request = {
    actorId: "actor", targetId: "target", powerId: "blast", effectId: "dano",
    actorCharacter: character("actor"), targetCharacter: character("target"), redirectSourceVersion: 3,
  };
  const missed = executeCharacterDamageAttack(scene, session(), request, () => 1);
  expect(missed.summary.outcome).toBe("miss");
  expect(wasTrickedForRedirect(missed.encounter, "actor", "target")).toBe(false);
  expect(missed.encounter.redirectAttackWindow).toMatchObject({
    attackerId: "actor", tricksterId: "target", allowedVersion: 4,
    damageRank: 5, attackModifier: 4, range: { rank: 5, range: "ranged" },
  });
  const hit = executeCharacterDamageAttack(scene, session(), request, () => 20);
  expect(hit.encounter.redirectAttackWindow).toBeUndefined();
  expect(wasTrickedForRedirect(hit.encounter, "actor", "target")).toBe(false);
  const ordinary = executeCharacterDamageAttack(startedEncounter(), session(), request, () => 1);
  expect(ordinary.encounter.redirectAttackWindow).toBeUndefined();
});

describe("Device-linked direct Damage", () => {
  it("hides and blocks old linked IDs before rolls, then restores attack with the same build", () => {
    const scene = startedEncounter();
    const baseline = session();
    const actor = character("actor");
    const target = character("target");
    const assets = [
      {
        id: "emitter",
        name: "Emissor",
        kind: "device" as const,
        pointCost: 0,
        linkedPowerIds: ["blast"],
      },
    ];
    const ids = new Set(["blast"]);
    const intent = {
      actorId: "actor",
      targetId: "target",
      powerId: "blast",
      effectId: "dano",
      actorCharacter: actor,
      targetCharacter: target,
    };
    const lost = adjudicateDeviceLifecycle(baseline, assets, ids, {
      participantId: "actor",
      assetId: "emitter",
      operation: "off-action-loss",
    });
    expect(
      listCharacterDamageAttackOptions(actor, {
        session: lost,
        actorId: "actor",
      }),
    ).toEqual([]);
    const roller = vi.fn(() => 18);
    expect(() =>
      executeCharacterDamageAttack(scene, lost, intent, roller),
    ).toThrow(/Device/);
    expect(roller).not.toHaveBeenCalled();
    const recovered = adjudicateDeviceLifecycle(lost, assets, ids, {
      participantId: "actor",
      assetId: "emitter",
      operation: "recover",
    });
    expect(
      listCharacterDamageAttackOptions(actor, {
        session: recovered,
        actorId: "actor",
      })[0].powerId,
    ).toBe("blast");
    expect(() =>
      executeCharacterDamageAttack(scene, recovered, intent, roller),
    ).not.toThrow();
    expect(roller).toHaveBeenCalled();
    expect(actor.powers[0].id).toBe("blast");
  });
});

describe("ground Charge", () => {
  const ranged = damagePower();
  const close = damagePower({
    effects: ranged.effects.map((effect) => ({ ...effect, range: "perto" })),
  });
  const attack = {
    actorId: "actor",
    targetId: "target",
    powerId: close.id,
    effectId: "dano",
    actorCharacter: character("actor", close),
    targetCharacter: character("target"),
    chargeDestination: { x: 28, y: 0 },
  };
  const at = (x: number) =>
    applyEncounterEvent(startedEncounter(), {
      type: "set-position",
      participantId: "target",
      position: { x, y: 0 },
    }).state;

  it.each([
    [12, "hit"],
    [2, "miss"],
  ] as const)(
    "uses −2, spends only one Standard action, and persists movement on %s (%s)",
    (roll, outcome) => {
      const initial = at(32);
      const result = executeCharacterDamageAttack(
        initial,
        session(),
        attack,
        () => roll,
      );
      expect(result.summary).toMatchObject({
        attackTotal: roll + 5 - 2,
        outcome,
      });
      expect(result.encounter.actionsByParticipant.actor).toMatchObject({
        standard: 0,
        move: 1,
      });
      expect(result.encounter.participants.actor.position).toEqual({
        x: 28,
        y: 0,
      });
      expect(initial.participants.actor.position).toEqual({ x: 0, y: 0 });
      const reloaded = JSON.parse(
        JSON.stringify(result.encounter),
      ) as typeof initial;
      expect(reloaded.lastCharge).toMatchObject({
        outcome,
        from: { x: 0, y: 0 },
        to: { x: 28, y: 0 },
      });
      expect(() =>
        executeCharacterDamageAttack(
          reloaded,
          result.session,
          {
            ...attack,
            chargeDestination: { x: 30, y: 0 },
          },
          () => 20,
        ),
      ).toThrow();
    },
  );

  it("rejects a bad path, unsupported ranged attack, too-long move, and a destination outside melee reach before rolling", () => {
    const roll = vi.fn(() => 12);
    const current = at(34);
    const invalid = [
      {
        request: { ...attack, chargeDestination: { x: 29, y: 2 } },
        reason: /linha reta/,
      },
      {
        request: { ...attack, actorCharacter: character("actor", ranged) },
        reason: /corpo a corpo/,
      },
      {
        request: { ...attack, chargeDestination: { x: 31, y: 0 } },
        reason: /30 pés/,
      },
      {
        request: { ...attack, chargeDestination: { x: 28, y: 0 } },
        reason: /fora de alcance/,
      },
    ];
    for (const { request, reason } of invalid) {
      expect(() =>
        executeCharacterDamageAttack(current, session(), request, roll),
      ).toThrow(reason);
    }
    expect(roll).not.toHaveBeenCalled();
    expect(current.actionsByParticipant.actor.standard).toBe(1);
    expect(current.participants.actor.position).toEqual({ x: 0, y: 0 });
  });

  it("honors blocked paths and movement conditions", () => {
    const initial = at(32);
    const blocked = applyEncounterEvent(initial, {
      type: "add-line-of-effect-blocker",
      blocker: { id: "wall", start: { x: 12, y: -2 }, end: { x: 12, y: 2 } },
    }).state;
    const roll = vi.fn(() => 12);
    expect(() =>
      executeCharacterDamageAttack(blocked, session(), attack, roll),
    ).toThrow(/obstáculo/);
    for (const [conditionId, error] of [
      ["impedido", /15 pés/],
      ["imovel", /não pode se deslocar/],
    ] as const) {
      const restricted = applySessionEvent(session(), {
        type: "apply-condition",
        condition: {
          id: conditionId,
          participantId: "actor",
          conditionId,
          label: conditionId,
          components: ["condition"],
        },
      }).state;
      expect(() =>
        executeCharacterDamageAttack(initial, restricted, attack, roll),
      ).toThrow(error);
    }
    expect(roll).not.toHaveBeenCalled();
  });
});

describe("operational session equipment", () => {
  function preparedSession() {
    let current = createSessionState();
    for (const participantId of ["actor", "target"] as const) {
      const id = participantId === "actor" ? "light-pistol" : "chain-mail";
      const preset = SESSION_EQUIPMENT_PRESETS[id];
      current = applySessionEvent(current, {
        type: "register-participant",
        participantId,
        kind: "character",
        equipmentAssets: [
          {
            id,
            kind: "equipment",
            name: preset.label,
            pointCost: preset.pointCost,
            profile: preset.profile,
          },
        ],
      }).state;
    }
    return current;
  }
  function position(targetX = 79) {
    return applyEncounterEvent(
      applyEncounterEvent(startedEncounter(), {
        type: "set-position",
        participantId: "actor",
        position: { x: 0, y: 0 },
      }).state,
      {
        type: "set-position",
        participantId: "target",
        position: { x: targetX, y: 0 },
      },
    ).state;
  }
  const actorCharacter = character("actor");
  const targetCharacter = character("target");
  const attack = {
    actorId: "actor",
    targetId: "target",
    powerId: "equipment-weapon:light-pistol",
    effectId: "dano",
    actorCharacter,
    targetCharacter,
  };
  function adjudicate(
    current: ReturnType<typeof preparedSession>,
    mode: "ready" | "out-of-ammo" | "resupply" | "put-away",
    participantId = "actor",
    assetId = "light-pistol",
  ) {
    return applySessionEvent(current, {
      type: "adjudicate-session-equipment",
      participantId,
      assetId,
      mode,
    }).state;
  }
  it.each(["FOR", "AGI"] as const)(
    "rejects a readied weapon before rolling when the construct still lacks %s",
    (absent) => {
      const armed = adjudicate(preparedSession(), "ready");
      const blocked = { ...armed, participants: { ...armed.participants, actor: {
        ...armed.participants.actor, noStamina: true,
        constructBasePair: "strength-agility" as const, absentAbilities: ["VIG", absent] as const,
      } } };
      const rolled = vi.fn(() => 15);
      expect(() => executeCharacterDamageAttack(position(), blocked, attack, rolled))
        .toThrow(/immobile construct/);
      expect(rolled).not.toHaveBeenCalled();
      expect(blocked.participants.actor.sessionEquipment).toEqual(armed.participants.actor.sessionEquipment);

      const restored = { ...blocked, participants: { ...blocked.participants, actor: {
        ...blocked.participants.actor, absentAbilities: ["VIG"] as const,
      } } };
      expect(executeCharacterDamageAttack(position(), restored, attack, rolled).summary.attackTotal).toBe(17);
    },
  );
  it("applies a cumulative damaged-gear check penalty without changing its Damage rank", () => {
    const armed = adjudicate(preparedSession(), "ready");
    const damage = { type: "damage-equipment", participantId: "actor", assetId: "light-pistol",
      mode: "circumstance-penalty", source: "gm-adjudication" } as const;
    const first = applySessionEvent(armed, damage).state;
    const twice = applySessionEvent(first, damage).state;
    expect(executeCharacterDamageAttack(position(), twice, attack, () => 15).summary)
      .toMatchObject({ attackTotal: 15, effectiveDamageRank: 3 });
    const patched = applySessionEvent(twice, {
      ...damage, type: "jury-rig-equipment", check: { skillId: "TECNOLOGIA", outcome: "success" }, source: "technology-check",
    }).state;
    expect(executeCharacterDamageAttack(position(), patched, attack, () => 15).summary)
      .toMatchObject({ attackTotal: 16, effectiveDamageRank: 3 });
    const expired = applySessionEvent(patched, {
      type: "expire-jury-rigged-equipment", participantId: "actor", assetId: "light-pistol", source: "scene-end",
    }).state;
    expect(executeCharacterDamageAttack(position(), expired, attack, () => 15).summary.attackTotal).toBe(15);
  });

  it("uses frozen profiles and canonical range, while dramatic ammo depletion survives reloading", () => {
    const roller = vi.fn(() => 15);
    const first = preparedSession();
    expect(() =>
      executeCharacterDamageAttack(position(), first, attack, roller),
    ).toThrow(/indisponível/);
    expect(roller).not.toHaveBeenCalled();
    const armed = adjudicate(first, "ready");
    expect(
      listCharacterDamageAttackOptions(actorCharacter, {
        session: armed,
        actorId: "actor",
      }),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ powerId: attack.powerId, rank: 3 }),
      ]),
    );
    const result = executeCharacterDamageAttack(
      position(),
      armed,
      attack,
      roller,
    );
    expect(result.summary.attackTotal).toBe(17);
    expect(result.summary.effectiveDamageRank).toBe(3);
    expect(
      result.session.participants.actor.sessionEquipment?.depletedWeaponIds,
    ).toEqual([]);
    const depleted = JSON.parse(
      JSON.stringify(adjudicate(armed, "out-of-ammo")),
    ) as typeof armed;
    roller.mockClear();
    expect(() =>
      executeCharacterDamageAttack(position(), depleted, attack, roller),
    ).toThrow(/sem munição/);
    expect(roller).not.toHaveBeenCalled();
    expect(() =>
      executeCharacterDamageAttack(
        position(301),
        adjudicate(depleted, "resupply"),
        attack,
        roller,
      ),
    ).toThrow(/fora de alcance/);
    expect(roller).not.toHaveBeenCalled();
    expect(
      executeCharacterDamageAttack(
        position(),
        adjudicate(depleted, "resupply"),
        attack,
        roller,
      ).summary.outcome,
    ).toBe("hit");
    expect(() => adjudicate(armed, "ready", "target", "light-pistol")).toThrow(
      /não consta/,
    );
  });
  it("uses a custom game's own effect, projected Strength once, and intrinsic critical threshold", () => {
    const asset = {
      id: "fictional-close", kind: "equipment" as const, name: "Cetro de treino", pointCost: 3,
      profile: { kind: "weapon" as const, category: "melee" as const,
        effect: { effectId: "dano", rank: 2, strengthBased: true, strengthLimitRank: 3 }, criticalRange: 19 },
    };
    const initial = applySessionEvent(createSessionState(), {
      type: "register-participant", participantId: "target", kind: "character",
    }).state;
    const registered = applySessionEvent(initial, {
      type: "register-participant", participantId: "actor", kind: "character",
      equipmentAssets: [asset], equipmentBudgetVerified: true,
    }).state;
    const shot = { ...attack, powerId: "equipment-weapon:" + asset.id, actorCharacter: {
      ...actorCharacter, attributes: actorCharacter.attributes.map((a) =>
        a.id === "FOR" ? { ...a, value: 3 } : a),
    } };
    expect(listCharacterDamageAttackOptions(shot.actorCharacter, { session: registered, actorId: "actor" }))
      .not.toContainEqual(expect.objectContaining({ powerId: shot.powerId }));
    const ready = adjudicate(registered, "ready", "actor", asset.id);
    expect(listCharacterDamageAttackOptions(shot.actorCharacter, { session: ready, actorId: "actor" }))
      .toContainEqual(expect.objectContaining({ powerId: shot.powerId, range: "close", rank: 5 }));
    expect(executeCharacterDamageAttack(position(1), ready, shot, () => 19).summary)
      .toMatchObject({ effectiveDamageRank: 5, criticalHit: true });
    const damaged = applySessionEvent(ready, {
      type: "damage-equipment", participantId: "actor", assetId: asset.id,
      mode: "feature-loss", source: "gm-adjudication",
    }).state;
    expect(damaged.participants.actor.equipmentAssets).toEqual([asset]);
    expect(() => executeCharacterDamageAttack(position(1), damaged, shot, () => 19)).toThrow(/indisponível/);
    const roll = vi.fn(() => 19);
    const tooStrong = { ...shot.actorCharacter, attributes: shot.actorCharacter.attributes.map((attribute) =>
      attribute.id === "FOR" ? { ...attribute, value: 4 } : attribute) };
    expect(listCharacterDamageAttackOptions(tooStrong, { session: ready, actorId: "actor" }))
      .not.toContainEqual(expect.objectContaining({ powerId: shot.powerId }));
    expect(() => executeCharacterDamageAttack(position(1), ready, { ...shot, actorCharacter: tooStrong }, roll))
      .toThrow(/limite de Força/);
    expect(() => executeCharacterDamageAttack(position(1), ready, { ...shot, actorCharacter: {
      ...shot.actorCharacter, status: { ...shot.actorCharacter.status, powerLevel: 2 },
    } }, roll)).toThrow(/Nível de Poder/);
    expect(roll).not.toHaveBeenCalled();
  });

  it("executes a readied certified catalog copy and never offers an assisted catalog feature as an attack", () => {
    const template = createAssetFromCatalog("midnight-practice-emitter", "catalog-test-emitter")!;
    const narrative = createAssetFromCatalog("midnight-field-beacon", "catalog-test-beacon")!;
    const sheet = { ...actorCharacter, assets: [template, narrative],
      advantages: [{ id: "catalog-equipment", advantageId: "equipamento", ranks: 1 }] };
    const targetOnly = applySessionEvent(createSessionState(), {
      type: "register-participant", participantId: "target", kind: "character",
    }).state;
    const registered = applySessionEvent(targetOnly, createCharacterEncounterSessionRegistration("actor", sheet)).state;
    const ready = adjudicate(registered, "ready", "actor", template.id);
    const powerId = "equipment-weapon:" + template.id;
    const options = listCharacterDamageAttackOptions(sheet, { session: ready, actorId: "actor" });
    expect(options).toContainEqual(expect.objectContaining({ powerId, rank: 2, range: "ranged" }));
    expect(options).not.toContainEqual(expect.objectContaining({ powerId: "equipment-weapon:" + narrative.id }));
    expect(executeCharacterDamageAttack(position(), ready, { ...attack, powerId, actorCharacter: sheet }, () => 18).summary)
      .toMatchObject({ outcome: "hit", effectiveDamageRank: 2 });
    expect(ready.participants.actor.equipmentAssets).toEqual([template, narrative]);
  });

  it("armor takes the larger Protection, respects PL and becomes usable again after repair", () => {
    const first = preparedSession();
    const armored = adjudicate(first, "ready", "target", "chain-mail");
    const resistance = (session: typeof first, owner = targetCharacter) =>
      createCharacterSavingThrowModifier({
        character: owner,
        save: "resistencia",
        session,
        participantId: "target",
      }).value;
    expect(resistance(first)).toBe(2);
    expect(resistance(armored)).toBe(5);
    const protection = damagePower({
      id: "protection",
      rank: 4,
      effects: [
        {
          id: "protecao",
          name: "Proteção",
          baseCost: 1,
          description: "",
          category: "defesa",
          range: "pessoal",
          action: "nenhuma",
          duration: "permanente",
        },
      ],
    });
    expect(
      resistance(armored, { ...targetCharacter, powers: [protection] }),
    ).toBe(6);
    expect(
      resistance(armored, {
        ...targetCharacter,
        status: { powerLevel: 3, extraPoints: 0 },
      }),
    ).toBe(2);
    const broken = applySessionEvent(armored, {
      type: "damage-equipment",
      participantId: "target",
      assetId: "chain-mail",
      mode: "feature-loss",
      source: "gm-adjudication",
    }).state;
    expect(resistance(broken)).toBe(2);
    const repaired = applySessionEvent(broken, {
      type: "repair-equipment",
      participantId: "target",
      assetId: "chain-mail",
      check: { skillId: "TECNOLOGIA", outcome: "success" },
      source: "technology-check",
    }).state;
    expect(resistance(repaired)).toBe(5);
  });
});

describe("character Damage encounter integration", () => {
  it("lists only supported ordinary Damage variants", () => {
    const supported = damagePower();
    const area = damagePower({
      id: "area",
      modifiers: [
        {
          id: "area-1",
          modifierId: "area",
          modifier: {
            id: "area",
            name: "Área",
            type: "extra",
            costPerRank: 1,
            description: "",
          },
        },
      ],
    });
    const actor = character("actor", supported);
    actor.powers.push(area);
    expect(listCharacterDamageAttackOptions(actor)).toEqual([
      {
        powerId: "blast",
        effectId: "dano",
        label: "Rajada",
        rank: 5,
        range: "ranged",
      },
    ]);
  });

  it("keeps Multiattack powers out of the ordinary single-target boundary", () => {
    const multiattack = damagePower({
      modifiers: [
        {
          id: "multiattack-1",
          modifierId: "multiataque",
          modifier: {
            id: "multiataque",
            name: "Multiataque",
            type: "extra",
            costPerRank: 1,
            description: "",
          },
        },
      ],
    });

    expect(listCharacterDamageAttackOptions({ powers: [multiattack] })).toEqual(
      [],
    );
  });

  it("keeps Split powers out of the ordinary single-target boundary", () => {
    const split = damagePower({
      modifiers: [
        {
          id: "split-1",
          modifierId: "dividido",
          modifier: {
            id: "dividido",
            name: "Dividido",
            type: "extra",
            costPerRank: 1,
            description: "",
          },
        },
      ],
    });

    expect(listCharacterDamageAttackOptions({ powers: [split] })).toEqual([]);
  });

  it("applies a defensive Aid grant to actual Damage against only the named foe", () => {
    const attack = {
      actorId: "actor", targetId: "target", powerId: "blast", effectId: "dano",
      actorCharacter: character("actor", damagePower()), targetCharacter: character("target"),
    };
    const grant = (foe: string) => applySessionEvent(session(), {
      type: "apply-temporary-modifier",
      modifier: { id: "demo-aid", participantId: "target", label: "Auxílio", value: 5,
        appliesTo: ["defesa"], appliesToDescriptors: [foe], source: "aid", duration: { kind: "turns", remaining: 1 } },
    }).state;
    expect(executeCharacterDamageAttack(startedEncounter(), grant("actor"), attack, () => 12)
      .summary).toMatchObject({ defenseClass: 18, outcome: "miss" });
    expect(executeCharacterDamageAttack(startedEncounter(), grant("other"), attack, () => 12)
      .summary).toMatchObject({ defenseClass: 13, outcome: "hit" });
  });

  it("derives Dexterity, Accurate, Dodge DC and persists engine Damage consequences", () => {
    const power = damagePower({
      modifiers: [
        {
          id: "accurate-1",
          modifierId: "acurado",
          modifier: {
            id: "acurado",
            name: "Acurado",
            type: "extra",
            costPerRank: 1,
            isFlat: true,
            description: "",
          },
          options: { rank: 2 },
        },
      ],
    });
    const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1);
    const result = executeCharacterDamageAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "blast",
        effectId: "dano",
        actorCharacter: character("actor", power),
        targetCharacter: character("target"),
      },
      roll,
    );

    expect(result.summary.outcome).toBe("hit");
    expect(result.summary.attackTotal).toBe(20); // d20 12 + DES 4 + Accurate 4
    expect(result.summary.defenseClass).toBe(13); // base Dodge 3 + 10
    expect(result.summary.resistance?.difficultyClass).toBe(20);
    expect(result.summary.resistance).toMatchObject({
      outcome: "failed",
      total: 3,
      difficultyClass: 20,
    });
    expect(result.summary.target.damageResistancePenalty).toBe(-1);
    expect(result.session.participants.target.damage).toBe(0);
    expect(result.session.participants.target.temporaryModifiers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: "damage-resistance",
          value: -1,
          appliesTo: ["salvamento"],
        }),
      ]),
    );
    expect(result.session.participants.target.conditions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          conditionId: "incapacitado",
          source: "damage-resistance",
        }),
      ]),
    );
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("matches the verified close-Damage profile to the existing execution boundary", () => {
    const power = damagePower();
    power.effects = [{ ...power.effects[0], range: "perto" }];
    const profile = reviewDirectDamageMember(power);
    expect(profile).toMatchObject({ cost: 5, rank: 5, resistanceDC: 20 });

    const encounter = startedEncounter();
    const closeEncounter = {
      ...encounter,
      participants: {
        ...encounter.participants,
        target: { ...encounter.participants.target, position: { x: 1, y: 0 } },
      },
    };
    const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(10);
    const result = executeCharacterDamageAttack(
      closeEncounter,
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: power.id,
        effectId: "dano",
        actorCharacter: character("actor", power),
        targetCharacter: character("target"),
      },
      roll,
    );
    expect(result.summary.resistance?.difficultyClass).toBe(
      profile?.resistanceDC,
    );
    expect(result.summary.effectiveDamageRank).toBe(profile?.rank);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("rejects attacks from a participant outside the active turn", () => {
    expect(() =>
      executeCharacterDamageAttack(startedEncounter(), session(), {
        actorId: "target",
        targetId: "actor",
        powerId: "blast",
        effectId: "dano",
        actorCharacter: character("target"),
        targetCharacter: character("actor"),
      }),
    ).toThrow(/active participant/i);
  });

  it("applies the Power Attack tradeoff to the attack and Toughness resistance", () => {
    const actor = character("actor");
    actor.attributes = actor.attributes.map((attribute) =>
      attribute.id === "DES" ? { ...attribute, value: 6 } : attribute,
    );
    actor.advantages = [
      {
        id: "advantage-power-attack",
        advantageId: "ataque_poderoso",
        ranks: 1,
      },
    ];
    const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1);

    const result = executeCharacterDamageAttack(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "blast",
        effectId: "dano",
        powerAttackPenalty: 5,
        actorCharacter: actor,
        targetCharacter: character("target"),
      },
      roll,
    );

    expect(result.summary).toMatchObject({
      powerAttackPenalty: 5,
      effectiveDamageRank: 10,
      attackTotal: 13,
      resistance: { difficultyClass: 25 },
    });
  });

  it("rejects a Power Attack tradeoff beyond the unowned advantage before rolling", () => {
    const encounter = startedEncounter();
    const sessionState = session();
    const beforeEncounter = structuredClone(encounter);
    const beforeSession = structuredClone(sessionState);
    const actor = character("actor");
    actor.attributes = actor.attributes.map((attribute) =>
      attribute.id === "DES" ? { ...attribute, value: 6 } : attribute,
    );
    const roll = vi.fn().mockReturnValue(12);

    expect(() =>
      executeCharacterDamageAttack(
        encounter,
        sessionState,
        {
          actorId: "actor",
          targetId: "target",
          powerId: "blast",
          effectId: "dano",
          powerAttackPenalty: 3,
          actorCharacter: actor,
          targetCharacter: character("target"),
        },
        roll,
      ),
    ).toThrow(/Power Attack tradeoff/i);
    expect(roll).not.toHaveBeenCalled();
    expect(encounter).toEqual(beforeEncounter);
    expect(sessionState).toEqual(beforeSession);
  });

  it("Power Attack posture persists across later Damage attacks until the actor's next turn", () => {
    const actor = character("actor");
    actor.attributes = actor.attributes.map((attribute) =>
      attribute.id === "DES" ? { ...attribute, value: 6 } : attribute,
    );
    actor.advantages = [
      {
        id: "advantage-power-attack",
        advantageId: "ataque_poderoso",
        ranks: 1,
      },
    ];
    const initialEncounter = startedEncounter();
    const initialSession = session();
    const firstRoll = vi.fn().mockReturnValueOnce(18).mockReturnValueOnce(20);
    const first = executeCharacterDamageAttack(
      initialEncounter,
      initialSession,
      {
        actorId: "actor",
        targetId: "target",
        powerId: "blast",
        effectId: "dano",
        powerAttackPenalty: 2,
        actorCharacter: actor,
        targetCharacter: character("target"),
      },
      firstRoll,
    );

    expect(first.encounter.participants.actor).toMatchObject({
      powerAttackManeuver: { penalty: 2 },
    });
    expect(first.summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveDamageRank: 7,
    });

    const secondEncounter = {
      ...first.encounter,
      actionsByParticipant: {
        ...first.encounter.actionsByParticipant,
        actor: {
          ...first.encounter.actionsByParticipant.actor!,
          standard: 1,
        },
      },
    };
    const secondRoll = vi.fn().mockReturnValueOnce(18).mockReturnValueOnce(20);
    const second = executeCharacterDamageAttack(
      secondEncounter,
      first.session,
      {
        actorId: "actor",
        targetId: "target",
        powerId: "blast",
        effectId: "dano",
        actorCharacter: actor,
        targetCharacter: character("target"),
      },
      secondRoll,
    );
    expect(second.summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveDamageRank: 7,
    });

    const conflictingEncounter = {
      ...second.encounter,
      actionsByParticipant: {
        ...second.encounter.actionsByParticipant,
        actor: {
          ...second.encounter.actionsByParticipant.actor!,
          standard: 1,
        },
      },
    };
    const beforeConflict = structuredClone(conflictingEncounter);
    const conflictRoll = vi.fn().mockReturnValue(18);
    expect(() =>
      executeCharacterDamageAttack(
        conflictingEncounter,
        second.session,
        {
          actorId: "actor",
          targetId: "target",
          powerId: "blast",
          effectId: "dano",
          powerAttackPenalty: 0,
          actorCharacter: actor,
          targetCharacter: character("target"),
        },
        conflictRoll,
      ),
    ).toThrow(/Power Attack cannot be changed/i);
    expect(conflictRoll).not.toHaveBeenCalled();
    expect(conflictingEncounter).toEqual(beforeConflict);
  });
});

describe("direct Damage spatial validation", () => {
  const request = {
    actorId: "actor",
    targetId: "target",
    powerId: "blast",
    effectId: "dano",
    actorCharacter: character("actor"),
    targetCharacter: character("target"),
  };

  it.each([
    [125, 0],
    [126, -2],
    [250, -2],
    [251, -5],
    [500, -5],
  ])("uses the correct attack modifier at %i feet", (distance, penalty) => {
    const state = startedEncounter();
    const target = {
      ...state.participants.target!,
      position: { x: distance, y: 0 },
    };
    const roller = vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(10);
    const result = executeCharacterDamageAttack(
      { ...state, participants: { ...state.participants, target } },
      session(),
      request,
      roller,
    );
    expect(result.summary.outcome).toBe("hit");
    expect(result.summary.attackTotal).toBe(19 + 4 + penalty);
    expect(result.summary.resistance?.difficultyClass).toBe(20);
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["actor", undefined, /Posicione o atacante/],
    ["target", { x: 5, y: 0, z: 1 }, /Posicione o alvo/],
    ["target", { x: 501, y: 0 }, /fora de alcance/],
  ] as const)(
    "rejects %s %j without rolling or modifying state",
    (id, position, error) => {
      const state = startedEncounter();
      const actorOrTarget = { ...state.participants[id]!, position };
      const updated = {
        ...state,
        participants: { ...state.participants, [id]: actorOrTarget },
      };
      const liveSession = session();
      const before = structuredClone({ updated, liveSession });
      const creature = vi.fn(() => 10);
      expect(() =>
        executeCharacterDamageAttack(updated, liveSession, request, creature),
      ).toThrow(error);
      expect(creature).not.toHaveBeenCalled();
      expect({ updated, liveSession }).toEqual(before);
    },
  );
});

describe("Direct Damage with Extra Effort Bonus", () => {
  const request = {
    actorId: "actor",
    targetId: "target",
    powerId: "blast",
    effectId: "dano",
    actorCharacter: character("actor"),
    targetCharacter: character("target"),
    extraEffortBonus: true as const,
  };

  it.each([
    [5, 7, 2, 13, "hit"],
    [5, 2, 2, 8, "miss"],
    [175, 9, 2, 13, "hit"],
    [325, 5, 3, 7, "miss"],
  ] as const)(
    "uses the canonical single-check delta at distance %d",
    (x, die, delta, total, outcome) => {
      const encounter = applyEncounterEvent(startedEncounter(), {
        type: "set-position",
        participantId: "target",
        position: { x, y: 0 },
      }).state;
      const result = executeCharacterDamageAttack(
        encounter,
        session(),
        request,
        () => die,
      );
      expect(result.summary).toMatchObject({
        extraEffortBonus: delta,
        attackTotal: total,
        outcome,
      });
      expect(result.session.participants.actor.extraEffort).toEqual({
        usedTurnKey: String(encounter.round) + ":actor",
        pendingFatigue: 1,
      });
      expect(result.session.participants.actor.conditions).toEqual([]);
      expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
      const roller = vi.fn(() => 20);
      expect(() =>
        executeCharacterDamageAttack(
          encounter,
          result.session,
          request,
          roller,
        ),
      ).toThrow(/indisponível/);
      expect(roller).not.toHaveBeenCalled();
    },
  );

  it("denies a stunned participant before consuming a die or fatigue", () => {
    const impaired = applySessionEvent(session(), {
      type: "apply-condition",
      condition: {
        id: "stunned",
        participantId: "actor",
        conditionId: "atordoado",
        label: "Atordoado",
        components: ["action"],
      },
    }).state;
    const roller = vi.fn(() => 20);
    expect(() =>
      executeCharacterDamageAttack(
        startedEncounter(),
        impaired,
        request,
        roller,
      ),
    ).toThrow(/indisponível/);
    expect(roller).not.toHaveBeenCalled();
    expect(impaired.participants.actor.extraEffort.pendingFatigue).toBe(0);
  });

  it("improves one existing +2 circumstance to +5", () => {
    const result = resolveEncounterDamageExtraEffort(
      startedEncounter(),
      session(),
      "actor",
      [{ label: "Ajuda", value: 2 }],
    );
    expect(result.modifier.value).toBe(3);
    expect(result.request).toMatchObject({
      mode: "increase-bonus",
      currentValue: 2,
    });
  });

  it("rejects an already-used Action benefit from the same ledger before rolling", () => {
    const encounter = startedEncounter();
    const withAction = applySessionEvent(session(), {
      type: "use-extra-effort",
      participantId: "actor",
      turnKey: String(encounter.round) + ":actor",
      benefit: "action",
    }).state;
    const roller = vi.fn(() => 20);
    expect(() =>
      executeCharacterDamageAttack(encounter, withAction, request, roller),
    ).toThrow(/indisponível/);
    expect(roller).not.toHaveBeenCalled();
  });
});

describe("Aim in direct character Damage", () => {
  const advance = { type: "advance-turn" } as const;
  function aimed(maintained = true) {
    let state = applyEncounterEvent(startedEncounter(), {
      type: "begin-aim",
      participantId: "actor",
    }).state;
    for (const step of [advance, advance])
      state = applyEncounterEvent(state, step).state;
    return maintained
      ? applyEncounterEvent(state, {
          type: "maintain-aim",
          participantId: "actor",
        }).state
      : state;
  }
  function request() {
    return {
      actorId: "actor",
      targetId: "target",
      powerId: "blast",
      effectId: "dano",
      actorCharacter: character("actor"),
      targetCharacter: character("target"),
    };
  }

  it("resolves purchased, preapproved Ultimate Aim without drawing an attack die or creating a critical", () => {
    const state = aimed();
    const input = request();
    input.actorCharacter.advantages = [{
      id: "ultimate", advantageId: "esforco_supremo", ranks: 1, ultimateEffortFocuses: [{ kind: "aim" }],
    }];
    const initial = session();
    const armed = executeUltimateEffort(state, initial, "actor", input.actorCharacter, { focus: { kind: "aim" } });
    expect(armed.participants.actor.heroPoints).toBe(1);
    const roller = vi.fn(() => 10);
    const result = executeCharacterDamageAttack(state, armed, input, roller);
    expect(result.summary).toMatchObject({ attackTotal: 29, criticalHit: false, outcome: "hit" });
    expect(roller).toHaveBeenCalledTimes(1); // resistance only
    expect(result.session.participants.actor.heroPoints).toBe(0);
    expect(result.session.fortuneScene?.ultimateAim).toEqual([]);
  });

  it("cannot use Ultimate Aim before maintaining last round's aim and does not grant an automatic hit", () => {
    const input = request();
    input.actorCharacter.advantages = [{
      id: "ultimate", advantageId: "esforco_supremo", ranks: 1, ultimateEffortFocuses: [{ kind: "aim" }],
    }];
    expect(() => executeUltimateEffort(aimed(false), session(), "actor", input.actorCharacter, { focus: { kind: "aim" } })).toThrow(/Mantenha/);
    const state = aimed();
    input.targetCharacter.defenses = { ...input.targetCharacter.defenses!, esquiva: 25 };
    const paid = executeUltimateEffort(state, session(), "actor", input.actorCharacter, { focus: { kind: "aim" } });
    const roller = vi.fn(() => 10);
    const result = executeCharacterDamageAttack(state, paid, input, roller);
    expect(result.summary).toMatchObject({ attackTotal: 29, criticalHit: false, outcome: "miss" });
    expect(roller).not.toHaveBeenCalled();
    expect(result.session.participants.actor.heroPoints).toBe(0);
  });

  it("spends the two stacked Extraordinary bonus steps only on the first eligible check", () => {
    const state = startedEncounter();
    const input = request();
    input.actorCharacter.advantages = [{ id: "extra", advantageId: "esforco_extraordinario", ranks: 1 }];
    // Keep enough standard budget for a second check after the first consumes the pending benefit.
    const withAction = applyEncounterEvent(state, { type: "grant-action", participantId: "actor", actionType: "standard", source: "extra-effort" }).state;
    const paid = executeExtraordinaryPair(withAction, session(), "actor", input.actorCharacter.advantages, ["bonus", "bonus"]);
    const first = executeCharacterDamageAttack(paid.encounter, paid.session, input, () => 10);
    expect(first.summary.extraEffortBonus).toBe(5);
    expect(first.session.participants.actor.extraEffort.pendingFatigue).toBe(2);
    expect(first.session.fortuneScene?.extraordinaryDamageBonus).toEqual([]);
    const later = executeCharacterDamageAttack(first.encounter, first.session, input, () => 10);
    expect(later.summary.extraEffortBonus).toBeUndefined();
  });

  it("adds the maintained bonus once and leaves resistance unchanged", () => {
    const state = aimed();
    const result = executeCharacterDamageAttack(
      state,
      session(),
      request(),
      () => 10,
    );
    expect(result.summary).toMatchObject({
      attackTotal: 19,
      resistance: { difficultyClass: 20 },
    });
    expect(result.encounter.participants.actor.aimManeuver).toBeUndefined();
    expect(state.participants.actor.aimManeuver).toBeDefined();
  });

  it("uses +5 for Improved Aim outside adjacency, even at short power range", () => {
    const base = aimed();
    const state = {
      ...base,
      participants: {
        ...base.participants,
        target: { ...base.participants.target, position: { x: 10, y: 0 } },
      },
    };
    const attack = request();
    attack.actorCharacter.advantages = [
      { id: "aim-adv", advantageId: "mira_aprimorada", ranks: 1 },
    ];
    const result = executeCharacterDamageAttack(
      state,
      session(),
      attack,
      () => 10,
    );
    expect(result.summary.attackTotal).toBe(19);
  });

  it.each([true, false])(
    "consumes the aim even on a miss, maintained=%s",
    (maintained) => {
      const result = executeCharacterDamageAttack(
        aimed(maintained),
        session(),
        request(),
        () => 1,
      );
      expect(result.summary).toMatchObject({
        outcome: "miss",
        attackTotal: maintained ? 10 : 5,
      });
      expect(result.encounter.participants.actor.aimManeuver).toBeUndefined();
    },
  );

  it.each([
    ["vulneravel", 12],
    ["indefeso", 10],
  ] as const)(
    "adds the defender's vulnerability without stacking or overriding %s",
    (conditionId, expected) => {
      let encounter = applyEncounterEvent(startedEncounter(), advance).state;
      encounter = applyEncounterEvent(encounter, {
        type: "begin-aim",
        participantId: "target",
      }).state;
      encounter = applyEncounterEvent(encounter, advance).state;

      const normalSession = session();
      expect(
        executeCharacterDamageAttack(
          encounter,
          normalSession,
          request(),
          () => 9,
        ).summary.defenseClass,
      ).toBe(12);
      const withAnotherSource = applySessionEvent(normalSession, {
        type: "apply-condition",
        condition: {
          id: "other",
          participantId: "target",
          conditionId,
          label: conditionId,
          components: ["defense"],
        },
      }).state;
      const result = executeCharacterDamageAttack(
        encounter,
        withAnotherSource,
        request(),
        () => 9,
      );
      expect(result.summary.defenseClass).toBe(expected);
      expect(
        result.session.participants.target.conditions.some(
          (c) => c.id === "other",
        ),
      ).toBe(true);
    },
  );
});

it("lowers defense only against the feinting actor and consumes the opening", () => {
  const before = startedEncounter();
  const encounter = {
    ...before,
    participants: {
      ...before.participants,
      actor: {
        ...before.participants.actor,
        feintManeuver: { targetId: "target", expiresAfterRound: 2 },
      },
    },
  };
  const request = {
    actorId: "actor",
    targetId: "target",
    powerId: "blast",
    effectId: "dano",
    actorCharacter: character("actor"),
    targetCharacter: character("target"),
  };
  expect(
    executeCharacterDamageAttack(before, session(), request, () => 8).summary
      .outcome,
  ).toBe("miss");
  const result = executeCharacterDamageAttack(
    encounter,
    session(),
    request,
    () => 8,
  );
  expect(result.summary).toMatchObject({ defenseClass: 12, outcome: "hit" });
  expect(result.encounter.participants.actor.feintManeuver).toBeUndefined();
  expect(
    result.session.participants.target.conditions.some(
      (entry) => entry.conditionId === "vulneravel",
    ),
  ).toBe(false);
});

describe("opening combat attack tradeoffs for direct Damage", () => {
  const makeRequest = () => ({
    actorId: "actor",
    targetId: "target",
    powerId: "blast",
    effectId: "dano",
    actorCharacter: {
      ...character("actor"),
      attributes: character("actor").attributes.map((attribute) =>
        ["DES", "AGI", "LUT"].includes(attribute.id) ? { ...attribute, value: 5 } : attribute,
      ),
    },
    targetCharacter: character("target"),
  });
  it("trades exactly two effect ranks for attack bonus and saves the choice on the hit", () => {
    const result = executeCharacterDamageAttack(startedEncounter(), session(), {
      ...makeRequest(), attackTradeoff: { maneuver: "accurate", amount: 2 },
    }, vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(1));
    expect(result.summary).toMatchObject({
      attackTotal: 19,
      effectiveDamageRank: 3,
      powerAttackPenalty: 0,
      resistance: { difficultyClass: 18 },
    });
    expect(result.session.participants.actor.attackTradeoffStance).toEqual({ maneuver: "accurate", amount: 2 });
  });
  it("rejects combining two incompatible selections before the first roll", () => {
    const rolls = vi.fn(() => 12);
    expect(() => executeCharacterDamageAttack(startedEncounter(), session(), {
      ...makeRequest(), attackTradeoff: { maneuver: "all-out", amount: 2 }, powerAttackPenalty: 1,
    }, rolls)).toThrow("Não combine");
    expect(rolls).not.toHaveBeenCalled();
  });
  it("rejects declaring a new direct tradeoff after Power Attack was persisted", () => {
    const state = session();
    const encounter = declarePowerAttackManeuver(startedEncounter(), "actor", 1, state);
    const roll = vi.fn(() => 12);
    expect(() => executeCharacterDamageAttack(encounter, state, {
      ...makeRequest(), attackTradeoff: { maneuver: "defensive", amount: 2 },
    }, roll)).toThrow("Não combine");
    expect(roll).not.toHaveBeenCalled();
    expect(encounter.participants.actor.powerAttackManeuver).toEqual({ penalty: 1 });
  });

  it("uses only the matching general attack and attack-specific critical advantages", () => {
    const request = makeRequest();
    request.actorCharacter.advantages = [
      { id: "close", advantageId: "ataque_corpo_a_corpo", ranks: 10 },
      { id: "ranged", advantageId: "ataque_a_distancia", ranks: 2 },
      {
        id: "critical", advantageId: "critico_aprimorado", ranks: 1,
        improvedCriticalAttack: { powerId: request.powerId, effectId: request.effectId },
      },
    ];
    const hit = executeCharacterDamageAttack(startedEncounter(), session(), request,
      vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(1));
    expect(hit.summary).toMatchObject({
      attackTotal: 26, criticalHit: true, resistance: { difficultyClass: 25 },
    });
    request.actorCharacter.advantages[2].improvedCriticalAttack = { powerId: "not-this-attack", effectId: "dano" };
    const ordinary = executeCharacterDamageAttack(startedEncounter(), session(), request,
      vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(1));
    expect(ordinary.summary).toMatchObject({
      attackTotal: 26, criticalHit: false, resistance: { difficultyClass: 20 },
    });
  });

  it("rejects excessive permanent attack plus rank before any die is rolled", () => {
    const request = makeRequest();
    request.actorCharacter.advantages = [
      { id: "ranged", advantageId: "ataque_a_distancia", ranks: 11 },
    ];
    const roll = vi.fn(() => 19);
    expect(() => executeCharacterDamageAttack(startedEncounter(), session(), request, roll))
      .toThrow(/Nível de Poder/);
    expect(roll).not.toHaveBeenCalled();
  });

  it("uses the active opposed defense total and adds Improved Defense only there", () => {
    const base = startedEncounter();
    const defended = { ...base, participants: {
      ...base.participants, target: { ...base.participants.target, defending: true as const },
    } };
    const request = makeRequest();
    request.targetCharacter = {
      ...request.targetCharacter,
      defenses: { ...request.targetCharacter.defenses!, esquiva: 4 },
      advantages: [{ id: "greater-defense", advantageId: "defesa_aprimorada", ranks: 1 }],
    };
    const dice = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(11);
    const blocked = executeCharacterDamageAttack(defended, session(), request, dice);
    expect(blocked.summary).toMatchObject({ outcome: "miss", defenseClass: 20, attackTotal: 16 });
    expect(dice).toHaveBeenCalledTimes(2);
  });

});

it("uses a purchased Ricochet over a verified two-leg path without bypassing concealment", () => {
  const base = startedEncounter();
  const map = {
    ...base,
    participants: { ...base.participants, target: { ...base.participants.target, position: { x: 8, y: 0 } } },
    lineOfEffectBlockers: [
      { id: "surface", start: { x: 0, y: 3 }, end: { x: 8, y: 3 } },
      { id: "direct-wall", start: { x: 4, y: -1 }, end: { x: 4, y: 1 } },
    ],
    directAttackVisibility: [{
      attackerId: "actor", targetId: "target",
      attackerPosition: { x: 0, y: 0 }, targetPosition: { x: 8, y: 0 },
      cover: "complete" as const, concealment: "partial" as const,
    }],
  };
  const ricochet = { id: "ricochet", modifierId: "ricochetear",
    modifier: { id: "ricochetear", type: "extra" as const, name: "Ricochetear", costPerRank: 1, description: "", isFlat: true },
  };
  const powered = damagePower({ modifiers: [ricochet] });
  const request = { actorId: "actor", targetId: "target", powerId: "blast", effectId: "dano",
    actorCharacter: character("actor", powered), targetCharacter: character("target") };
  const roll = vi.fn().mockReturnValue(15);
  expect(listCharacterDamageAttackOptions(request.actorCharacter)[0].ricochetBounces).toBe(1);
  expect(() => executeCharacterDamageAttack(map, session(), request, roll)).toThrow(/linha de efeito/i);
  const path = [{ surfaceId: "surface", point: { x: 4, y: 3 } }];
  expect(() => executeCharacterDamageAttack(map, session(), { ...request,
    actorCharacter: character("actor"), ricochetWaypoints: path }, roll)).toThrow(/disponíveis/);
  expect(roll).not.toHaveBeenCalled();
  const result = executeCharacterDamageAttack(map, session(), { ...request, ricochetWaypoints: path }, roll);
  expect(result.summary.outcome).toBe("hit");
  expect(result.summary.attackTotal).toBe(17); // 15 + Destreza 4 − ocultação 2
  expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  expect(roll).toHaveBeenCalledTimes(2);
});

describe("routine Damage against minions", () => {
  it("lets a non-minion opt into routine Damage without rolling the attack die", () => {
    const board = { ...startedEncounter(), minionParticipantIds: ["target"] };
    const dice = vi.fn(() => 1);
    const request = { actorId: "actor", targetId: "target", powerId: "blast", effectId: "dano",
      actorCharacter: character("actor", damagePower()), targetCharacter: character("target"), minionRoutine: true as const };
    expect(() => executeCharacterDamageAttack(startedEncounter(), session(), request, dice)).toThrow(/rotina/);
    expect(dice).not.toHaveBeenCalled();
    const result = executeCharacterDamageAttack(board, session(), request, dice);
    expect(result.summary).toMatchObject({ minionRoutine: true, outcome: "hit", criticalHit: false, attackTotal: 14 });
    expect(dice).toHaveBeenCalledTimes(1); // target resistance only
  });
});

describe("sheet specialization in the actual Damage roll", () => {
  function sheetFor(rank: number, link: string | null | undefined = "solar") {
    const sheet = character("actor", damagePower({
      rank,
      effectOptions: { dano: { attackProfileSkillId: link } },
    }));
    sheet.skills = [{
      id: "solar", name: "Rajadas solares", specialization: "Rajadas solares",
      parentId: "COMBATE_DISTANCIA", attribute: "DES", value: 4,
    }, {
      id: "throw", name: "Arremesso", specialization: "Arremesso",
      parentId: "COMBATE_DISTANCIA", attribute: "DES", value: 9,
    }];
    return sheet;
  }

  it("uses the chosen specialty at the exact NP limit without applying the unrelated skill", () => {
    const result = executeCharacterDamageAttack(startedEncounter(), session(), {
      actorId: "actor", targetId: "target", powerId: "blast", effectId: "dano",
      actorCharacter: sheetFor(12), targetCharacter: character("target"),
    }, () => 11);
    expect(result.summary.attackTotal).toBe(19);
    expect(result.summary.resistance?.difficultyClass).toBe(27);
  });

  it.each([[13, "solar", /Nível de Poder/], [12, "missing", /especialização/]] as const)(
    "rejects rank %i with profile %s before any roll", (rank, selection, error) => {
      const roller = vi.fn(() => 11);
      expect(() => executeCharacterDamageAttack(startedEncounter(), session(), {
        actorId: "actor", targetId: "target", powerId: "blast", effectId: "dano",
        actorCharacter: sheetFor(rank, selection), targetCharacter: character("target"),
      }, roller)).toThrow(error);
      expect(roller).not.toHaveBeenCalled();
    },
  );

  it("keeps permanent and temporary modifiers separate at the exact power level cap", () => {
    const makeRequest = (rank: number) => {
      const actor = sheetFor(rank);
      actor.attributes = actor.attributes.map((attribute) =>
        attribute.id === "DES" ? { ...attribute, value: 2 } : attribute,
      );
      actor.advantages = [{ id: "ranged", advantageId: "ataque_a_distancia", ranks: 1 }];
      actor.powers[0].modifiers = [{
        id: "accurate", modifierId: "acurado",
        modifier: {
          id: "acurado", name: "Acurado", description: "", type: "extra",
          costPerRank: 1, isFlat: true,
        },
      }];
      return { actorId: "actor", targetId: "target", powerId: "blast", effectId: "dano",
        actorCharacter: actor, targetCharacter: character("target") };
    };
    const boosted = setEnhancedTraitSources(session(), "actor", [{
      powerId: "boost", kind: "ability", pointsPerRank: 2, maintainedRound: 1,
      additions: [{ traitId: "DES", rank: 1 }],
    }]);
    const weakened = [["DES", 2], ["solar", 2]] as const;
    const affected = weakened.reduce((state, [traitId, points]) => applySessionEvent(state, {
      type: "apply-weakened-trait",
      weakenedTrait: { id: "weakened:" + traitId, participantId: "actor", traitId, points, maximum: 5 },
    }).state, boosted);
    const aided = applySessionEvent(boosted, {
      type: "apply-temporary-modifier",
      modifier: { id: "aid", participantId: "actor", label: "Aid", value: 2,
        appliesTo: ["ataque"], appliesToDescriptors: ["target"],
        consumption: "next-applicable-check", source: "aid" },
    }).state;

    // DEX 2 + Enhanced DEX 1 + specialty 4 + advantage 1 + Accurate 2 = 10.
    expect(executeCharacterDamageAttack(startedEncounter(), boosted, makeRequest(10), () => 11)
      .summary.attackTotal).toBe(21);
    expect(executeCharacterDamageAttack(startedEncounter(), affected, makeRequest(10), () => 11)
      .summary.attackTotal).toBe(18);
    expect(executeCharacterDamageAttack(startedEncounter(), aided, makeRequest(10), () => 11)
      .summary.attackTotal).toBe(23);

    const roll = vi.fn(() => 11);
    expect(() => executeCharacterDamageAttack(startedEncounter(), affected, makeRequest(11), roll))
      .toThrow(/excede 2/);
    expect(roll).not.toHaveBeenCalled();
  });

  it("preserves explicit base-only attacks without borrowing a skill", () => {
    const result = executeCharacterDamageAttack(startedEncounter(), session(), {
      actorId: "actor", targetId: "target", powerId: "blast", effectId: "dano",
      actorCharacter: sheetFor(12, null), targetCharacter: character("target"),
    }, () => 11);
    expect(result.summary.attackTotal).toBe(15);
  });
});
