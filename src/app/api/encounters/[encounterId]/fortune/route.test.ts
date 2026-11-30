import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { GET, POST } from "./route";

const mocks = vi.hoisted(() => ({
  verifyIdToken: vi.fn(), getAdminDb: vi.fn(), mapFirestoreToCharacter: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => mocks);
vi.mock("@/lib/mappers/character-mapper", () => mocks);
vi.mock("@/lib/encounter-archive/storage", () => ({ captureEncounterArchiveOutcome: vi.fn() }));

const baseline = { actorId: "actor", expectedVersion: 4 };
const luck = { ...baseline, type: "beginners-luck", skillId: "TECNOLOGIA" };
const inspire = { ...baseline, type: "inspire", allyIds: ["ally"] };
const leadership = { ...baseline, type: "leadership", allyId: "ally", conditionInstanceId: "dazed" };

type Stored = {
  state: ReturnType<typeof createEncounterState>;
  session: ReturnType<typeof createSessionState>;
  version: number;
  adminId: string;
  participantUserIds: string[];
};
let stored: Stored;
let retry: boolean;
let abandoned: unknown;
const update = vi.fn((_: unknown, patch: Partial<Stored>) => { stored = { ...stored, ...structuredClone(patch) }; });

function send(body: object, token?: string) {
  return POST(new Request("http://localhost/api/encounters/scene/fortune", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token === undefined ? {} : { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  }), { params: Promise.resolve({ encounterId: "scene" }) });
}

beforeEach(() => {
  vi.clearAllMocks();
  retry = false;
  abandoned = undefined;
  let state = createEncounterState("scene");
  let session = createSessionState();
  for (const [id, initiative] of [["actor", 20], ["ally", 15], ["other", 10]] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, userId: id, characterId: `sheet-${id}`, initiative, label: id },
    }).state;
    session = applySessionEvent(session, { type: "register-participant", participantId: id, kind: "character" }).state;
  }
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  session = applySessionEvent(session, {
    type: "apply-condition", condition: {
      id: "dazed", participantId: "ally", conditionId: "tonto", label: "Tonto", components: ["condition"],
    },
  }).state;
  stored = { state, session, version: 4, adminId: "gm", participantUserIds: ["actor", "ally", "other"] };
  mocks.verifyIdToken.mockImplementation(async (token: string) => ({
    uid: token === "gm-without-role" ? "gm" : token,
    admin: token === "gm" || token === "unrelated-admin",
  }));
  mocks.mapFirestoreToCharacter.mockImplementation((id: string, record: { userId: string }) => ({
    id, userId: record.userId,
    attributes: [{ id: "INT", name: "Intelecto", abbreviation: "INT", color: "", value: 2, type: "attribute" }],
    skills: [{ id: "TECNOLOGIA", name: "Tecnologia", attribute: "INT", value: 0 }],
    advantages: [
      { id: "luck", advantageId: "sortudo_iniciante", ranks: 1 },
      { id: "leader", advantageId: "lideranca", ranks: 1 },
      { id: "inspiration", advantageId: "inspiracao", ranks: 3 },
      { id: "ultimate", advantageId: "esforco_supremo", ranks: 1, ultimateEffortFocuses: [{ kind: "skill", skillId: "TECNOLOGIA" }] },
      { id: "extra", advantageId: "esforco_extraordinario", ranks: 1 },
    ],
  }));
  const collection = (path: string): { doc: (id: string) => object } => ({
    doc: (id) => ({ id, path: `${path}/${id}`, collection: (child: string) => collection(`${path}/${id}/${child}`) }),
  });
  mocks.getAdminDb.mockReturnValue({
    collection,
    runTransaction: async (body: (transaction: unknown) => Promise<unknown>) => {
      const get = async ({ path, id }: { id: string; path: string }) => ({
        id, exists: !path.startsWith("privateAccountErasureLocks/"),
        data: () => path.startsWith("encounters/") ? stored : { userId: path.split("/")[1] },
      });
      if (retry) await body({ get, update: (_: unknown, patch: object) => { abandoned = patch; } });
      return body({ get, update });
    },
  });
});

describe("fortune command API", () => {
  it("exposes only eligible options and does not reveal another player’s sheet", async () => {
    const options = (token: string) => GET(new Request("http://localhost/api/encounters/scene/fortune?actorId=actor", {
      headers: { Authorization: `Bearer ${token}` },
    }), { params: Promise.resolve({ encounterId: "scene" }) });
    expect((await options("other")).status).toBe(403);
    const own = await options("actor");
    expect(own.status).toBe(200);
    expect((await own.json()).options).toMatchObject({
      actorId: "actor", expectedVersion: 4, leadership: false, inspire: false,
      extraordinaryEffort: true, ultimateEffort: [],
    });
    expect((await options("gm-without-role")).status).toBe(403);
    expect((await options("unrelated-admin")).status).toBe(403);
    const gm = await options("gm");
    expect((await gm.json()).options).toMatchObject({
      leadership: true, inspire: true,
      ultimateEffort: [{ focus: { kind: "skill", skillId: "TECNOLOGIA" } }],
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("records a failed, purchased effective-20 skill test without allowing prior-roll inputs", async () => {
    const command = { ...baseline, type: "ultimate-effort", check: { focus: { kind: "skill", skillId: "TECNOLOGIA" }, difficulty: 24 } };
    expect((await send(command, "actor")).status).toBe(403);
    expect((await send({ ...command, check: { ...command.check, d20: 1 } }, "gm")).status).toBe(400);
    expect((await send({ ...command, check: { ...command.check, focus: { kind: "resistance", defense: "vontade" } } }, "gm")).status).toBe(409);
    const result = await send(command, "gm");
    expect(result.status, await result.text()).toBe(200);
    expect(stored.session.participants.actor.heroPoints).toBe(0);
    expect(stored.session.fortuneScene?.lastUltimateCheck).toMatchObject({ outcome: "failure", total: 22 });
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("lets the owner spend a single Extraordinary Effort slot for two actions and retains fatigue when the GM ends the scene", async () => {
    const command = { ...baseline, type: "extraordinary-effort", benefits: ["action", "action"] };
    expect((await send(command, "other")).status).toBe(403);
    expect((await send(command, "actor")).status).toBe(200);
    expect(stored.state.actionsByParticipant.actor.standard).toBe(3);
    expect(stored.session.participants.actor.extraEffort.pendingFatigue).toBe(2);
    expect((await send({ ...command, expectedVersion: 5 }, "actor")).status).toBe(409);
    expect((await send({ ...luck, expectedVersion: 5 }, "actor")).status).toBe(200);
    const stop = { type: "end-fortune-scene", expectedVersion: 6 };
    expect((await send(stop, "actor")).status).toBe(403);
    expect((await send(stop, "gm-without-role")).status).toBe(403);
    expect((await send(stop, "gm")).status).toBe(200);
    expect(stored.session.fortuneScene).toBeUndefined();
    expect(stored.session.participants.actor.extraEffort.pendingFatigue).toBe(2);
    expect(update).toHaveBeenCalledTimes(3);
  });

  it("lets only the sheet owner use Beginner's Luck; stale replays cannot debit again", async () => {
    expect((await send(luck)).status).toBe(401);
    expect((await send(luck, "other")).status).toBe(403);
    expect((await send({ ...luck, grantBonus: 99 }, "actor")).status).toBe(400);
    expect(update).not.toHaveBeenCalled();
    const accepted = await send(luck, "actor");
    expect(accepted.status, await accepted.text()).toBe(200);
    expect(stored.session.participants.actor.heroPoints).toBe(0);
    expect(stored.session.fortuneScene?.beginnersLuck).toEqual([{ participantId: "actor", skillId: "TECNOLOGIA" }]);
    expect((await send(luck, "actor")).status).toBe(409);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("requires GM adjudication, preserves sibling points and reuses the same resolution on transaction retry", async () => {
    expect((await send(inspire, "actor")).status).toBe(403);
    expect((await send(leadership, "actor")).status).toBe(403);
    expect((await send(leadership, "gm-without-role")).status).toBe(403);
    expect((await send(inspire, "unrelated-admin")).status).toBe(403);
    expect(update).not.toHaveBeenCalled();
    retry = true;
    const accepted = await send(inspire, "gm");
    expect(accepted.status, await accepted.text()).toBe(200);
    expect(abandoned).toMatchObject({ state: stored.state, session: stored.session, version: 5 });
    expect(stored.session.participants.actor.heroPoints).toBe(0);
    expect(stored.session.participants.ally.heroPoints).toBe(1);
    expect(stored.session.fortuneScene?.inspirations?.[0]).toMatchObject({ actorId: "actor", allyIds: ["ally"], rank: 3 });
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("does not write for an ineligible condition, then charges just the leader for the valid command", async () => {
    expect((await send({ ...leadership, allyId: "other" }, "gm")).status).toBe(409);
    expect(update).not.toHaveBeenCalled();
    const accepted = await send(leadership, "gm");
    expect(accepted.status, await accepted.text()).toBe(200);
    expect(stored.session.participants.actor.heroPoints).toBe(0);
    expect(stored.session.participants.ally.heroPoints).toBe(1);
    expect(stored.session.participants.ally.conditions).toEqual([]);
    expect(stored.state.actionsByParticipant.actor.standard).toBe(0);
    expect(update).toHaveBeenCalledTimes(1);
  });
});
