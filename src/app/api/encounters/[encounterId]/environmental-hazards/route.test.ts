import { beforeEach, expect, it, vi } from "vitest";
import { resistanceCharacter, resistanceFixture } from "@/modules/encounter-session-state/application/extra-effort-resistance.fixture";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { changeEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import type { EncounterState } from "@/modules/encounter-state";
import { GET, POST } from "./route";

const mocks = vi.hoisted(() => ({ getAdminDb: vi.fn(), verifyIdToken: vi.fn(), erased: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => ({
  getAdminDb: mocks.getAdminDb, verifyIdToken: mocks.verifyIdToken,
}));
vi.mock("@/lib/account-erasure-write-guard", () => ({
  assertAccountNotUnderErasure: async () => {},
  assertAccountsNotUnderErasure: mocks.erased,
}));
vi.mock("@/lib/mappers/character-mapper", () => ({ mapFirestoreToCharacter: (_: string, row: unknown) => row }));

const encounterPath = "encounters/encounter-1";
const prepPath = "gmEncounterPrep/encounter-1";
const ledgerPath = prepPath + "/runtime/environmental-hazards";
const rows = new Map<string, Record<string, unknown>>();
let retry = false;
function snapshot(path: string) {
  return { id: path.split("/").at(-1), exists: rows.has(path), data: () => rows.get(path) };
}
function collection(path: string) {
  return { doc: (id: string) => ({
    path: path + "/" + id,
    get: async () => snapshot(path + "/" + id),
    collection: (name: string) => collection(path + "/" + id + "/" + name),
  }) };
}
function simulatedTransaction() {
  const queued: Array<() => void> = [];
  return { queued,
    get: async ({ path }: { path: string }) => snapshot(path),
    set: ({ path }: { path: string }, row: Record<string, unknown>) => queued.push(() => rows.set(path, row)),
    update: ({ path }: { path: string }, row: Record<string, unknown>) =>
      queued.push(() => rows.set(path, { ...rows.get(path), ...row })),
  };
}
beforeEach(() => {
  vi.restoreAllMocks();
  retry = false;
  rows.clear();
  rows.set(encounterPath, { ...resistanceFixture() });
  rows.set(prepPath, { campaignId: "campaign", npcs: [], obstacles: [
    { id: "gap", kind: "hazard", label: "Desnível de teste" },
    { id: "rope", kind: "challenge", label: "Ponte de teste" },
  ] });
  rows.set("users/owner-1/characters/char-target", { ...resistanceCharacter() });
  mocks.verifyIdToken.mockImplementation(async (uid: string) => ({ uid }));
  mocks.getAdminDb.mockReturnValue({ collection, runTransaction: async (fn: (tx: ReturnType<typeof simulatedTransaction>) => unknown) => {
    if (retry) await fn(simulatedTransaction());
    const actual = simulatedTransaction();
    const result = await fn(actual);
    actual.queued.forEach((write) => write());
    return result;
  } });
});
const context = { params: Promise.resolve({ encounterId: "encounter-1" }) };
const url = "http://localhost/api/encounters/encounter-1/environmental-hazards";
const start = { action: "start", operationId: "start", expectedVersion: 3,
  sourceId: "gap", participantId: "target", profile: { kind: "fall", distanceRank: 0 } };
const resolve = { action: "resolve", operationId: "resolve", expectedVersion: 4, exposureId: "start" };
const post = (body: unknown, uid = "admin") => POST(new Request(url, {
  method: "POST", headers: { Authorization: "Bearer " + uid }, body: JSON.stringify(body),
}), context);

it("restricts view and writes to the encounter GM, and rejects client results before a die or write", async () => {
  const die = vi.spyOn(Math, "random");
  expect((await GET(new Request(url), context)).status).toBe(401);
  expect((await GET(new Request(url, { headers: { Authorization: "Bearer owner-1" } }), context)).status).toBe(403);
  expect((await post(start, "owner-1")).status).toBe(403);
  expect((await post({ ...start, result: 20 })).status).toBe(400);
  expect((await post({ ...start, sourceId: "rope" })).status).toBe(409);
  expect(rows.get(encounterPath)?.version).toBe(3);
  expect(rows.has(ledgerPath)).toBe(false);
  expect(die).not.toHaveBeenCalled();
});

it("commits a private causal receipt and retries a verified roll only once", async () => {
  const die = vi.spyOn(Math, "random").mockReturnValue(0.99);
  const staged = await post(start);
  expect(staged.status, await staged.clone().text()).toBe(200);
  expect(die).not.toHaveBeenCalled();
  retry = true;
  const executed = await post(resolve);
  expect(executed.status, await executed.clone().text()).toBe(200);
  const result = await executed.json();
  expect(result).toMatchObject({ repeated: false, version: 5, receipt: { outcome: "resisted", difficulty: 19, total: 20 } });
  expect(die).toHaveBeenCalledTimes(1);
  expect(await (await post(resolve)).json()).toEqual({ ...result, repeated: true });
  expect(die).toHaveBeenCalledTimes(1);
  expect(rows.get(encounterPath)).not.toHaveProperty("hazards");
  expect(rows.get(ledgerPath)).toHaveProperty("exposures.start.status", "ended");
  expect(rows.get(encounterPath)?.version).toBe(5);
});

it("reuses the same die and the single highest Inspire on a Fortitude transaction retry", async () => {
  const f = resistanceFixture();
  rows.set(encounterPath, { ...f, session: { ...f.session!, fortuneScene: {
    inspirations: [
      { actorId: "primary", allyIds: ["target"], active: true, rank: 3 },
      { actorId: "secondary", allyIds: ["target"], active: true, rank: 2 },
      { actorId: "expired", allyIds: ["target"], active: false, rank: 5 },
    ],
  } } });
  expect((await post({ ...start, profile: { kind: "poison-damage", rank: 3 } })).status).toBe(200);
  retry = true;
  const die = vi.spyOn(Math, "random").mockReturnValue(0.55);
  const resolved = await post(resolve);
  expect(resolved.status, await resolved.clone().text()).toBe(200);
  const payload = await resolved.json();
  expect(payload).toMatchObject({ receipt: { difficulty: 18, total: 15, outcome: "failed" } });
  expect(die).toHaveBeenCalledTimes(1);
  expect(await (await post(resolve)).json()).toEqual({ ...payload, repeated: true });
  expect(die).toHaveBeenCalledTimes(1);
});

it("stores exactly one GM Chokehold and reports it ended immediately when the bound hold ends", async () => {
  const { encounter, session, actor, holder } = disarmFixture();
  const state = changeEncounterGrabHold(encounter, "actor", {
    targetId: "holder", rank: 3, degree: 1, startedRound: 1, maintainedRound: 1,
    improvedGrab: false, improvedHold: false,
  });
  rows.set(encounterPath, { ...rows.get(encounterPath), state, session });
  rows.set("users/actor/characters/char-actor", {
    ...actor, advantages: [{ id: "adv", advantageId: "estrangulamento", ranks: 1 }],
  });
  rows.set("users/holder/characters/char-holder", { ...holder });
  const command = { action: "start-grab-suffocation", operationId: "held", holderId: "actor", expectedVersion: 3 };
  expect((await post(command, "actor")).status).toBe(403);
  retry = true;
  const executed = await post(command);
  expect(executed.status, await executed.clone().text()).toBe(200);
  expect(await executed.json()).toMatchObject({ version: 4, receipt: { exposureId: "held", outcome: "started" } });
  expect(await (await post(command)).json()).toMatchObject({ version: 4, repeated: true });
  expect(rows.get(ledgerPath)).toHaveProperty("exposures.held.grabHolderId", "actor");
  const current = rows.get(encounterPath)!;
  const released = changeEncounterGrabHold(current.state as EncounterState, "actor", null);
  rows.set(encounterPath, { ...current, state: released, version: 5 });
  const view = await GET(new Request(url, { headers: { Authorization: "Bearer admin" } }), context);
  expect(await view.json()).toMatchObject({ exposures: [{ id: "held", status: "ended" }] });
  expect((await post({ action: "resolve", exposureId: "held", operationId: "late", expectedVersion: 5 })).status).toBe(409);
  expect(rows.get(encounterPath)?.version).toBe(5);
});

const heat = { kind: "temperature", direction: "heat", intensity: "intense" } as const;
const gmRequest = () => new Request(url, { headers: { Authorization: "Bearer admin" } });

function setTargetDistance(distance: number) {
  const row = rows.get(encounterPath)!;
  const state = row.state as EncounterState;
  rows.set(encounterPath, { ...row, state: { ...state, participants: { ...state.participants,
    holder: { ...state.participants.holder, position: { x: distance, y: 0 } } } } });
}

async function prepareHeatField() {
  const { encounter, session, actor, holder } = disarmFixture();
  rows.set(encounterPath, { ...rows.get(encounterPath), session, state: { ...encounter,
    activeSceneEnvironment: [{ participantId: "actor", powerId: "weather", ownerId: actor.userId,
      sheetId: actor.id, rank: 1, mode: "heat", tier: 1, startedVersion: 2, maintainedRound: 1 }],
  } });
  rows.set("users/holder/characters/char-holder", { ...holder });
  setTargetDistance(30);
  const view = await GET(gmRequest(), context);
  expect(view.status, await view.clone().text()).toBe(200);
  const { sources } = await view.json();
  expect(sources).toEqual([{ id: "gap", label: "Desnível de teste" }, {
    id: expect.stringMatching(/^field-[a-f0-9]{64}$/),
    label: expect.stringContaining("Calor intenso"),
    profile: heat,
  }]);
  return sources[1].id as string;
}

it("binds the purchased thermal profile and live position, and preserves an exact retry", async () => {
  const field = await prepareHeatField();
  const expose = { ...start, sourceId: field, participantId: "holder", profile: heat };
  expect((await post({ ...expose, profile: { ...heat, intensity: "extreme" } })).status).toBe(409);
  expect((await post({ ...expose, sourceId: "field-" + "a".repeat(64) })).status).toBe(409);
  setTargetDistance(31);
  expect((await post(expose)).status).toBe(409);
  expect(rows.has(ledgerPath)).toBe(false);
  setTargetDistance(30);
  const started = await post(expose);
  expect(started.status, await started.clone().text()).toBe(200);
  expect(rows.get(ledgerPath)).toHaveProperty("exposures.start.profile", heat);
  const die = vi.spyOn(Math, "random").mockReturnValue(0.99);
  setTargetDistance(31);
  expect(await (await post(expose)).json()).toMatchObject({ repeated: true, version: 4 });
  expect((await post({ ...resolve, elapsedSeconds: 600 })).status).toBe(409);
  expect(die).not.toHaveBeenCalled();
  setTargetDistance(30);
  const resolved = await post({ ...resolve, elapsedSeconds: 600 });
  expect(resolved.status, await resolved.clone().text()).toBe(200);
  expect(die).toHaveBeenCalledTimes(1);
});

it("does not reuse the old exposure after an activation ends and restarts", async () => {
  const field = await prepareHeatField();
  expect((await post({ ...start, sourceId: field, participantId: "holder", profile: heat })).status).toBe(200);
  const row = rows.get(encounterPath)!;
  const state = row.state as EncounterState;
  rows.set(encounterPath, { ...row, state: { ...state, activeSceneEnvironment: [
    { ...state.activeSceneEnvironment![0], startedVersion: 4 },
  ] } });
  const { sources } = await (await GET(gmRequest(), context)).json();
  expect(sources[1].id).not.toBe(field);
  expect((await post({ ...resolve, elapsedSeconds: 600 })).status).toBe(409);
  expect((await post({ action: "end", exposureId: "start", operationId: "end", expectedVersion: 4 })).status).toBe(200);
});
