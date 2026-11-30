import { afterEach, expect, it, vi } from "vitest";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { applySessionEvent } from "@/modules/session-state";

const mocks = vi.hoisted(() => ({ verifyIdToken: vi.fn(), getAdminDb: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => mocks);
import { POST } from "./route";

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

function setup() {
  vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", "");
  const { encounter: state, session: start } = disarmFixture();
  const session = [["control-1", "compulsao"], ["change-1", "transformado"]].reduce((before, [id, conditionId]) =>
    applySessionEvent(before, { type: "apply-condition", condition: {
      id, conditionId, participantId: "actor", label: conditionId, source: "power:origin", components: ["condition"],
    } }).state, start);
  const ref = { id: state.id, kind: "encounter" };
  const lock = { id: "lock" };
  let current = { id: state.id, version: 4, adminId: "gm", title: "Teste", status: "active", session, state,
    participantUserIds: ["actor", "holder"], updatedAt: new Date(0), createdAt: new Date(0) };
  const update = vi.fn((doc: unknown, row: Partial<typeof current>) => {
    expect(doc).toBe(ref);
    current = { ...current, ...row };
  });
  const tx = { get: async (doc: typeof ref | typeof lock) => {
    if (doc === ref) return { id: ref.id, exists: true, data: () => current };
    if (doc === lock) return { id: lock.id, exists: false, data: () => undefined };
    throw new Error("Unexpected test document");
  }, update };
  mocks.getAdminDb.mockReturnValue({ collection: (path: string) => {
    if (path === "encounters") return { doc: () => ref };
    if (path === "privateAccountErasureLocks") return { doc: () => lock };
    throw new Error("This workflow must not load or update any user sheet");
  }, runTransaction: (run: (t: typeof tx) => unknown) => run(tx) });
  async function send(uid: string, event: object) {
    mocks.verifyIdToken.mockResolvedValueOnce({ uid, admin: uid === "gm" || uid === "foreign-admin" });
    return POST(new Request("http://test.invalid/events", {
      method: "POST", headers: { authorization: "Bearer test", "content-type": "application/json" },
      body: JSON.stringify({ event }),
    }), { params: Promise.resolve({ encounterId: state.id }) });
  }
  return { send, update, state, read: () => current };
}

const action = { type: "confirm-imposed-scene-action", conditionInstanceId: "control-1", participantId: "actor",
  expectedVersion: 4, controllerId: "holder", action: "defend" };

it("lets only this encounter's GM apply a versioned imposed action without opening another user's sheet", async () => {
  const { send, update, read } = setup();
  expect((await send("actor", action)).status).toBe(403);
  expect((await send("holder", action)).status).toBe(403);
  expect((await send("foreign-admin", action)).status).toBe(403);
  expect((await send("gm", { ...action, credits: 99 })).status).toBe(400);
  expect((await send("gm", { ...action, conditionInstanceId: "stale" })).status).toBe(409);
  expect(update).not.toHaveBeenCalled();
  const accepted = await send("gm", action);
  expect(accepted.status, await accepted.clone().text()).toBe(200);
  const { state } = read();
  expect(state.participants.actor).toMatchObject({ userId: "actor", characterId: "char-actor", defending: true });
  expect(state.lastImposedAction).toMatchObject({ controllerId: "holder", refereeId: "gm", origin: "power:origin", round: 1 });
  expect((await send("gm", action)).status).toBe(409);
  expect(update).toHaveBeenCalledTimes(1);
});

it("limits Transformado to a removable appearance, with no requested traits or point override", async () => {
  const { send, read, state, update } = setup();
  const show = { type: "manage-scene-transformation", operation: "show", conditionInstanceId: "change-1",
    participantId: "actor", expectedVersion: 4, appearance: "Estátua de hera" };
  expect((await send("gm", { ...show, points: 4 })).status).toBe(400);
  expect((await send("actor", show)).status).toBe(403);
  expect(update).not.toHaveBeenCalled();
  const accepted = await send("gm", show);
  expect(accepted.status, await accepted.clone().text()).toBe(200);
  expect(read().state.sceneTransformations?.actor).toMatchObject({ appearance: show.appearance, origin: "power:origin" });
  expect(read().state.participants).toEqual(state.participants);
  const ended = await send("gm", { type: show.type, conditionInstanceId: show.conditionInstanceId,
    participantId: show.participantId, operation: "end", expectedVersion: 5 });
  expect(ended.status).toBe(200);
  expect(read().state.sceneTransformations?.actor).toBeUndefined();
  expect(read().session.participants.actor.conditions).toHaveLength(2);
});
