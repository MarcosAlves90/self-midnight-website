import { GET as devicesFor, POST as deviceEvent } from "@/app/api/encounters/[encounterId]/devices/route";
import { projectCharacterToughness } from "@/modules/character-defense/domain/project-character-toughness";
import { getEquipmentEffectiveDamage } from "@/modules/equipment-lifecycle";
import { planAlternateEquipmentChange } from "@/modules/character-assets/domain/alternate-equipment";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { createCharacterEncounterSessionRegistration } from "@/modules/encounter-session-state/application/create-encounter-session";
import admin from "firebase-admin";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import { tabletopGmTurnVersionHeader } from "@/lib/tabletop-gm-turn-request";
import { disarmCharacter, disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { GET as readEncounter, POST as event } from "@/app/api/encounters/[encounterId]/events/route";
import { GET as damageOptions, POST as damage } from "@/app/api/encounters/[encounterId]/damage/route";
import { POST as account } from "@/app/api/encounters/[encounterId]/tabletop/accounts/route";

const project = "demo-midnight-scope-515";
const authHost = "127.0.0.1:19090";
const databaseHost = "127.0.0.1:18081";
const gm = "synthetic-gm";
const otherGm = "synthetic-second-gm";
const holder = "holder";
const guest = "actor";
const password = "Synthetic-only-midnight-515";
const tokens: Record<string, string> = {};
const visible = "scope-515-visible";
const own = "scope-515-own";
const member = "scope-515-member";
const gearTable = "scope-600-gear";
const assistedTable = "scope-600-assisted-gear";
const beltTable = "scope-601-belt";
const sceneGearTable = "scope-602-scene-gear";
const repairTable = "scope-602-repair";
const loanTable = "scope-602-loan";
const temporaryDefense = {
  id: "scoped-training-device", kind: "device", name: "Placa de treino", pointCost: 3,
  linkedPowerIds: ["training-plate"], deviceRemovability: "removable", deviceIndestructible: true,
} as const;
const temporaryProtection = { id: "training-plate", name: "Proteção de treino", rank: 3,
  effects: EFFECTS.filter(({ id }) => id === "protecao"), descriptors: [],
  modifiers: [{ id: "training-plate-removable", modifierId: "removivel", modifier: {
    id: "removivel", name: "Removível", description: "", type: "falha" as const, costPerRank: -1,
  }, options: { removableMode: "normal" as const, indestructible: true } }],
};
const gear = { id: "test-close", kind: "equipment", name: "Cetro de treino", pointCost: 3,
  profile: { kind: "weapon", category: "melee", effect: { effectId: "dano", rank: 2,
    strengthBased: true, strengthLimitRank: 4 }, criticalRange: 19 },
} as const;
const gearPower = "equipment-weapon:" + gear.id;
const activate = (version: number) => ({ type: "manage-personal-size", participantId: "actor", powerId: "growth",
  operation: "activate", expectedVersion: version });

type Route = (request: Request, context: { params: Promise<{ encounterId: string }> }) => Promise<Response>;

async function request(handler: Route, uid: string, id: string, body: object, version?: number) {
  if (!tokens[uid]) throw new Error("Missing synthetic local token");
  return handler(new Request("http://localhost/api/encounters/"+id, {
    method: "POST", headers: { Authorization: "Bearer "+tokens[uid], "Content-Type": "application/json",
      ...(version === undefined ? {} : { [tabletopGmTurnVersionHeader]: String(version) }) },
    body: JSON.stringify(body),
  }), { params: Promise.resolve({ encounterId: id }) });
}

async function expectStatus(response: Response, status: number) {
  expect(response.status, await response.clone().text()).toBe(status);
}

describe.skipIf(process.env.MIDNIGHT_SCOPE_EMULATOR !== "1")("synthetic accounts, real local Auth and Firestore for cross-account table turns", () => {
  beforeAll(async () => {
    if (process.env.FIREBASE_PROJECT_ID !== project ||
        process.env.FIREBASE_AUTH_EMULATOR_HOST !== authHost ||
        process.env.FIRESTORE_EMULATOR_HOST !== databaseHost)
      throw new Error("Refusing to run the test outside the isolated loopback demo emulators.");
    const auth = getAdminAuth();
    const db = getAdminDb();
    db.settings({ ignoreUndefinedProperties: true });
    for (const uid of [gm, otherGm, holder, guest]) {
      const email = uid+"@synthetic.invalid";
      await auth.createUser({ uid, email, password });
      if (uid === gm || uid === otherGm) await auth.setCustomUserClaims(uid, { admin: true });
      await db.collection("users").doc(uid).set({ displayName: uid });
      const res = await fetch("http://"+authHost+"/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic-only", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      });
      if (!res.ok) throw new Error("Local emulator sign-in returned "+res.status);
      const body = await res.json();
      if (typeof body.idToken !== "string") throw new Error("Local emulator failed to return a synthetic token");
      tokens[uid] = body.idToken;
    }
    const growth = { id: "growth", name: "Crescimento", rank: 4,
      effects: EFFECTS.filter(({ id }) => id === "crescimento"), modifiers: [], descriptors: [] };
    const blast = { id: "blast", name: "Rajada de teste", rank: 4,
      effects: EFFECTS.filter(({ id }) => id === "dano"), modifiers: [], descriptors: [] };
    const fixture = disarmFixture();
    await db.doc("users/"+guest+"/characters/"+fixture.actor.id).set({ ...fixture.actor,
      powers: [growth, blast, temporaryProtection], assets: [temporaryDefense],
      skills: [{ id: "TECNOLOGIA", name: "Tecnologia", attribute: "INT", value: 12, others: 0, onlyTrained: true }],
    });
    await db.doc("users/"+holder+"/characters/"+fixture.holder.id).set(fixture.holder);
    const owned = disarmCharacter(gm, 4, 6);
    await db.doc("users/"+gm+"/characters/"+owned.id).set({ ...owned, powers: [growth], adminHidden: true });
    const doc = { adminId: gm, title: "Mesa sintética", status: "active", version: 3, tabletop: true,
      state: fixture.encounter, session: fixture.session, participantUserIds: [holder],
      createdAt: new Date(0), updatedAt: new Date(0) };
    await db.doc("encounters/"+visible).set(doc);
    await db.doc("encounters/"+member).set({ ...doc, participantUserIds: [holder, guest] });
    for (const [table, funded] of [[gearTable, true], [assistedTable, false], [sceneGearTable, true]] as const) {
      const admitted = applySessionEvent(createSessionState(), createCharacterEncounterSessionRegistration("actor", {
        ...fixture.actor, assets: [gear], advantages: funded
          ? [{ id: "gear-funding", advantageId: "equipamento", ranks: 1 }] : [],
      })).state;
      const admittedActor = admitted.participants.actor;
      await db.doc("encounters/"+table).set({ ...doc, participantUserIds: [holder, guest],
        session: { ...fixture.session, participants: { ...fixture.session.participants,
          actor: table === sceneGearTable ? { ...admittedActor, heroPoints: 2 } : admittedActor,
        } },
      });
    }
    const repairParticipant = applySessionEvent(createSessionState(), createCharacterEncounterSessionRegistration("actor", {
      ...fixture.actor, assets: [gear], advantages: [{ id: "repair-test-funding", advantageId: "equipamento", ranks: 1 }],
    })).state.participants.actor;
    const repairSession = applySessionEvent({ ...fixture.session, participants: { ...fixture.session.participants, actor: repairParticipant } }, {
      type: "damage-equipment", participantId: "actor", assetId: gear.id, mode: "circumstance-penalty", source: "gm-adjudication",
    }).state;
    await db.doc("encounters/"+repairTable).set({ ...doc, session: repairSession, participantUserIds: [holder, guest] });
    await db.doc("encounters/"+loanTable).set({ ...doc, participantUserIds: [holder, guest] });
    const shield = { id: "turn-shield", kind: "equipment", name: "Escudo de treino", pointCost: 4,
      profile: { kind: "armor", category: "shield", activeDefenseBonus: 2 } } as const;
    const belt = planAlternateEquipmentChange([gear, shield], {
      groupId: "hero-belt", label: "Cinto de treino", memberIds: [gear.id, shield.id],
    });
    if (belt.status !== "ready") throw new Error("Fixture must have a canonical belt");
    const admittedBelt = applySessionEvent(createSessionState(), createCharacterEncounterSessionRegistration("actor", {
      ...fixture.actor, assets: [...belt.assets], advantages: [{ id: "belt-funding", advantageId: "equipamento", ranks: 1 }],
    })).state;
    await db.doc("encounters/"+beltTable).set({ ...doc, participantUserIds: [holder, guest],
      session: { ...fixture.session, participants: { ...fixture.session.participants,
        actor: admittedBelt.participants.actor,
      } },
    });
    await db.doc("encounters/"+own).set({ ...doc, state: { ...fixture.encounter, participants: {
      ...fixture.encounter.participants,
      actor: { ...fixture.encounter.participants.actor, userId: gm, characterId: owned.id },
    } } });
  }, 55000);

  afterAll(async () => {
    if (process.env.FIREBASE_PROJECT_ID === project &&
        process.env.FIREBASE_AUTH_EMULATOR_HOST === authHost && process.env.FIRESTORE_EMULATOR_HOST === databaseHost) {
      await Promise.all(admin.apps.filter((app) => app?.options.credential).map((app) => app?.delete()));
    }
  });

  it("adjudicates a temporary grant once and reconciles the same scene for a second account", async () => {
    const getFor = async (uid: string) => {
      const response = await readEncounter(new Request("http://localhost/api/encounters/" + sceneGearTable, {
        headers: { Authorization: "Bearer " + tokens[uid] },
      }), { params: Promise.resolve({ encounterId: sceneGearTable }) });
      await expectStatus(response, 200);
      return (await response.json()).encounter;
    };
    const adjudicate = (decision: "approved" | "denied", expectedVersion: number) => ({
      event: { type: "adjudicate-equipment-on-hand", participantId: "actor", assetId: gear.id, decision, expectedVersion },
    });
    const before = await getFor(holder);
    const original = before.session.participants.actor;
    const sheet = getAdminDb().doc("users/" + guest + "/characters/char-" + guest);
    const originalSheet = (await sheet.get()).data();
    expect(original.heroPoints).toBe(2);
    await expectStatus(await request(event, guest, sceneGearTable, adjudicate("approved", before.version)), 403);
    await expectStatus(await request(event, gm, sceneGearTable, adjudicate("approved", before.version - 1)), 409);
    await expectStatus(await request(event, gm, sceneGearTable, adjudicate("denied", before.version)), 200);
    expect(await getFor(guest)).toEqual(before);

    const response = await request(event, gm, sceneGearTable, adjudicate("approved", before.version));
    await expectStatus(response, 200);
    const approved = (await response.json()).encounter;
    expect(approved.version).toBe(before.version + 1);
    expect(approved.session.participants.actor).toMatchObject({ heroPoints: 1, onHandAssetIds: [gear.id] });
    expect((await getFor(holder)).session.participants.actor).toMatchObject({ heroPoints: 1, onHandAssetIds: [gear.id] });
    await expectStatus(await request(event, gm, sceneGearTable, adjudicate("approved", before.version)), 409);
    await expectStatus(await request(event, gm, sceneGearTable, adjudicate("approved", approved.version)), 200);
    expect((await getFor(holder)).version).toBe(approved.version);

    const stowed = await request(event, gm, sceneGearTable, { event: { type: "adjudicate-session-equipment",
      participantId: "actor", assetId: gear.id, mode: "put-away", expectedVersion: approved.version } });
    await expectStatus(stowed, 200);
    const carried = (await stowed.json()).encounter;
    expect(carried.session.participants.actor.sessionEquipment.stowedWeaponIds).toEqual([gear.id]);
    const expire = { event: { type: "expire-scene-equipment", expectedVersion: carried.version } };
    await expectStatus(await request(event, guest, sceneGearTable, expire), 403);
    await expectStatus(await request(event, gm, sceneGearTable, expire), 200);
    const next = await getFor(guest);
    expect(next.version).toBe(carried.version + 1);
    expect(next.session.participants.actor).toMatchObject({ heroPoints: 1, onHandAssetIds: [],
      sessionEquipment: { stowedWeaponIds: [] } });
    expect(next.session.participants.actor.equipmentAssets).toEqual(original.equipmentAssets);
    const draw = { event: { type: "draw-session-weapon", expectedVersion: next.version, participantId: "actor", assetId: gear.id } };
    await expectStatus(await request(event, guest, sceneGearTable, draw), 409);
    expect((await getFor(guest)).version).toBe(next.version);
    const renewed = await request(event, gm, sceneGearTable, adjudicate("approved", next.version));
    await expectStatus(renewed, 200);
    expect((await getFor(guest)).session.participants.actor).toMatchObject({ heroPoints: 0, onHandAssetIds: [gear.id] });
    expect((await sheet.get()).data()).toEqual(originalSheet);
  });

  it("rolls Technology on the scoped sheet, spends the standard action on failure and retains the damage", async () => {
    const body = { event: { type: "attempt-equipment-repair", participantId: "actor", assetId: gear.id,
      mode: "jury-rigged", damageMode: "circumstance-penalty", expectedVersion: 3, buildDifficulty: 90, tools: "proper" },
    };
    await expectStatus(await request(event, guest, repairTable, body), 403);
    await expectStatus(await request(event, gm, repairTable, { event: { ...body.event, expectedVersion: 2 } }), 409);
    const attempt = await request(event, gm, repairTable, body);
    await expectStatus(attempt, 200);
    const result = await attempt.json();
    expect(result.equipmentRepairAttempt).toEqual({ outcome: "failure", difficulty: 80, duration: { kind: "standard-action" } });
    expect(result.encounter.state.actionsByParticipant.actor.standard).toBe(0);
    expect(getEquipmentEffectiveDamage(result.encounter.session.equipmentLifecycle.actor, "actor", gear.id).circumstancePenalty).toBe(1);
    await expectStatus(await request(event, gm, repairTable, body), 409);
  });

  it("projects a loan for the borrower only and ends it when the GM removes the Device without a sheet write", async () => {
    const db = getAdminDb();
    const ownerRef = db.doc("users/"+guest+"/characters/char-"+guest);
    const before = (await ownerRef.get()).data();
    const body = { event: { type: "manage-device-protection-loan", operation: "lend", participantId: "actor",
      borrowerId: "holder", assetId: temporaryDefense.id, expectedVersion: 3 } };
    await expectStatus(await request(event, holder, loanTable, body), 403);
    const lent = await request(event, gm, loanTable, body);
    await expectStatus(lent, 200);
    const { encounter: after } = await lent.json();
    expect(after.session.deviceProtectionLoans).toMatchObject([{ lenderId: "actor", borrowerId: "holder", rank: 3 }]);
    const fixture = disarmFixture();
    const project = (session: typeof fixture.session, participantId: "actor" | "holder") => {
      const sheet = participantId === "actor" ? { ...fixture.actor, powers: [temporaryProtection] } : fixture.holder;
      return projectCharacterToughness({ ...sheet, session, powerLevel: 10, participantId });
    };
    expect(project(after.session, "actor").protection).toBe(0);
    expect(project(after.session, "holder").borrowedDevice).toMatchObject({ rank: 3, applied: true });
    const read = await readEncounter(new Request("http://localhost/api/encounters/" + loanTable, {
      headers: { Authorization: "Bearer " + tokens[holder] },
    }), { params: Promise.resolve({ encounterId: loanTable }) });
    await expectStatus(read, 200);
    expect((await read.json()).encounter.session.deviceProtectionLoans).toEqual(after.session.deviceProtectionLoans);
    await expectStatus(await request(event, gm, loanTable, body), 409);
    const list = async () => {
      const response = await devicesFor(new Request("http://localhost/devices?participantId=actor", {
        headers: { Authorization: "Bearer " + tokens[gm] },
      }), { params: Promise.resolve({ encounterId: loanTable }) });
      await expectStatus(response, 200);
      return response.json();
    };
    await ownerRef.update({ assets: [] }); // The owner changes their fictional inventory, not the encounter.
    let latestVersion = after.version;
    try {
      expect((await list()).devices).toMatchObject([{ id: temporaryDefense.id, loanBorrowerId: "holder" }]);
      const returned = await request(event, gm, loanTable, { event: { type: body.event.type,
        operation: "return", participantId: "actor", assetId: temporaryDefense.id, expectedVersion: latestVersion } });
      await expectStatus(returned, 200);
      const back = (await returned.json()).encounter;
      expect(back.session.deviceProtectionLoans).toEqual([]);
      expect(project(back.session, "holder").protection).toBe(0);
      expect((await list()).devices[0]).not.toHaveProperty("loanBorrowerId");

      await ownerRef.update({ assets: [temporaryDefense] });
      const second = await request(event, gm, loanTable, { event: { ...body.event, expectedVersion: back.version } });
      await expectStatus(second, 200);
      latestVersion = (await second.json()).encounter.version;
      await ownerRef.update({ assets: [] });
      const lifecycle = { participantId: "actor", assetId: temporaryDefense.id, expectedVersion: latestVersion };
      await expectStatus(await request(deviceEvent, gm, loanTable, { ...lifecycle, operation: "disabling-damage" }), 409);
      const lost = await request(deviceEvent, gm, loanTable, { ...lifecycle, operation: "off-action-loss" });
      await expectStatus(lost, 200);
      const removed = (await lost.json()).encounter;
      expect(removed.session.deviceProtectionLoans).toEqual([]);
      expect(project(removed.session, "holder").protection).toBe(0);
      expect(project(removed.session, "actor").protection).toBe(0);
      expect((await ownerRef.get()).data()?.assets).toEqual([]);
      await ownerRef.update({ assets: [temporaryDefense] });
      const recovery = await request(deviceEvent, gm, loanTable, { ...lifecycle, operation: "recover", expectedVersion: removed.version });
      await expectStatus(recovery, 200);
      expect(project((await recovery.json()).encounter.session, "actor").protection).toBe(3);
    } finally {
      await ownerRef.update({ assets: [temporaryDefense] });
    }
    expect((await ownerRef.get()).data()).toEqual(before);
  });

  it("runs a visible absent owner's turn, rejects another non-GM, and rechecks a newly hidden placed sheet", async () => {
    const db = getAdminDb();
    const original = db.doc("users/"+guest+"/characters/char-"+guest);
    const selection = { action: "gm-active-sheet", expectedVersion: 3 };
    const select = await request(account, gm, visible, selection);
    await expectStatus(select, 200);
    expect(await select.json()).toEqual({ participantId: "actor" });
    await expectStatus(await request(event, holder, visible, { event: activate(3) }), 403);
    const savedSheet = (await original.get()).data();
    const sized = await request(event, gm, visible, { event: activate(3) });
    await expectStatus(sized, 200);
    const afterSize = (await sized.json()).encounter;
    expect(afterSize.session.participants.actor.activePersonalSize?.powerId).toBe("growth");
    const attacked = await request(damage, gm, visible, { powerId: "blast", effectId: "dano", targetId: "holder" },
      afterSize.version);
    await expectStatus(attacked, 200);
    const afterAttack = (await attacked.json()).encounter;
    expect(afterAttack.state.actionsByParticipant.actor.standard).toBe(0);
    expect(afterAttack.participantUserIds).toEqual([holder]);
    expect(afterAttack.state.participants.actor.userId).toBe(guest);
    expect((await original.get()).data()).toEqual(savedSheet);

    await original.update({ adminHidden: true });
    const neutral = await request(account, otherGm, visible, { ...selection, expectedVersion: afterAttack.version });
    await expectStatus(neutral, 200);
    expect(await neutral.json()).toEqual({ participantId: null });
    const denied = await request(event, otherGm, visible, { event: { ...activate(afterAttack.version), operation: "end" } });
    await expectStatus(denied, 403);
    expect(JSON.stringify(await denied.json())).not.toContain(guest);
    expect((await db.doc("encounters/"+visible).get()).data()?.version).toBe(afterAttack.version);
    await expectStatus(await request(event, gm, visible, { event: { type: "advance-turn" } }), 200);
  }, 45000);

  it("keeps a normal table member's own sheet actions on the original permission path", async () => {
    const response = await request(event, guest, member, { event: activate(3) });
    await expectStatus(response, 200);
    const result = (await response.json()).encounter;
    expect(result.session.participants.actor.activePersonalSize?.powerId).toBe("growth");
    expect(result.participantUserIds).toEqual([holder, guest]);
  }, 25000);

  it("keeps an administrator's own hidden sheet usable but unavailable to another administrator", async () => {
    const body = { event: { type: "begin-defend", participantId: "actor", expectedVersion: 3 } };
    await expectStatus(await request(event, otherGm, own, body), 403);
    const response = await request(event, gm, own, body);
    await expectStatus(response, 200);
    expect((await response.json()).encounter.state.participants.actor.defending).toBeTruthy();
  }, 25000);
  it("keeps custom gear versioned, usable by its player, and durably unavailable after a GM damages it", async () => {
    const options = () => damageOptions(new Request(`http://localhost/api/encounters/${gearTable}/damage`, {
      headers: { Authorization: "Bearer " + tokens[guest] },
    }), { params: Promise.resolve({ encounterId: gearTable }) });
    const assertOptions = async (present: boolean) => {
      const response = await options();
      await expectStatus(response, 200);
      const attacks: { powerId: string; rank: number }[] = (await response.json()).options.attacks;
      const weapon = attacks.find((item) => item.powerId === gearPower);
      if (present) expect(weapon).toMatchObject({ powerId: gearPower, rank: 6 });
      else expect(weapon).toBeUndefined();
    };
    const observer = async () => {
      const response = await fetch(`http://${databaseHost}/v1/projects/${project}/databases/(default)/documents/encounters/${gearTable}`, {
        headers: { Authorization: "Bearer " + tokens[holder] },
      });
      await expectStatus(response, 200);
      return JSON.stringify((await response.json()).fields);
    };
    await assertOptions(false);
    const command = { event: { type: "adjudicate-session-equipment", mode: "ready",
      participantId: "actor", assetId: gear.id, expectedVersion: 3 } };
    await expectStatus(await request(event, guest, gearTable, command), 403);
    await expectStatus(await request(event, gm, assistedTable, command), 409);
    const assisted = (await getAdminDb().doc("encounters/" + assistedTable).get()).data();
    expect(assisted?.version).toBe(3);
    expect(assisted?.session.participants.actor.equipmentAssets).toEqual([gear]);
    const readied = await request(event, gm, gearTable, command);
    await expectStatus(readied, 200);
    expect((await readied.json()).encounter.version).toBe(4);
    expect(await observer()).toContain("readyWeaponIds");
    await assertOptions(true);
    await expectStatus(await request(event, gm, gearTable, {
      event: { ...command.event, mode: "put-away" },
    }), 409);
    await assertOptions(true);
    const turn = await request(damage, guest, gearTable, { powerId: gearPower, effectId: "dano", targetId: "holder" });
    await expectStatus(turn, 200);
    expect((await turn.json()).encounter.state.actionsByParticipant.actor.standard).toBe(0);
    const lost = await request(event, gm, gearTable, { event: { type: "damage-equipment",
      participantId: "actor", assetId: gear.id, mode: "feature-loss", source: "gm-adjudication" } });
    await expectStatus(lost, 200);
    expect((await lost.json()).encounter.session.participants.actor.equipmentAssets).toEqual([gear]);
    const after = await observer();
    expect(after).toContain("lostFeatureCount");
    expect(after).toContain("strengthLimitRank");
    await assertOptions(false);
  }, 45000);

  it("switches one readied belt option on the signed-in actor's turn, without granting another attack", async () => {
    const options = async () => {
      const response = await damageOptions(new Request(`http://localhost/api/encounters/${beltTable}/damage`, {
        headers: { Authorization: "Bearer " + tokens[guest] },
      }), { params: Promise.resolve({ encounterId: beltTable }) });
      await expectStatus(response, 200);
      const { attacks }: { attacks: { powerId: string }[] } = (await response.json()).options;
      return attacks.some(({ powerId }) => powerId === gearPower);
    };
    const choose = (assetId: string, expectedVersion: number) => ({
      event: { type: "switch-alternate-equipment", participantId: "actor", assetId, expectedVersion },
    });
    const ready = await request(event, gm, beltTable, { event: {
      type: "adjudicate-session-equipment", participantId: "actor", mode: "ready", assetId: gear.id, expectedVersion: 3,
    } });
    await expectStatus(ready, 200);
    const initial = (await ready.json()).encounter;
    expect(await options()).toBe(true);
    await expectStatus(await request(event, holder, beltTable, choose("turn-shield", initial.version)), 403);
    await expectStatus(await request(event, guest, beltTable, choose("turn-shield", 3)), 409);
    const switched = await request(event, guest, beltTable, choose("turn-shield", initial.version));
    await expectStatus(switched, 200);
    const current = (await switched.json()).encounter;
    expect(current.session.participants.actor.sessionEquipment.equippedShieldId).toBe("turn-shield");
    expect(current.state.actionsByParticipant.actor.standard).toBe(initial.state.actionsByParticipant.actor.standard);
    expect(current.session.participants.actor.heroPoints).toEqual(initial.session.participants.actor.heroPoints);
    expect(await options()).toBe(false);
    await expectStatus(await request(event, guest, beltTable, choose(gear.id, current.version)), 409);
    expect((await getAdminDb().doc("encounters/" + beltTable).get()).data()?.version).toBe(current.version);
    await expectStatus(await request(event, gm, beltTable, { event: { type: "advance-turn" } }), 200);
    const progressed = await request(event, gm, beltTable, { event: { type: "advance-turn" } });
    await expectStatus(progressed, 200);
    const next = (await progressed.json()).encounter;
    await expectStatus(await request(event, guest, beltTable, choose(gear.id, next.version)), 200);
    expect(await options()).toBe(true);
  }, 45000);

});
