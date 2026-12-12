import { randomUUID } from "node:crypto";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as applyEvent } from "../src/app/api/encounters/[encounterId]/events/route";
import { POST as placePiece } from "../src/app/api/encounters/[encounterId]/tabletop/route";
import { POST as readAccounts } from "../src/app/api/encounters/[encounterId]/tabletop/accounts/route";
import { GET as readPersonalPowers } from "../src/app/api/encounters/[encounterId]/personal-powers/route";
import { GET as readDamage, POST as attack } from "../src/app/api/encounters/[encounterId]/damage/route";
import { POST as interpose } from "../src/app/api/encounters/[encounterId]/interpose/route";
import { GET as readCure, POST as applyCure } from "../src/app/api/encounters/[encounterId]/cure/route";
import { GET as readAffliction, POST as applyAffliction } from "../src/app/api/encounters/[encounterId]/affliction/route";
import { GET as readWeaken, POST as applyWeaken } from "../src/app/api/encounters/[encounterId]/weaken/route";
import { GET as readNullify, POST as applyNullify } from "../src/app/api/encounters/[encounterId]/nullify/route";
import { GET as readArrays, POST as selectArray } from "../src/app/api/encounters/[encounterId]/dynamic-arrays/route";
import { tabletopGmTurnVersionHeader } from "../src/lib/tabletop-gm-turn-request";
import { EFFECTS } from "../src/lib/powers/effects";
import { applyEncounterEvent, createCharacterEncounterParticipantId } from "../src/modules/encounter-state";
import { createEncounterDocument } from "../src/services/repository/encounter-repo";
import { applySessionEvent } from "../src/modules/session-state";
import { getPowerConcentrationAfflictionCommandId } from "../src/modules/power-uses/domain/concentration-affliction-ledger";

const firebase = vi.hoisted(() => {
  const identities = new Set(["keeper", "other-admin", "guest", "nonmember", "placement-owner", "perspective-owner"]);
  const isAdmin = (uid: string) => uid === "keeper" || uid === "other-admin";
  return {
    getAdminDb: vi.fn(),
    verifyIdToken: async (uid: string) => {
      if (!identities.has(uid)) throw new Error("Invalid fixture identity");
      return { uid, admin: isAdmin(uid) };
    },
    getAdminAuth: () => ({
      getUser: async (uid: string) => {
        if (!identities.has(uid)) throw new Error("Unknown fixture account");
        return { uid, disabled: false, customClaims: { admin: isAdmin(uid) } };
      },
    }),
  };
});
vi.mock("@/lib/firebaseAdmin", () => firebase);

const integration = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;
const effect = (id: string) => JSON.parse(JSON.stringify(EFFECTS.find((entry) => entry.id === id)));

integration("hosted GM control of an active tabletop sheet", () => {
  let app: ReturnType<typeof initializeApp>;
  let db: ReturnType<typeof getFirestore>;

  beforeAll(() => {
    if (!/^(localhost|127\.0\.0\.1):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? "")) {
      throw new Error("This fixture requires a loopback Firestore emulator");
    }
    const runId = randomUUID().slice(0, 8);
    app = initializeApp({ projectId: "demo-midnight-gm-" + runId }, "gm-active-" + runId);
    db = getFirestore(app);
    firebase.getAdminDb.mockReturnValue(db);
  }, 45000);
  afterAll(async () => { if (app) await deleteApp(app); });

  async function scenario(ownerId: "nonmember" | "placement-owner" | "perspective-owner" | "other-admin" | "keeper" | "guest", hidden = false, placed = true, withTarget = false) {
    const encounterId = "gm-active-sheet-" + randomUUID();
    const characterId = "sheet-" + randomUUID();
    const participantId = createCharacterEncounterParticipantId(ownerId, characterId);
    const targetCharacterId = "target-" + randomUUID();
    const targetId = createCharacterEncounterParticipantId("guest", targetCharacterId);
    const targetSheet = db.doc("users/guest/characters/" + targetCharacterId);
    const interposerCharacterId = "interposer-" + randomUUID();
    const interposerId = createCharacterEncounterParticipantId("placement-owner", interposerCharacterId);
    const interposerSheet = db.doc("users/placement-owner/characters/" + interposerCharacterId);
    const encounter = db.doc("encounters/" + encounterId);
    const owner = db.doc("users/" + ownerId);
    const sheet = owner.collection("characters").doc(characterId);
    const table = createEncounterDocument({
      title: "Synthetic cross-account table", tabletop: true,
      participants: placed ? [{ participantId, userId: ownerId, characterId, label: "Table piece", initiative: 10 },
        ...(withTarget ? [{ participantId: targetId, userId: "guest", characterId: targetCharacterId,
          label: "Synthetic target", initiative: 1 }, { participantId: interposerId, userId: "placement-owner",
          characterId: interposerCharacterId, label: "Synthetic interposer", initiative: 2 }] : [])] : [],
    }, encounterId, "keeper");
    let active = placed ? applyEncounterEvent(table.state, { type: "start-encounter" }).state : table.state;
    if (withTarget) {
      active = applyEncounterEvent(active, { type: "set-position", participantId, position: { x: 0, y: 0 } }).state;
      active = applyEncounterEvent(active, { type: "set-position", participantId: targetId, position: { x: 5, y: 0 } }).state;
      active = applyEncounterEvent(active, { type: "set-position", participantId: interposerId, position: { x: 5, y: 5 } }).state;
    }
    if (placed) expect(active.activeParticipantId).toBe(participantId);

    const batch = db.batch();
    batch.set(encounter, { ...table, participantUserIds: ["guest"], state: active });
    batch.set(owner, { displayName: "Fixture account", disabled: false });
    if (withTarget) batch.set(targetSheet, {
      userId: "guest", identity: { heroName: "Synthetic target" }, status: { powerLevel: 10 },
      powers: [{ id: "barrier", name: "Synthetic barrier", rank: 4, effects: [effect("protecao")],
        descriptors: ["energia"], modifiers: [] }],
    });
    if (withTarget) batch.set(interposerSheet, {
      userId: "placement-owner", identity: { heroName: "Synthetic interposer" }, status: { powerLevel: 10 },
      advantages: [{ id: "interpose-fixture", advantageId: "interpor", ranks: 1 }],
    });
    batch.set(sheet, {
      userId: ownerId, adminHidden: hidden, identity: { heroName: "Synthetic sheet" }, status: { powerLevel: 10 },
      powers: [{ id: "growth", name: "Synthetic growth", rank: 4,
        effects: [effect("crescimento")],
        descriptors: [], modifiers: [] }, { id: "punch", name: "Synthetic hit", rank: 4,
        effects: [effect("dano")],
        descriptors: [], modifiers: [] }, { id: "heal", name: "Synthetic heal", rank: 4,
        effects: [effect("cura")],
        descriptors: [], modifiers: [] },
      { id: "stun", name: "Synthetic stun", rank: 4, effects: [effect("aflicao")], descriptors: [], modifiers: [],
        effectOptions: { aflicao: { aflicaoResistencia: "vontade", aflicaoGrau1: "tonto", aflicaoGrau2: "atordoado", aflicaoGrau3: "incapacitado" } } },
      { id: "drain", name: "Synthetic drain", rank: 4, effects: [effect("enfraquecer")], descriptors: [], modifiers: [],
        effectOptions: { enfraquecer: { enfraquecerResistencia: "fortitude", enfraquecerAlvo: "forca" } } },
      { id: "nullify", name: "Synthetic nullify", rank: 4, effects: [effect("nulificar")], descriptors: ["energia"], modifiers: [] }],
    });
    await batch.commit();
    const context = { params: Promise.resolve({ encounterId }) };
    const post = async (
      handler: typeof applyEvent | typeof readAccounts | typeof placePiece | typeof interpose, uid: string, body: object, status: number,
    ) => {
      const response = await handler(new Request("http://localhost/tabletop", {
        method: "POST",
        headers: { Authorization: "Bearer " + uid, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }), context);
      const data = await response.json();
      expect(response.status, JSON.stringify(data)).toBe(status);
      return data;
    };

    return {
      characterId, participantId, encounter, owner, sheet, targetId, targetSheet, interposerId, interposerSheet,
      visible: () => post(readAccounts, "keeper", { action: "sheets", userId: ownerId }, 200),
      scoped: (expectedVersion = table.version) =>
        post(readAccounts, "keeper", { action: "gm-active-sheet", expectedVersion }, 200),
      perspective: (expectedVersion: number, uid = "keeper", status = 200) =>
        post(readAccounts, uid, { action: "gm-sheet-perspective", participantId, expectedVersion }, status),
      powers: async (uid: string, status: number) => {
        const result = await readPersonalPowers(new Request("http://localhost/personal-powers", {
          headers: { Authorization: "Bearer " + uid },
        }), context);
        const data = await result.json();
        expect(result.status, JSON.stringify(data)).toBe(status);
        if (status === 200) expect(result.headers.get("Cache-Control")).toBe("private, no-store");
        return data;
      },
      damage: async (uid: string, status: number, method: "GET" | "POST", version?: number) => {
        const result = await (method === "GET" ? readDamage : attack)(new Request("http://localhost/damage", {
          method, headers: { Authorization: "Bearer " + uid, ...(version === undefined ? {} : { [tabletopGmTurnVersionHeader]: String(version) }) },
          ...(method === "POST" ? { body: JSON.stringify({ targetId, powerId: "punch", effectId: "dano" }) } : {}),
        }), context);
        const data = await result.json();
        expect(result.status, JSON.stringify(data)).toBe(status);
        return data;
      },
      interpose: (command: object, status: number) => post(interpose, "keeper", command, status),
      interposeChoices: (expectedVersion: number, windowId: string) =>
        post(readAccounts, "keeper", { action: "gm-interpose-sheets", expectedVersion, windowId }, 200),
      cure: async (uid: string, status: number, method: "GET" | "POST") => {
        const result = await (method === "GET" ? readCure : applyCure)(new Request("http://localhost/cure", {
          method, headers: { Authorization: "Bearer " + uid, [tabletopGmTurnVersionHeader]: "1" },
          ...(method === "POST" ? { body: JSON.stringify({ targetId, powerId: "heal", effectId: "cura" }) } : {}),
        }), context);
        const data = await result.json();
        expect(result.status, JSON.stringify(data)).toBe(status);
        return data;
      },
      effect: async (family: "affliction" | "weaken" | "nullify", uid: string, status: number, method: "GET" | "POST") => {
        const handlers = { affliction: [readAffliction, applyAffliction], weaken: [readWeaken, applyWeaken], nullify: [readNullify, applyNullify] };
        const commands = { affliction: { powerId: "stun", effectId: "aflicao" },
          weaken: { powerId: "drain", effectId: "enfraquecer" },
          nullify: { powerId: "nullify", effectId: "nulificar", targetPowerId: "barrier", targetEffectId: "protecao" } };
        const result = await handlers[family][method === "GET" ? 0 : 1](new Request("http://localhost/" + family, {
          method, headers: { Authorization: "Bearer " + uid, [tabletopGmTurnVersionHeader]: "1" },
          ...(method === "POST" ? { body: JSON.stringify({ targetId, ...commands[family] }) } : {}),
        }), context);
        const data = await result.json();
        expect(result.status, JSON.stringify(data)).toBe(status);
        return data;
      },
      array: async (uid: string, status: number, input?: object) => {
        const result = await (input ? selectArray : readArrays)(new Request("http://localhost/dynamic-arrays", {
          method: input ? "POST" : "GET", headers: { Authorization: "Bearer " + uid, [tabletopGmTurnVersionHeader]: "1" },
          ...(input ? { body: JSON.stringify(input) } : {}),
        }), context);
        const data = await result.json();
        expect(result.status, JSON.stringify(data)).toBe(status);
        return data;
      },
      defend: (uid: string, status: number, expectedVersion = table.version) =>
        post(applyEvent, uid, { event: { type: "begin-defend", participantId, expectedVersion } }, status),
      grow: (uid: string, status: number, expectedVersion = table.version) =>
        post(applyEvent, uid, { event: { type: "manage-personal-size", powerId: "growth", operation: "activate", participantId, expectedVersion } }, status),
      event: (uid: string, event: object, status: number) => post(applyEvent, uid, { event }, status),
      place: (uid: string, status: number) => post(placePiece, uid, {
        type: "add-account-sheet", userId: ownerId, characterId, position: { x: 10, y: 0 },
        expectedVersion: table.version,
      }, status),
      start: () => post(applyEvent, "keeper", { event: { type: "start-encounter", combatantIds: [participantId] } }, 200),
      before: (await encounter.get()).data(),
    };
  }

  it("lets a GM but not a regular member act on an eligible active nonmember sheet", async () => {
    const fixture = await scenario("nonmember");
    expect(await fixture.visible()).toMatchObject({ sheets: [{ characterId: fixture.characterId }] });
    expect(await fixture.scoped()).toEqual({ participantId: fixture.participantId });
    expect(await fixture.scoped(2)).toEqual({ participantId: null });
    await fixture.defend("guest", 403);
    await fixture.defend("keeper", 403, 2);
    expect((await fixture.encounter.get()).data()).toEqual(fixture.before);

    const sheet = (await fixture.sheet.get()).data();
    const owner = (await fixture.owner.get()).data();
    await fixture.defend("keeper", 200);
    const persisted = (await fixture.encounter.get()).data();
    expect(persisted).toMatchObject({
      adminId: "keeper", participantUserIds: ["guest"], version: 2,
      state: { participants: { [fixture.participantId]: { userId: "nonmember", defending: true } } },
    });
    expect((await fixture.sheet.get()).data()).toEqual(sheet);
    expect((await fixture.owner.get()).data()).toEqual(owner);
  }, 45000);

  it("offers a persistent placed nonmember in a free scene, then revalidates the sheet and scopes Defend", async () => {
    const fixture = await scenario("perspective-owner", false, false);
    expect(await fixture.perspective(1)).toEqual({ participantId: null });
    await fixture.place("keeper", 200);
    const placed = (await fixture.encounter.get()).data();
    expect(await fixture.perspective(2)).toEqual({ participantId: fixture.participantId });
    expect(await fixture.perspective(1)).toEqual({ participantId: null });
    await fixture.perspective(2, "guest", 403);
    await fixture.sheet.update({ adminHidden: true });
    expect(await fixture.perspective(2)).toEqual({ participantId: null });
    expect((await fixture.encounter.get()).data()).toEqual(placed);
    await fixture.sheet.update({ adminHidden: false });
    await fixture.start();
    expect(await fixture.perspective(3)).toEqual({ participantId: fixture.participantId });
    expect(await fixture.scoped(3)).toEqual({ participantId: fixture.participantId });
    await fixture.defend("keeper", 200, 3);
    expect((await fixture.encounter.get()).data()).toMatchObject({
      adminId: "keeper", participantUserIds: ["guest"], version: 4,
      state: { participants: { [fixture.participantId]: { userId: "perspective-owner", defending: true } } },
    });
  }, 45000);

  it("discovers and places a nonmember sheet, starts its turn, and applies scoped Defend", async () => {
    const fixture = await scenario("placement-owner", false, false);
    expect(await fixture.visible()).toMatchObject({ sheets: [{ characterId: fixture.characterId }] });
    expect(await fixture.scoped()).toEqual({ participantId: null });
    await fixture.place("guest", 403);
    expect((await fixture.encounter.get()).data()).toEqual(fixture.before);

    const sheetBefore = (await fixture.sheet.get()).data();
    await fixture.place("keeper", 200);
    expect((await fixture.encounter.get()).data()).toMatchObject({
      participantUserIds: ["guest"], version: 2,
      state: { participants: { [fixture.participantId]: {
        characterId: fixture.characterId, userId: "placement-owner", position: { x: 10, y: 0 },
      } } },
    });
    await fixture.start();
    const started = (await fixture.encounter.get()).data();
    expect(started).toMatchObject({
      participantUserIds: ["guest"], version: 3,
      state: { started: true, activeParticipantId: fixture.participantId },
    });
    expect(await fixture.scoped(3)).toEqual({ participantId: fixture.participantId });
    await fixture.defend("keeper", 200, 3);
    expect((await fixture.encounter.get()).data()).toMatchObject({
      participantUserIds: ["guest"], version: 4,
      state: { participants: { [fixture.participantId]: { defending: true } } },
    });
    expect((await fixture.sheet.get()).data()).toEqual(sheetBefore);
  }, 45000);

  it("stops offering or applying a scoped action when the placed source becomes hidden or frozen", async () => {
    const fixture = await scenario("other-admin");
    expect(await fixture.scoped()).toEqual({ participantId: fixture.participantId });

    await fixture.sheet.update({ adminHidden: true });
    expect(await fixture.visible()).toEqual({ sheets: [] });
    expect(await fixture.scoped()).toEqual({ participantId: null });
    const hidden = await fixture.defend("keeper", 403);
    expect(Object.keys(hidden)).toEqual(["message"]);
    expect((await fixture.encounter.get()).data()).toEqual(fixture.before);

    await fixture.sheet.update({ adminHidden: false });
    await fixture.owner.update({ disabled: true });
    expect(await fixture.scoped()).toEqual({ participantId: null });
    expect(await fixture.defend("keeper", 403)).toEqual(hidden);
    expect((await fixture.encounter.get()).data()).toEqual(fixture.before);
  }, 45000);

  it("offers only eligible power choices to the GM and keeps the owner's hidden sheet usable", async () => {
    const other = await scenario("nonmember");
    const own = await scenario("keeper", true);
    const player = await scenario("guest");
    const powers = [{ powerId: "growth", name: "Synthetic growth", kind: "manage-personal-size" }];
    expect(await other.powers("keeper", 200)).toMatchObject({ powers });
    expect(await own.powers("keeper", 200)).toMatchObject({ powers });
    expect(await player.powers("guest", 200)).toMatchObject({ powers });
    await other.powers("guest", 403);

    await other.sheet.update({ adminHidden: true });
    const denied = await other.powers("keeper", 403);
    expect(denied).toEqual({ message: "As ações desta ficha não estão disponíveis." });
    await other.sheet.update({ adminHidden: false });
    await other.owner.update({ disabled: true });
    expect(await other.powers("keeper", 403)).toEqual(denied);
    expect((await other.encounter.get()).data()).toEqual(other.before);
  }, 45000);

  it("executes the same personal power as the owner and revalidates visibility at commit", async () => {
    const delegated = await scenario("nonmember");
    const owned = await scenario("guest", true);
    await delegated.grow("guest", 403);
    const originalSheet = (await delegated.sheet.get()).data();
    await delegated.powers("keeper", 200);
    await delegated.sheet.update({ adminHidden: true });
    await delegated.grow("keeper", 403);
    expect((await delegated.encounter.get()).data()).toEqual(delegated.before);
    await delegated.sheet.update({ adminHidden: false });
    await delegated.grow("keeper", 403, 2);
    await delegated.grow("keeper", 200);
    await owned.grow("guest", 200);

    const result = (await delegated.encounter.get()).data();
    const baseline = (await owned.encounter.get()).data();
    expect(result?.session.participants[delegated.participantId].activePersonalSize)
      .toEqual(baseline?.session.participants[owned.participantId].activePersonalSize);
    expect(result?.session.participants[delegated.participantId].activePersonalSize).toMatchObject({ powerId: "growth", rank: 4 });
    expect(result).toMatchObject({ version: 2, participantUserIds: ["guest"] });
    expect((await delegated.sheet.get()).data()).toEqual(originalSheet);
  }, 45000);

  it("only lets a verified GM offer and execute a versioned attack from the eligible sheet", async () => {
    const delegated = await scenario("nonmember", false, true, true);
    await delegated.damage("guest", 403, "GET", 1);
    await delegated.damage("keeper", 403, "POST");
    await delegated.damage("keeper", 409, "POST", 2);
    expect(await delegated.damage("keeper", 200, "GET", 1)).toMatchObject({
      options: { actorId: delegated.participantId, attacks: expect.arrayContaining([{ powerId: "punch",
        effectId: "dano", label: "Synthetic hit", rank: 4, range: "close" }]) },
    });
    await delegated.sheet.update({ adminHidden: true });
    const denial = await delegated.damage("keeper", 403, "GET", 1);
    expect(await delegated.damage("keeper", 403, "POST", 1)).toEqual(denial);
    expect((await delegated.encounter.get()).data()).toEqual(delegated.before);

    await delegated.sheet.update({ adminHidden: false });
    const sheet = (await delegated.sheet.get()).data();
    expect(await delegated.damage("keeper", 200, "POST", 1)).toMatchObject({ summary: {
      actorId: delegated.participantId, powerId: "punch", effectId: "dano",
    } });
    expect((await delegated.encounter.get()).data()).toMatchObject({ version: 2, participantUserIds: ["guest"],
      state: { actionsByParticipant: { [delegated.participantId]: { standard: 0 } } } });
    expect((await delegated.sheet.get()).data()).toEqual(sheet);
  }, 45000);

  it.each(["eligible", "hidden-attacker"] as const)(
    "revalidates delegated Interpose and allows combat to continue (%s)",
    async (mode) => {
      const scene = await scenario("nonmember", false, true, true);
      await scene.interpose({ command: "configure", version: 1, interposerId: scene.interposerId,
        allyId: scene.targetId, movementFeet: 30 }, 200);
      const random = vi.spyOn(Math, "random").mockReturnValue(0.9);
      let windowId: string;
      try {
        const hit = await scene.damage("keeper", 200, "POST", 2);
        expect(hit.summary).toMatchObject({ outcome: "hit", interposeWindowId: expect.any(String) });
        windowId = hit.summary.interposeWindowId;
      } finally { random.mockRestore(); }
      const privateSource = scene.encounter.collection("actionAuthority").doc("interpose");
      expect((await privateSource.get()).data()).toMatchObject({ windowId, ownerId: "nonmember" });
      const claim = { command: "claim", version: 3, windowId, interposerId: scene.interposerId };
      expect(await scene.interposeChoices(3, windowId)).toEqual({ participantIds: [scene.interposerId] });
      await scene.interposerSheet.update({ adminHidden: true });
      expect(await scene.interposeChoices(3, windowId)).toEqual({ participantIds: [] });
      await scene.interpose(claim, 403);
      await scene.interposerSheet.update({ adminHidden: false });
      if (mode === "hidden-attacker") await scene.sheet.update({ adminHidden: true });
      const before = (await scene.encounter.get()).data()!;
      await scene.interpose(claim, 200);
      const after = (await scene.encounter.get()).data()!;
      expect(after.version).toBe(4);
      expect(after.state.interposeWindow).toBeUndefined();
      expect((await privateSource.get()).exists).toBe(false);
      if (mode === "hidden-attacker") {
        expect(after.session).toEqual(before.session);
        expect(after.state.participants[scene.interposerId].position).toEqual(before.state.participants[scene.interposerId].position);
      } else {
        expect(after.state.interposeUsedRound[scene.interposerId]).toBe(after.state.round);
      }
    }, 45000,
  );

  it("offers and executes Cure from the eligible active sheet, without changing the owner", async () => {
    const scene = await scenario("nonmember", false, true, true);
    const document = (await scene.encounter.get()).data()!;
    const session = applySessionEvent(document.session, { type: "apply-condition", condition: {
      id: "target-staggered", participantId: scene.targetId, conditionId: "abatido",
      label: "Abatido", duration: { kind: "until-recovery" }, components: ["condition"],
    } }).state;
    await scene.encounter.update({ session });
    await scene.cure("guest", 403, "GET");
    expect(await scene.cure("keeper", 200, "GET")).toMatchObject({
      options: { actorId: scene.participantId, cures: expect.arrayContaining([expect.objectContaining({ powerId: "heal" })]) },
    });
    await scene.sheet.update({ adminHidden: true });
    await scene.cure("keeper", 403, "POST");
    expect((await scene.encounter.get()).data()?.session).toEqual(session);
    await scene.sheet.update({ adminHidden: false });
    const random = vi.spyOn(Math, "random").mockReturnValue(0.9);
    try { await scene.cure("keeper", 200, "POST"); }
    finally { random.mockRestore(); }
    const healed = (await scene.encounter.get()).data()!;
    expect(healed.session.participants[scene.targetId].conditions).toEqual([]);
    expect(healed).toMatchObject({ version: 2, participantUserIds: ["guest"] });
  }, 45000);

  it.each(["affliction", "weaken", "nullify"] as const)(
    "offers and executes %s through the eligible sheet; hidden sources never authorize execution",
    async (family) => {
      const scene = await scenario("nonmember", false, true, true);
      const powerId = { affliction: "stun", weaken: "drain", nullify: "nullify" }[family];
      expect(await scene.effect(family, "keeper", 200, "GET")).toMatchObject({
        options: { actorId: scene.participantId, attacks: expect.arrayContaining([expect.objectContaining({ powerId })]) },
      });
      await scene.effect(family, "guest", 403, "POST");
      await scene.sheet.update({ adminHidden: true });
      await scene.effect(family, "keeper", 403, "POST");
      expect((await scene.encounter.get()).data()).toEqual(scene.before);
      await scene.sheet.update({ adminHidden: false });
      if (family === "nullify") {
        await scene.targetSheet.update({ adminHidden: true });
        const lists = await scene.effect(family, "keeper", 200, "GET");
        expect(lists.options.targets.map(({ participantId }: { participantId: string }) => participantId)).not.toContain(scene.targetId);
        await scene.effect(family, "keeper", 403, "POST");
        await scene.targetSheet.update({ adminHidden: false });
      }
      const random = vi.spyOn(Math, "random").mockReturnValue(0.9);
      try { await scene.effect(family, "keeper", 200, "POST"); }
      finally { random.mockRestore(); }
      expect((await scene.encounter.get()).data()).toMatchObject({ version: 2, participantUserIds: ["guest"] });
    }, 45000,
  );

  it("allows a GM to end eligible concentration but denies stale or hidden follow-ups", async () => {
    const scene = await scenario("nonmember", false, true, true);
    const powers = (await scene.sheet.get()).data()!.powers;
    const modifierId = "concentracao-aflicao";
    await scene.sheet.update({ powers: powers.map((power: { id: string }) => power.id === "stun" ? {
      ...power, modifiers: [{ id: "con1", modifierId,
        modifier: { id: modifierId, name: "Concentração", type: "extra", costPerRank: 1, description: "" } }],
    } : power) });
    const random = vi.spyOn(Math, "random").mockReturnValue(0.9);
    try {
      const attack = await scene.effect("affliction", "keeper", 200, "POST");
      expect(attack.summary).toMatchObject({ outcome: "hit" });
    } finally { random.mockRestore(); }
    const afterAttack = (await scene.encounter.get()).data()!;
    expect(afterAttack.state.concentrationAfflictions).toHaveLength(1);
    const command = { type: "manage-affliction-concentration", participantId: scene.participantId,
      concentrationId: getPowerConcentrationAfflictionCommandId(afterAttack.state.concentrationAfflictions[0]),
      turnKey: afterAttack.state.round + ":" + scene.participantId, mode: "end", expectedVersion: 2 };
    await scene.event("guest", command, 403);
    await scene.sheet.update({ adminHidden: true });
    await scene.event("keeper", command, 403);
    expect((await scene.encounter.get()).data()).toEqual(afterAttack);
    await scene.sheet.update({ adminHidden: false });
    await scene.event("keeper", command, 200);
    const after = (await scene.encounter.get()).data()!;
    expect(after.state.concentrationAfflictions ?? []).toHaveLength(0);
    expect(after.session).toEqual(afterAttack.session);
  }, 45000);

  it("lets a GM delay the eligible active sheet without changing membership", async () => {
    const scene = await scenario("nonmember", false, true, true);
    const command = { type: "delay-turn", participantId: scene.participantId, expectedVersion: 1 };
    await scene.event("guest", command, 403);
    await scene.sheet.update({ adminHidden: true });
    await scene.event("keeper", command, 403);
    expect((await scene.encounter.get()).data()).toEqual(scene.before);
    await scene.sheet.update({ adminHidden: false });
    await scene.event("keeper", command, 200);
    const after = (await scene.encounter.get()).data()!;
    expect(after.state.activeParticipantId).not.toBe(scene.participantId);
    expect(after.participantUserIds).toEqual(["guest"]);
  }, 45000);

  it("lets a GM switch an alternate effect only in the tabletop session", async () => {
    const scene = await scenario("nonmember");
    const base = { id: "base", name: "Base effect", rank: 4, descriptors: ["energia"],
      effects: [effect("dano")], modifiers: [] };
    await scene.sheet.update({ powers: [{ ...base, alternatives: [{ ...base, id: "alt", name: "Alternative" }] }] });
    const command = { mode: "static", arrayId: "base", memberId: "alt", encounterVersion: 1 };
    expect(await scene.array("keeper", 200)).toMatchObject({ version: 1,
      staticArrays: [expect.objectContaining({ activeMemberId: "base", canSelect: true })] });
    await scene.array("guest", 403, command);
    await scene.sheet.update({ adminHidden: true });
    await scene.array("keeper", 403, command);
    expect((await scene.encounter.get()).data()).toEqual(scene.before);
    await scene.sheet.update({ adminHidden: false });
    const sheet = (await scene.sheet.get()).data();
    await scene.array("keeper", 200, command);
    await scene.array("keeper", 409, command);
    expect((await scene.encounter.get()).data()).toMatchObject({ version: 2, participantUserIds: ["guest"],
      state: { staticArraySelections: [{ actorId: scene.participantId, arrayId: "base", memberId: "alt" }] } });
    expect((await scene.sheet.get()).data()).toEqual(sheet);
  }, 45000);

  it("lets the GM use Recover for the eligible active nonmember without editing the sheet", async () => {
    const scene = await scenario("nonmember");
    const before = (await scene.encounter.get()).data()!;
    const session = applySessionEvent(before.session, { type: "apply-condition", condition: {
      id: "fixture-fatigue", participantId: scene.participantId, conditionId: "fatigado",
      label: "Fatigado", duration: { kind: "until-recovery" }, components: ["condition"],
    } }).state;
    await scene.encounter.update({ session });
    const command = { type: "recover-in-conflict", participantId: scene.participantId,
      expectedVersion: 1, choice: "fatigue" };
    await scene.event("guest", command, 403);
    await scene.sheet.update({ adminHidden: true });
    await scene.event("keeper", command, 403);
    await scene.sheet.update({ adminHidden: false });
    const sheet = (await scene.sheet.get()).data();
    await scene.event("keeper", command, 200);
    const document = (await scene.encounter.get()).data()!;
    expect(document.state.recoverUsedByParticipant[scene.participantId].choice).toBe("fatigue");
    expect(document.participantUserIds).toEqual(["guest"]);
    expect((await scene.sheet.get()).data()).toEqual(sheet);
  }, 45000);

  it.each(["keeper", "guest"] as const)(
    "preserves the ordinary owner path for %s",
    async (owner) => {
      const fixture = await scenario(owner, owner === "keeper");
      await fixture.defend(owner, 200);
      expect((await fixture.encounter.get()).data()).toMatchObject({
        version: 2, state: { participants: { [fixture.participantId]: { defending: true } } },
      });
    }, 30000,
  );
});
