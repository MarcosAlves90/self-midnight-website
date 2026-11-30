import { afterEach, expect, it, vi } from "vitest";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { applySessionEvent } from "@/modules/session-state";

const mocks = vi.hoisted(() => ({ verifyIdToken: vi.fn(), getAdminDb: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => mocks);
import { POST } from "./route";
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

const slam = { type: "slam-attack", participantId: "actor", targetId: "holder", expectedVersion: 4,
  destination: { x: 15, y: 0 }, movementMode: "ground" };
const recover = { type: "recover-in-conflict", participantId: "actor", choice: "fatigue", expectedVersion: 4 };

function fixture(defenseless = false) {
  vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", "");
  const { encounter, session, actor, holder } = disarmFixture();
  encounter.participants.holder.position = { x: 20, y: 0 };
  actor.attributes = actor.attributes.map((row) => row.id === "FOR" ? { ...row, value: 3 } : row);
  const initial = defenseless ? applySessionEvent(session, { type: "apply-condition", condition: {
    id: "bound", participantId: "holder", conditionId: "bound", label: "Amarrado", components: ["condition"],
  } }).state : session;
  if (defenseless) encounter.participants.holder.position = { x: 5, y: 0 };
  const rows = new Map<string, unknown>([
    ["encounters/" + encounter.id, { id: encounter.id, adminId: "gm", title: "Teste", status: "active", version: 4,
      participantUserIds: ["actor", "holder"], state: encounter, createdAt: new Date(0), updatedAt: new Date(0),
      session: applySessionEvent(initial, { type: "apply-condition", condition: {
        id: "fatigue", participantId: "actor", conditionId: "fatigado", label: "Fatigado", components: ["condition"],
      } }).state,
    }],
    ["users/actor/characters/" + actor.id, actor], ["users/holder/characters/" + holder.id, holder],
  ]);
  type Ref = { id: string; path: string };
  function collection(path: string) {
    return { doc: (id: string) => ({ id, path: path + "/" + id,
      collection: (child: string) => collection(path + "/" + id + "/" + child) }) };
  }
  const update = vi.fn((ref: Ref, patch: object) => rows.set(ref.path, { ...rows.get(ref.path) as object, ...patch }));
  const get = vi.fn(async (ref: Ref) => ({ id: ref.id, exists: rows.has(ref.path), data: () => rows.get(ref.path) }));
  const tx = { get, update };
  mocks.getAdminDb.mockReturnValue({ collection, runTransaction: (callback: (tx: { get: typeof get; update: typeof update }) => unknown) => callback(tx) });
  const send = (uid: string, event: object) => {
    mocks.verifyIdToken.mockResolvedValueOnce({ uid, admin: uid === "gm" || uid === "other-admin" });
    return POST(new Request("http://test.invalid/events", {
      method: "POST", headers: { authorization: "Bearer test", "content-type": "application/json" },
      body: JSON.stringify({ event }),
    }), { params: Promise.resolve({ encounterId: encounter.id }) });
  };
  return { send, update, get };
}

it("persists Recover only for the current owner or GM and never accepts a caller-supplied defense", async () => {
  const { send, update, get } = fixture();
  expect((await send("holder", recover)).status).toBe(403);
  expect((await send("other-admin", recover)).status).toBe(403);
  expect((await send("actor", { ...recover, recoverDefenseGuard: true })).status).toBe(400);
  const result = await send("actor", recover);
  expect(result.status, await result.clone().text()).toBe(200);
  expect(await result.json()).toMatchObject({ encounter: { version: 5, state: { recoverUsedByParticipant: {
    actor: { choice: "fatigue", consequenceId: "fatigue" },
  } } } });
  expect((await send("actor", recover)).status).toBe(409);
  expect(update).toHaveBeenCalledTimes(1);
  expect(get.mock.calls.some(([ref]) => ref.path.startsWith("users/"))).toBe(false);
});

it("loads the attacker and target sheets, and never lets a player set the series cap or damage", async () => {
  const { send, update, get } = fixture();
  expect((await send("actor", { ...slam, seriesCap: 1 })).status).toBe(403);
  expect((await send("gm", { ...slam, damage: 40 })).status).toBe(400);
  expect(update).not.toHaveBeenCalled();
  vi.spyOn(Math, "random").mockReturnValue(0.9);
  const result = await send("actor", slam);
  expect(result.status, await result.clone().text()).toBe(200);
  expect(await result.json()).toMatchObject({ encounter: { version: 5, state: { lastSlam: { rank: 4, outcome: "hit" } } } });
  expect(update).toHaveBeenCalledTimes(1);
  expect(get.mock.calls.map(([ref]) => ref.path).filter((path) => path.startsWith("users/"))).toEqual([
    "users/actor/characters/char-actor", "users/holder/characters/char-holder",
  ]);
});

it("requires the active encounter GM for a final lethal outcome and stamps only the native resistance", async () => {
  const { send, update } = fixture(true);
  const event = { type: "finishing-attack", participantId: "actor", targetId: "holder",
    expectedVersion: 4, resolution: "lethal" };
  const dice = vi.spyOn(Math, "random").mockReturnValueOnce(0.95).mockReturnValueOnce(0);
  expect((await send("actor", event)).status).toBe(403);
  expect((await send("other-admin", event)).status).toBe(403);
  expect((await send("gm", { ...event, defeated: true })).status).toBe(400);
  const result = await send("gm", event);
  expect(result.status, await result.clone().text()).toBe(200);
  expect(await result.json()).toMatchObject({ encounter: { version: 5, state: {
    lastFinishingAttack: { resolution: "lethal", critical: true, defeated: true },
  } } });
  expect((await send("gm", event)).status).toBe(409);
  expect(update).toHaveBeenCalledTimes(1);
  expect(dice).toHaveBeenCalledTimes(2);
});
