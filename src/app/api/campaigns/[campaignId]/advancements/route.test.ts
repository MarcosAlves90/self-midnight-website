import { beforeEach, expect, it, vi } from "vitest";
const mocked = vi.hoisted(() => ({ getAdminDb: vi.fn(), verifyIdToken: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => mocked);
import { POST } from "./route";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import { INITIAL_SKILLS } from "@/lib/character/skills";

type Row = Record<string, unknown>;
const database = new Map<string, Row>();
const campaignPath = "campaigns/c";
const sheetPath = "users/owner/characters/hero";
let revision = 1;
let approved = true;

function collection(path: string) {
  return {
    doc: (id: string) => ({ path: path + "/" + id,
      collection: (name: string): ReturnType<typeof collection> => collection(path + "/" + id + "/" + name) }),
    orderBy: () => ({ limit: () => ({ path, query: true }) }),
  };
}
beforeEach(() => {
  revision = 1;
  approved = true;
  database.clear();
  database.set(campaignPath, { ownerUserId: "gm", members: [{ userId: "owner", role: "member", characterIds: ["hero"] }] });
  database.set(sheetPath, { userId: "owner", version: 2 });
  const tx = {
    get: async ({ path, query }: { path: string; query?: boolean }) => query
      ? { docs: approved ? [{ data: () => ({ kind: "approved", revision: "1:0" }) }] : [] }
      : { id: path.split("/").at(-1), exists: database.has(path), data: () => database.get(path), updateTime: { seconds: revision, nanoseconds: 0 } },
    set: ({ path }: { path: string }, data: Row) => { database.set(path, data); },
    update: ({ path }: { path: string }, data: Row) => { database.set(path, { ...database.get(path), ...data }); revision++; },
  };
  mocked.getAdminDb.mockReturnValue({ collection, runTransaction: (fn: (transaction: typeof tx) => unknown) => fn(tx) });
  mocked.verifyIdToken.mockImplementation(async (uid: string) => ({ uid }));
});

vi.mock("@/lib/mappers/character-mapper", () => ({
  serializeAttributes: (value: unknown) => value,
  serializeSkills: (value: unknown) => value,
  mapFirestoreToCharacter: (id: string, stored: Row) => ({
    id, createdAt: new Date(), updatedAt: new Date(), identity: {}, awardedPowerPoints: 4,
    attributes: structuredClone(INITIAL_ATTRIBUTES), skills: structuredClone(INITIAL_SKILLS), powers: [], advantages: [],
    status: { powerLevel: 10, extraPoints: 0 }, defenses: { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 },
    ...stored,
  }),
}));

const params = { params: Promise.resolve({ campaignId: "c" }) };
const payload = { characterId: "hero", version: 2, key: "op-one", lines: [{ kind: "ability", id: "FOR", ranks: 1 }] };
function submit(uid: string, body = payload) {
  return POST(new Request("http://localhost/api/campaigns/c/advancements", {
    method: "POST", headers: { Authorization: `Bearer ${uid}` }, body: JSON.stringify(body),
  }), params);
}
it("rejects unauthorized and unapproved advancements before writing", async () => {
  expect((await submit("outsider")).status).toBe(404);
  approved = false;
  expect((await submit("owner")).status).toBe(409);
  expect(database.size).toBe(2);
});
it("records authoritative cost and approval revision once across a replay", async () => {
  const response = await submit("owner");
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ receipt: { cost: 2, availableAfter: 2, actorId: "owner" } });
  expect((await submit("owner")).status).toBe(200);
  expect((await submit("owner", { ...payload, key: "op-two", version: 3 })).status).toBe(409);
  expect(database.get(sheetPath)?.version).toBe(3);
  expect(database.get(sheetPath + "/advancementState/spent")).toEqual({ spent: 2 });
  expect([...database.keys()].filter((key) => key.includes("/advancementHistory/"))).toHaveLength(1);
});

it("keeps the authenticated advancement and stored legacy power intact when the profile audit is informational", async () => {
  const legacyPower = {
    id: "legacy-armor", name: "Armadura legada", rank: 2, descriptors: ["metal"], modifiers: [],
    effects: [{ id: "protecao", name: "Proteção", baseCost: 9, description: "",
      category: "defesa", action: "nenhuma", range: "pessoal", duration: "permanente" }],
  };
  database.set(sheetPath, { userId: "owner", version: 2, powers: [legacyPower] });
  const response = await submit("owner");
  expect(response.status, await response.clone().text()).toBe(200);
  expect(await response.json()).toMatchObject({ receipt: { cost: 2, availableAfter: 2 } });
  expect(database.get(sheetPath)?.powers).toEqual([legacyPower]);
});

function seedDefenseTradeOff(dodge = 4) {
  const ranks: Record<string, number> = { AGI: 8, LUT: 10, VIG: 4 };
  database.set(sheetPath, {
    userId: "owner", version: 2,
    attributes: INITIAL_ATTRIBUTES.map((attribute) => ({
      ...attribute, value: ranks[attribute.id] ?? attribute.value,
    })),
    defenses: { esquiva: dodge, aparar: 2, resistencia: 0, fortitude: 8, vontade: 8 },
    powers: [{ id: "armor", name: "Armadura", rank: 2, modifiers: [], descriptors: [],
      effects: [{ id: "protecao", name: "Proteção", baseCost: 1, description: "",
        category: "defesa", action: "nenhuma", range: "pessoal", duration: "permanente" }] }],
    advantages: [{ id: "roll", advantageId: "rolamento_defensivo", ranks: 2 }],
  });
}

it.each([
  [{ kind: "ability", id: "AGI", ranks: 1 }, "esquiva+resistencia"],
  [{ kind: "defense", id: "aparar", ranks: 1 }, "aparar+resistencia"],
  [{ kind: "defense", id: "vontade", ranks: 1 }, "fortitude+vontade"],
] as const)("does not write the sheet, point balance or history for a projected defense cap violation: %j", async (line, pair) => {
  seedDefenseTradeOff();
  const before = structuredClone([...database]);
  const response = await submit("owner", { ...payload, lines: [line] });
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({ message: `defenses.${pair}: total projetado 21 excede 2x NP (20).` });
  expect([...database]).toEqual(before);
  expect(revision).toBe(1);
});

it("persists an advancement to precisely the inclusive projected defense ceiling", async () => {
  seedDefenseTradeOff(3);
  const response = await submit("owner", { ...payload, lines: [{ kind: "defense", id: "esquiva", ranks: 1 }] });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ receipt: { cost: 1, availableAfter: 3 } });
  expect(database.get(sheetPath)).toMatchObject({ version: 3, defenses: { esquiva: 4 } });
  expect(database.get(sheetPath + "/advancementState/spent")).toEqual({ spent: 1 });
  expect([...database.keys()].filter((key) => key.includes("/advancementHistory/"))).toHaveLength(1);
});

it("rejects direct Toughness purchases before any advancement write", async () => {
  const before = structuredClone([...database]);
  const response = await submit("owner", {
    ...payload, lines: [{ kind: "defense", id: "resistencia", ranks: 1 }],
  });
  expect(response.status).toBe(400);
  expect((await response.json()).message).toMatch(/defenses\.resistencia/);
  expect([...database]).toEqual(before);
  expect(revision).toBe(1);
});
