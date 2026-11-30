import { afterEach, expect, it, vi } from "vitest";
import { activateEnvironmentCommand, sceneEnvironmentFixture } from "@/modules/encounter-session-state/application/scene-environment.fixture";

const mocks = vi.hoisted(() => ({ verifyIdToken: vi.fn(), getAdminDb: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => mocks);
import { POST } from "./route";

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

it("loads the approved sheet and accepts only the current titular player's event", async () => {
  vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", "");
  const { actor, record } = sceneEnvironmentFixture();
  const encounter = { id: record.id };
  const reference = { id: actor.id };
  const lock = { id: "lock" };
  const update = vi.fn();
  const tx = { get: vi.fn((doc: { id: string }) => {
    if (doc === encounter) return { exists: true, id: record.id, data: () => record };
    if (doc === reference) return { exists: true, id: actor.id, data: () => actor };
    if (doc === lock) return { exists: false, data: () => undefined };
    throw new Error("Unexpected test document");
  }), update };
  mocks.getAdminDb.mockReturnValue({
    collection: (name: string) => {
      if (name === "encounters") return { doc: () => encounter };
      if (name === "privateAccountErasureLocks") return { doc: () => lock };
      if (name === "users") return { doc: (uid: string) => ({ collection: (path: string) => ({ doc: (id: string) => {
        expect([uid, path, id]).toEqual(["actor", "characters", actor.id]);
        return reference;
      } }) }) };
      throw new Error("Unexpected test collection " + name);
    },
    runTransaction: (callback: (transaction: typeof tx) => unknown) => callback(tx),
  });
  const send = (uid: string, event: object = activateEnvironmentCommand) => {
    mocks.verifyIdToken.mockResolvedValueOnce({ uid, admin: false });
    return POST(new Request("http://test.invalid/events", {
      method: "POST", headers: { authorization: "Bearer test", "content-type": "application/json" },
      body: JSON.stringify({ event }),
    }), { params: Promise.resolve({ encounterId: record.id }) });
  };
  expect((await send("holder")).status).toBe(403);
  expect((await send("actor", { ...activateEnvironmentCommand, rank: 5, radius: 250 })).status).toBe(400);
  expect(update).not.toHaveBeenCalled();
  const accepted = await send("actor");
  expect(accepted.status).toBe(200);
  const data = (await accepted.json()).encounter;
  expect(data.version).toBe(5);
  expect(data.state.activeSceneEnvironment).toMatchObject([{ participantId: "actor", mode: "impeded-movement", tier: 2, rank: 1 }]);
  expect(update).toHaveBeenCalledOnce();
});
