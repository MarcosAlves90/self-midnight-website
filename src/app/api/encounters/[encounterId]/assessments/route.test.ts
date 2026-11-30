import { beforeEach, describe, expect, it, vi } from "vitest";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { GET, POST } from "./route";

const mocked = vi.hoisted(() => ({
  getAdminDb: vi.fn(),
  verifyIdToken: vi.fn(),
  mapFirestoreToCharacter: vi.fn(),
  randomInt: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => mocked);
vi.mock("@/lib/mappers/character-mapper", () => mocked);
vi.mock("node:crypto", async (actual) => ({
  ...(await actual<typeof import("node:crypto")>()),
  randomInt: mocked.randomInt,
}));

type Data = Record<string, unknown>;
type Ref = {
  id: string;
  path: string;
  collection: (name: string) => Collection;
};
type Collection = { doc: (id: string) => Ref };
const rows = new Map<string, Data>();
const writes: string[] = [];
const params = { params: Promise.resolve({ encounterId: "scene" }) };
const url = "http://localhost/api/encounters/scene/assessments";
const roll = {
  action: "roll",
  actorId: "actor",
  targetId: "target",
  expectedVersion: 4,
  accuratelyPerceived: true,
  attacks: [
    { id: "close", label: "Ataque corpo a corpo", own: 3, opponent: 11 },
  ],
};
function send(body: object, uid: string = "gm") {
  return POST(
    new Request(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${uid}` },
      body: JSON.stringify(body),
    }),
    params,
  );
}
function read(uid: string, actor = "actor") {
  return GET(
    new Request(`${url}?actorId=${actor}`, {
      headers: { Authorization: `Bearer ${uid}` },
    }),
    params,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  rows.clear();
  writes.length = 0;
  let state = createEncounterState("scene");
  let session = createSessionState();
  for (const id of ["actor", "target"]) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        userId: id,
        characterId: `sheet-${id}`,
        label: id,
        initiative: id === "actor" ? 15 : 5,
      },
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
    rows.set(`users/${id}/characters/sheet-${id}`, { userId: id });
  }
  rows.set("encounters/scene", {
    version: 4,
    adminId: "gm",
    state: applyEncounterEvent(state, { type: "start-encounter" }).state,
    session,
  });
  const collection = (root: string): Collection => ({
    doc: (id) => ({
      id,
      path: `${root}/${id}`,
      collection: (name) => collection(`${root}/${id}/${name}`),
    }),
  });
  mocked.getAdminDb.mockReturnValue({
    collection,
    runTransaction: async (fn: (tx: unknown) => Promise<unknown>) => {
      let writing = false;
      const tx = {
        get: async (ref: Ref) => {
          if (writing)
            throw new Error("Firestore transaction read after write");
          return {
            id: ref.id,
            exists: rows.has(ref.path),
            data: () => rows.get(ref.path),
          };
        },
        set: (ref: Ref, data: Data) => {
          writing = true;
          writes.push(ref.path);
          rows.set(ref.path, data);
        },
        update: (ref: Ref, data: Data) => {
          writing = true;
          writes.push(ref.path);
          rows.set(ref.path, { ...rows.get(ref.path), ...data });
        },
        delete: (ref: Ref) => {
          writing = true;
          writes.push(ref.path);
          rows.delete(ref.path);
        },
      };
      return fn(tx);
    },
  });
  mocked.verifyIdToken.mockImplementation(async (uid) => ({
    uid,
    admin: uid === "other-admin",
  }));
  mocked.mapFirestoreToCharacter.mockImplementation((id, data) => ({
    id,
    userId: data.userId,
    attributes: INITIAL_ATTRIBUTES,
    defenses: { esquiva: data.userId === "target" ? 7 : 0 },
    skills: [],
    powers: [],
    status: { powerLevel: 10 },
    advantages:
      data.userId === "actor"
        ? [{ id: "assessment", advantageId: "avaliacao", ranks: 1 }]
        : [],
  }));
  mocked.randomInt.mockReset().mockReturnValueOnce(19).mockReturnValueOnce(6);
});

describe("secret assessment transport", () => {
  it("keeps the draft private, then releases only the final selected projection", async () => {
    const opening = await send(roll);
    expect(opening.status).toBe(200);
    expect(opening.headers.get("cache-control")).toBe("no-store");
    const { assessment: draft } = await opening.json();
    expect(draft).toMatchObject({
      status: "pending",
      outcome: "success",
      degree: 3,
    });
    expect(draft.comparisons).toContainEqual({
      id: "defense-esquiva",
      label: "Esquiva",
      own: 0,
      opponent: 7,
    });
    expect(await (await read("actor")).json()).toEqual({ assessment: null });
    expect((await read("target")).status).toBe(404);
    expect((await read("other-admin")).status).toBe(404);
    expect(await (await read("gm")).json()).toEqual({ assessment: draft });
    const publish = {
      action: "publish",
      actorId: "actor",
      assessmentId: draft.assessmentId,
      exactBonusIds: ["attack-close"],
    };
    expect((await send(publish, "actor")).status).toBe(403);
    expect((await send(publish)).status).toBe(200);
    const { assessment } = await (await read("actor")).json();
    expect(assessment.report.bonuses).toContainEqual({
      id: "attack-close",
      label: "Ataque corpo a corpo",
      relative: "higher",
      exact: 11,
    });
    expect(assessment.report.bonuses).toContainEqual({
      id: "defense-esquiva",
      label: "Esquiva",
      relative: "higher",
    });
    expect(assessment).not.toHaveProperty("degree");
    expect(assessment).not.toHaveProperty("outcome");
    expect(writes).toHaveLength(2);
    expect(
      writes.every((path) => path.startsWith("encounterAssessments/")),
    ).toBe(true);
    expect(rows.get(writes[0])).not.toHaveProperty("comparisons");
    expect(rows.get(writes[0])).not.toHaveProperty("draft");
    expect(await (await send(publish)).json()).toEqual({ assessment });
    expect(writes).toHaveLength(2);
  });

  it("rejects claims, stale versions and duplicate pending rolls before dice; GM can discard a dead draft", async () => {
    expect((await send(roll, "other-admin")).status).toBe(403);
    expect((await send({ ...roll, outcome: "success" })).status).toBe(400);
    expect((await send({ ...roll, expectedVersion: 3 })).status).toBe(409);
    expect(mocked.randomInt).not.toHaveBeenCalled();
    const { assessment } = await (await send(roll)).json();
    expect((await send(roll)).status).toBe(409);
    expect(mocked.randomInt).toHaveBeenCalledTimes(2);
    const discard = {
      action: "discard",
      actorId: "actor",
      assessmentId: assessment.assessmentId,
    };
    expect((await send(discard, "actor")).status).toBe(403);
    rows.set("encounters/scene", {
      ...rows.get("encounters/scene"),
      status: "ended",
    });
    expect((await send({ ...discard, action: "publish" })).status).toBe(409);
    expect(await (await send(discard)).json()).toEqual({ assessment: null });
    expect(await (await read("gm")).json()).toEqual({ assessment: null });
  });

  it("refuses roll for a locked account without using dice or storing the comparison", async () => {
    rows.set("privateAccountErasureLocks/target", { active: true });
    expect((await send(roll)).status).toBe(409);
    expect(mocked.randomInt).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });
});
