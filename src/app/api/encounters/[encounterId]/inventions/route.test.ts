import { beforeEach, describe, expect, it, vi } from "vitest";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { EFFECTS } from "@/lib/powers/effects";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type SessionState,
} from "@/modules/session-state";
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
type Collection = {
  doc: (id: string) => Ref;
  limit: (maximum: number) => { root: string; maximum: number };
};
const rows = new Map<string, Data>();
const writes: string[] = [];
const template = {
  id: "shield",
  name: "Escudo",
  rank: 2,
  descriptors: ["escudo"],
  effects: [EFFECTS.find(({ id }) => id === "imunidade")!],
  modifiers: [],
};
const params = { params: Promise.resolve({ encounterId: "scene" }) };
const url = "http://localhost/api/encounters/scene/inventions";
const offer = {
  action: "approve-rush",
  actorId: "actor",
  expectedVersion: 4,
  source: "gm-library",
  powerId: "shield",
  method: "inventor",
  clock: 1,
};
function send(body: object, uid = "gm") {
  return POST(
    new Request(url, {
      method: "POST",
      body: JSON.stringify(body),
      headers: { Authorization: `Bearer ${uid}` },
    }),
    params,
  );
}
function read(uid: string, options = false) {
  return GET(
    new Request(url + "?actorId=actor" + (options ? "&options=1" : ""), {
      headers: { Authorization: `Bearer ${uid}` },
    }),
    params,
  );
}
function heroPoints() {
  return (rows.get("encounters/scene")?.session as SessionState).participants
    .actor.heroPoints;
}

beforeEach(() => {
  vi.clearAllMocks();
  rows.clear();
  writes.length = 0;
  let state = createEncounterState("scene");
  let session = createSessionState();
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: {
      id: "actor",
      userId: "owner",
      characterId: "sheet",
      initiative: 10,
      label: "Personagem",
    },
  }).state;
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  session = applySessionEvent(session, {
    type: "register-participant",
    participantId: "actor",
    kind: "character",
  }).state;
  session = applySessionEvent(session, {
    type: "grant-hero-point",
    participantId: "actor",
    occurrenceId: "award",
    reason: "Exemplo",
    source: "roleplaying",
  }).state;
  rows.set("encounters/scene", {
    state,
    session,
    version: 4,
    adminId: "gm",
    participantUserIds: ["owner"],
  });
  rows.set("users/gm/powers/shield", template);
  rows.set("users/owner/characters/sheet", { userId: "owner" });
  const collection = (path: string): Collection => ({
    limit: (maximum) => ({ root: path, maximum }),
    doc: (id) => ({
      id,
      path: `${path}/${id}`,
      collection: (name) => collection(`${path}/${id}/${name}`),
    }),
  });
  mocked.getAdminDb.mockReturnValue({
    collection,
    runTransaction: async (callback: (tx: unknown) => Promise<unknown>) => {
      let writing = false;
      const mutate = (path: string) => {
        writing = true;
        writes.push(path);
      };
      return callback({
        get: async (ref: Ref | { root: string; maximum: number }) => {
          if (writing)
            throw new Error("All transaction reads must precede writes");
          if ("root" in ref) {
            const prefix = ref.root + "/";
            return {
              docs: [...rows]
                .filter(([path]) => path.startsWith(prefix))
                .slice(0, ref.maximum)
                .map(([path, data]) => ({
                  id: path.slice(prefix.length),
                  data: () => data,
                })),
            };
          }
          return {
            id: ref.id,
            exists: rows.has(ref.path),
            data: () => rows.get(ref.path),
          };
        },
        set: (ref: Ref, data: Data) => {
          mutate(ref.path);
          rows.set(ref.path, data);
        },
        update: (ref: Ref, data: Data) => {
          mutate(ref.path);
          rows.set(ref.path, { ...rows.get(ref.path), ...data });
        },
        delete: (ref: Ref) => {
          mutate(ref.path);
          rows.delete(ref.path);
        },
      });
    },
  });
  mocked.verifyIdToken.mockImplementation(async (uid) => ({
    uid,
    admin: uid === "site-admin",
  }));
  mocked.mapFirestoreToCharacter.mockImplementation((id, data) => ({
    id,
    userId: data.userId,
    status: { powerLevel: 10, extraPoints: 0 },
    version: data.version ?? 1,
    powers: data.powers ?? [],
    assets: data.assets ?? [],
    attributes: INITIAL_ATTRIBUTES,
    skills: [
      { ...INITIAL_SKILLS.find(({ id }) => id === "TECNOLOGIA"), value: 5 },
    ],
    advantages: [{ id: "inventor", advantageId: "inventor", ranks: 1 }],
  }));
  mocked.randomInt.mockReset().mockReturnValue(2);
});

describe("private invention transport and atomic Hero Point spending", () => {
  it("lists only the linked advantages and actual recipes to the GM", async () => {
    expect(await (await read("owner", true)).json()).toEqual({
      invention: null,
    });
    expect(await (await read("gm", true)).json()).toEqual({
      invention: null,
      options: {
        methods: ["inventor"],
        recipes: [
          {
            id: "shield",
            name: "Escudo",
            source: "gm-library",
            points: 2,
            attackBonuses: [],
          },
        ],
      },
    });
  });

  it("separates the GM offer from explicit owner consent and never debits a replay", async () => {
    const startPoints = heroPoints();
    const opened = await send(offer);
    expect(opened.status).toBe(200);
    expect(opened.headers.get("cache-control")).toBe("no-store");
    const { invention } = await opened.json();
    expect(invention).toMatchObject({
      stage: "rush-offer",
      project: { recipe: { auditedPowerPointCost: 2 } },
    });
    expect(heroPoints()).toBe(startPoints);
    const projectId = invention.project.id;
    const approve = {
      action: "accept-rush",
      actorId: "actor",
      expectedVersion: 4,
      projectId,
    };
    expect((await send(approve)).status).toBe(403);
    expect((await read("site-admin")).status).toBe(404);
    expect((await send(approve, "owner")).status).toBe(200);
    expect(writes.slice(-2)[0]).toMatch(/^encounterInventionProjects\//);
    expect(writes.at(-1)).toBe("encounters/scene");
    expect(heroPoints()).toBe(startPoints - 1);
    expect(rows.get("encounters/scene")?.version).toBe(5);
    expect((await send(approve, "owner")).status).toBe(409);
    const writesBeforeReplay = writes.length;
    expect(
      (await send({ ...approve, expectedVersion: 5 }, "owner")).status,
    ).toBe(200);
    expect(writes.length).toBe(writesBeforeReplay);
    expect(heroPoints()).toBe(startPoints - 1);
    const view = (await (await read("owner")).json()).invention;
    expect(view.project.phase).toBe("working");
    expect(view).not.toHaveProperty("ruling");
    expect(view).not.toHaveProperty("build");
    expect((await (await read("gm")).json()).invention).toHaveProperty(
      "ruling",
    );
  });

  it("does not settle an invalid markup, roll, payment or erasure-locked entry", async () => {
    const points = heroPoints();
    expect((await send({ ...offer, auditedPowerPointCost: 0 })).status).toBe(
      400,
    );
    expect((await send({ ...offer, powerId: "../shield" })).status).toBe(400);
    expect((await send(offer, "site-admin")).status).toBe(403);
    const { invention } = await (await send(offer)).json();
    rows.set("privateAccountErasureLocks/owner", { locked: true });
    expect(
      (
        await send(
          {
            action: "accept-rush",
            actorId: "actor",
            expectedVersion: 4,
            projectId: invention.project.id,
          },
          "owner",
        )
      ).status,
    ).toBe(409);
    expect(writes).toHaveLength(1);
    expect(heroPoints()).toBe(points);
    expect(mocked.randomInt).not.toHaveBeenCalled();
  });
  it("stages a verified recipe without a charge, then converts a completed project once", async () => {
    const sheetPath = "users/owner/characters/sheet";
    const legacyPower = { ...template, id: "existing-personal-power" };
    rows.set(sheetPath, { ...rows.get(sheetPath), powers: [legacyPower] });
    const initialHeroPoints = heroPoints();
    const proposed = { action: "submit-recipe", actorId: "actor", expectedVersion: 4,
      method: "inventor", candidate: {
        id: "fixture-recipe", name: "Protótipo fictício", rank: 10, effectIds: ["imunidade"],
        descriptors: [], modifiers: [],
      } };
    expect((await send(proposed, "gm")).status).toBe(403);
    const opened = await send(proposed, "owner");
    expect(opened.status, await opened.clone().text()).toBe(200);
    const { invention } = await opened.json();
    expect(invention).toMatchObject({ stage: "recipe-draft", project: {
      recipe: { auditedPowerPointCost: 10 }, work: { amount: 36_000, unit: "seconds" },
    } });
    expect(invention).not.toHaveProperty("ruling");
    expect(invention).not.toHaveProperty("recipeReview");
    expect((await (await read("gm")).json()).invention).toMatchObject({
      recipeReview: { effects: [{ label: "Imunidade", rank: 10 }] }, recipeAttackReview: [],
    });
    expect(rows.get("users/owner/characters/sheet")?.assets).toBeUndefined();
    const command = { actorId: "actor", expectedVersion: 4, projectId: invention.project.id };
    expect((await send({ ...command, action: "approve-recipe", clock: 0 }, "owner")).status).toBe(403);
    expect((await send({ ...command, action: "approve-recipe", clock: 0 })).status).toBe(200);
    mocked.randomInt.mockReturnValue(20);
    expect((await send({ ...command, action: "complete", clock: 36_000, rollMode: "rolled" })).status).toBe(200);
    expect((await send({ ...command, action: "prepare-execution", clock: 36_000 })).status).toBe(200);
    expect((await send({ ...command, action: "complete", clock: 180_000, rollMode: "rolled" })).status).toBe(200);
    expect((await send({ ...command, action: "use" })).status).toBe(200);
    const offered = await send({ ...command, action: "approve-permanent", mode: "normal" });
    expect(offered.status, await offered.clone().text()).toBe(200);
    const offerView = (await (await read("owner")).json()).invention;
    expect(offerView).toMatchObject({ purchaseOffer: { points: 8, undiscountedPoints: 10 }, sheetVersion: 1 });
    expect(offerView).not.toHaveProperty("ruling");
    const purchase = { ...command, action: "purchase-permanent", expectedSheetVersion: 1, expectedPoints: 8, expectedMode: "normal" };
    const beforePurchase = structuredClone(rows.get(sheetPath));
    const sessionBeforePurchase = structuredClone(rows.get("encounters/scene")?.session);
    const writesBeforePurchase = writes.length;
    const wrong = await send({ ...purchase, expectedPoints: 7 }, "owner");
    expect(wrong.status).toBe(409);
    expect((await send({ ...purchase, expectedSheetVersion: 2 }, "owner")).status).toBe(409);
    expect((await send(purchase)).status).toBe(403);
    expect(rows.get(sheetPath)).toEqual(beforePurchase);
    expect(writes.length).toBe(writesBeforePurchase);
    const stored = await send(purchase, "owner");
    expect(stored.status, await stored.clone().text()).toBe(200);
    expect((await stored.json()).invention).toMatchObject({ purchased: { points: 8 }, thisScene: false, canAcceptRenew: false });
    const purchasedPowerId = "invention-power-" + invention.project.id;
    const purchasedSheet = structuredClone(rows.get(sheetPath));
    expect(purchasedSheet).toMatchObject({
      version: 2,
      assets: [{ kind: "device", name: "Protótipo fictício", pointCost: 8, deviceRemovability: "removable", linkedPowerIds: [purchasedPowerId] }],
      powers: [legacyPower, { id: purchasedPowerId, modifiers: [{ modifierId: "removivel" }] }],
    });
    expect(writes.slice(writesBeforePurchase).filter(path => path === sheetPath)).toHaveLength(1);
    expect(rows.get("encounters/scene")?.session).toEqual(sessionBeforePurchase);
    const writesAfter = writes.length;
    expect((await send(purchase, "owner")).status).toBe(200);
    expect((await send({ ...purchase, expectedMode: "easy" }, "owner")).status).toBe(409);
    expect(writes.length).toBe(writesAfter);
    expect(rows.get(sheetPath)).toEqual(purchasedSheet);
    expect(rows.get("encounters/scene")?.session).toEqual(sessionBeforePurchase);
    expect(heroPoints()).toBe(initialHeroPoints);
    expect((await send({ ...command, expectedVersion: 5, action: "approve-renew" })).status).toBe(409);
    expect((await (await read("owner")).json()).invention).toMatchObject({ purchased: { points: 8 }, thisScene: false });
  });

  it("previews the actual frozen scope and descriptors only to the GM", async () => {
    const draft = (effect: string, limitation: string) => ({
      action: "submit-recipe", actorId: "actor", expectedVersion: 4, method: "inventor",
      candidate: {
        id: "fixture-scopes", name: "Receita fictícia", rank: 2, effectIds: ["imunidade", "protecao"],
        descriptors: ["Treino"], effectDescriptors: { imunidade: ["Escudo"], protecao: ["Barreira"] },
        effectOptions: { imunidade: { customName: "Imunidade de ensaio", description: "Efeito narrativo" } },
        modifiers: [{ id: "limit", modifierId: "limitado", appliesTo: [effect], customDescription: limitation }],
      },
    });
    const first = await send(draft("imunidade", "Só na cena de treino"), "owner");
    expect(first.status, await first.clone().text()).toBe(200);
    const one = await first.json();
    expect(one.invention).not.toHaveProperty("recipeReview");
    const a = (await (await read("gm")).json()).invention;
    expect(a.recipeReview).toMatchObject({ descriptors: ["Treino"], effects: [
      { label: "Imunidade", customName: "Imunidade de ensaio", description: "Efeito narrativo", descriptors: ["Escudo"] },
      { label: "Proteção", descriptors: ["Barreira"] },
    ], modifiers: [{ scope: ["Imunidade"], description: "Só na cena de treino" }] });
    expect((await send({ action: "discard", actorId: "actor", expectedVersion: 4, projectId: one.invention.project.id })).status).toBe(200);
    expect((await send(draft("protecao", "Só para a peça fictícia"), "owner")).status).toBe(200);
    const b = (await (await read("gm")).json()).invention;
    expect(b.project.recipe.auditedPowerPointCost).toBe(a.project.recipe.auditedPowerPointCost);
    expect(b.recipeReview.modifiers).toMatchObject([{ scope: ["Proteção"], description: "Só para a peça fictícia" }]);
    expect((await (await read("owner")).json()).invention).not.toHaveProperty("recipeReview");
  });

  it("offers a 10-round authored rush, preserves the draft on refusal and spends only once on fresh consent", async () => {
    const initial = heroPoints();
    const proposed = await send({ action: "submit-recipe", actorId: "actor", expectedVersion: 4, method: "inventor",
      candidate: { id: "draft-rush", name: "Oficina de ensaio", rank: 10, effectIds: ["imunidade"],
        descriptors: [], modifiers: [] } }, "owner");
    expect(proposed.status, await proposed.clone().text()).toBe(200);
    const { project } = (await proposed.json()).invention;
    const base = { actorId: "actor", expectedVersion: 4, projectId: project.id };
    const rush = { ...base, action: "approve-recipe", rush: true, clock: 1 };
    expect((await send({ ...rush, clock: 99 })).status).toBe(409);
    const first = await send(rush);
    expect(first.status, await first.clone().text()).toBe(200);
    expect((await first.json()).invention).toMatchObject({
      stage: "rush-offer", draftRushRevision: 1, ruling: { difficulty: 25 },
      project: { work: { amount: 10, unit: "rounds" } },
    });
    expect(heroPoints()).toBe(initial);
    const one = { ...base, action: "accept-rush", expectedOfferRevision: 1 };
    expect((await send(one)).status).toBe(403);
    const declined = await send({ ...one, action: "decline-rush" }, "owner");
    expect((await declined.json()).invention).toMatchObject({
      stage: "recipe-draft", project: { id: project.id, recipe: { auditedPowerPointCost: 10 } },
    });
    expect(heroPoints()).toBe(initial);
    const second = await send(rush);
    expect((await second.json()).invention).toMatchObject({ draftRushRevision: 2 });
    expect((await send(one, "owner")).status).toBe(409);
    expect(heroPoints()).toBe(initial);
    const accepted = { ...one, expectedOfferRevision: 2 };
    expect((await send(accepted, "owner")).status).toBe(200);
    expect(heroPoints()).toBe(initial - 1);
    expect((await send({ ...accepted, expectedVersion: 5 }, "owner")).status).toBe(200);
    expect(heroPoints()).toBe(initial - 1);
  });

});
