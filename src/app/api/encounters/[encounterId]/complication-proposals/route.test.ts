import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type SessionState,
} from "@/modules/session-state";

const mocks = vi.hoisted(() => ({
  getAdminDb: vi.fn(),
  verifyIdToken: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => mocks);
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: (_id: string, data: unknown) => data,
}));
import { GET, POST } from "./route";

type Row = Record<string, unknown>;
type Ref = { path: string; get: () => Promise<ReturnType<typeof snapshot>> };

function snapshot(path: string, docs: Map<string, Row>) {
  return {
    id: path.split("/").at(-1),
    exists: docs.has(path),
    data: () => docs.get(path),
  };
}

let docs: Map<string, Row>;
let patch: ReturnType<typeof vi.fn>;
let write: ReturnType<typeof vi.fn>;
const encounterPath = "encounters/scene";
const proposalsPath = "encounterComplicationProposals/scene/items";
const input = {
  action: "propose",
  id: "proposal-a",
  participantId: "hero",
  complicationId: "duty",
  context: "Ficou para ajudar os reféns.",
} as const;

beforeEach(() => {
  const state = ["hero", "other"].reduce(
    (state, id) =>
      applyEncounterEvent(state, {
        type: "add-participant",
        participant: {
          id,
          userId: id + "-owner",
          characterId: id + "-sheet",
          label: id,
          initiative: 10,
        },
      }).state,
    createEncounterState("scene"),
  );
  const session = ["hero", "other"].reduce(
    (session, id) =>
      applySessionEvent(session, {
        type: "register-participant",
        participantId: id,
        kind: "character",
      }).state,
    createSessionState(),
  );
  docs = new Map([
    [
      encounterPath,
      {
        adminId: "gm",
        participantUserIds: ["hero-owner", "other-owner"],
        status: "active",
        version: 1,
        state,
        session,
      },
    ],
    ...["hero", "other"].map((id): [string, Row] => [
      `users/${id}-owner/characters/${id}-sheet`,
      {
        id: id + "-sheet",
        userId: id + "-owner",
        identity: {
          complications: [
            { id: "duty", name: "Dever", description: "Ajuda quem precisa." },
          ],
        },
      },
    ]),
  ]);
  function collection(path: string) {
    const query = async (filter?: [string, unknown]) => ({
      docs: [...docs]
        .filter(
          ([key, value]) =>
            key.startsWith(path + "/") &&
            (!filter || value[filter[0]] === filter[1]),
        )
        .map(([key]) => snapshot(key, docs)),
    });
    return {
      get: () => query(),
      where: (field: string, _operator: string, value: unknown) => ({
        get: () => query([field, value]),
      }),
      doc: (id: string) => ({
        path: path + "/" + id,
        get: async () => snapshot(path + "/" + id, docs),
        collection: (name: string): ReturnType<typeof collection> =>
          collection(path + "/" + id + "/" + name),
      }),
    };
  }
  patch = vi.fn((ref: Ref, fields: Row) =>
    docs.set(ref.path, { ...docs.get(ref.path), ...fields }),
  );
  write = vi.fn((ref: Ref, fields: Row) => docs.set(ref.path, fields));
  const transaction = {
    get: (ref: Ref) => ref.get(),
    update: patch,
    set: write,
  };
  mocks.getAdminDb.mockReturnValue({
    collection,
    runTransaction: (fn: (tx: typeof transaction) => Promise<unknown>) =>
      fn(transaction),
  });
  mocks.verifyIdToken.mockImplementation(async (uid: string) => ({ uid }));
});

function request(user: string | null, payload?: unknown) {
  return new Request(
    "http://localhost/api/encounters/scene/complication-proposals",
    {
      method: payload ? "POST" : "GET",
      headers: user ? { Authorization: `Bearer ${user}` } : {},
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
    },
  );
}
const params = { params: Promise.resolve({ encounterId: "scene" }) };

function session(): SessionState {
  return docs.get(encounterPath)?.session as SessionState;
}

describe("complication proposal route", () => {
  it("restricts tabletop decisions to a current site admin, independent of creator or membership", async () => {
    docs.set(encounterPath, { ...docs.get(encounterPath), tabletop: true });
    mocks.verifyIdToken.mockImplementation(async (uid: string) => ({ uid, admin: uid === "current-admin" }));
    const review = { action: "review", id: input.id, decision: "confirmed", reason: "Entrou em jogo." };
    expect((await POST(request("hero-owner", input), params)).status).toBe(200);
    expect((await GET(request("gm"), params)).status).toBe(403);
    expect((await GET(request("outsider"), params)).status).toBe(403);
    const inbox = await GET(request("current-admin"), params);
    expect(await inbox.json()).toMatchObject({ inbox: { canReview: true, proposals: [{ id: input.id }] } });
    for (const uid of ["gm", "hero-owner", "other-owner", "outsider"])
      expect((await POST(request(uid, review), params)).status).toBe(403);
    expect(session().participants.hero.heroPoints).toBe(1);
    expect((await POST(request("current-admin", review), params)).status).toBe(200);
    expect(session().participants.hero.heroPoints).toBe(2);
  });

  it("filters the inbox by identity and keeps pending suggestions out of the encounter", async () => {
    expect((await GET(request(null), params)).status).toBe(401);
    expect((await GET(request("outsider"), params)).status).toBe(403);
    const response = await POST(request("hero-owner", input), params);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      proposal: { status: "pending", complicationName: "Dever" },
    });
    const other = await GET(request("other-owner"), params);
    expect(await other.json()).toMatchObject({
      inbox: { proposals: [], targets: [{ participantId: "other" }] },
    });
    const own = await GET(request("hero-owner"), params);
    expect(await own.json()).toMatchObject({
      inbox: {
        canReview: false,
        proposals: [{ id: input.id }],
        targets: [{ participantId: "hero" }],
      },
    });
    const gm = await GET(request("gm"), params);
    expect(await gm.json()).toMatchObject({
      inbox: { canReview: true, proposals: [{ id: input.id }] },
    });
    expect(session().participants.hero.heroPoints).toBe(1);
    expect(session().complicationOccurrences ?? []).toHaveLength(0);
    expect(patch).not.toHaveBeenCalled();
    expect(docs.get(proposalsPath + "/" + input.id)).toMatchObject({
      proposerId: "hero-owner",
    });
  });

  it("rejects foreign participants, non-catalog complications and fields supplied by the client", async () => {
    expect((await POST(request("other-owner", input), params)).status).toBe(
      403,
    );
    expect(
      (
        await POST(
          request("hero-owner", { ...input, complicationId: "invented" }),
          params,
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await POST(
          request("hero-owner", { ...input, heroPointAwarded: true }),
          params,
        )
      ).status,
    ).toBe(400);
    expect(write).not.toHaveBeenCalled();
  });

  it("awards only on GM confirmation, and both submit and confirm are idempotent", async () => {
    expect((await POST(request("hero-owner", input), params)).status).toBe(200);
    expect((await POST(request("hero-owner", input), params)).status).toBe(200);
    expect(
      (
        await POST(
          request("hero-owner", { ...input, context: "Outro contexto" }),
          params,
        )
      ).status,
    ).toBe(409);
    const review = {
      action: "review",
      id: input.id,
      decision: "confirmed",
      reason: "Entrou em jogo.",
    };
    expect((await POST(request("hero-owner", review), params)).status).toBe(
      403,
    );
    expect((await POST(request("gm", review), params)).status).toBe(200);
    expect((await POST(request("gm", review), params)).status).toBe(200);
    expect(
      (await POST(request("gm", { ...review, decision: "declined" }), params))
        .status,
    ).toBe(409);
    expect(patch).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledTimes(2);
    expect(session().participants.hero.heroPoints).toBe(2);
    expect(session().complicationOccurrences).toMatchObject([
      {
        id: input.id,
        description: input.context,
        heroPointAwarded: true,
        heroPointAwardReason: review.reason,
      },
    ]);
  });

  it("persists a rejection without changing the encounter or Hero Points", async () => {
    await POST(request("hero-owner", input), params);
    const outcome = await POST(
      request("gm", {
        action: "review",
        id: input.id,
        decision: "declined",
        reason: "Não afetou a cena.",
      }),
      params,
    );
    expect(outcome.status).toBe(200);
    expect(await outcome.json()).toMatchObject({
      proposal: { status: "declined", reason: "Não afetou a cena." },
    });
    expect(patch).not.toHaveBeenCalled();
    expect(session().participants.hero.heroPoints).toBe(1);
  });
});
