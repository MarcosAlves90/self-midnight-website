import { beforeEach, expect, it, vi } from "vitest";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { createEncounterDocument, type EncounterDocument } from "@/services/repository/encounter-repo";

const mocks = vi.hoisted(() => ({ db: vi.fn(), verify: vi.fn(), random: vi.fn() }));
vi.mock("node:crypto", async (load) => ({ ...await load<typeof import("node:crypto")>(), randomInt: mocks.random }));
vi.mock("@/lib/firebaseAdmin", () => ({ getAdminDb: mocks.db, verifyIdToken: mocks.verify }));
vi.mock("@/lib/account-erasure-write-guard", () => ({ assertAccountsNotUnderErasure: vi.fn(), assertAccountNotUnderErasure: vi.fn() }));
import { GET, POST } from "./route";
import { POST as addToTabletop } from "../tabletop/route";

const store = new Map<string, unknown>();
function ref(collection: string, id: string): {
  id: string; key: string; collection: (child: string) => { doc: (childId: string) => ReturnType<typeof ref> };
} {
  const key = `${collection}/${id}`;
  return { id, key, collection: (child) => ({ doc: (childId) => ref(`${key}/${child}`, childId) }) };
}
function makeMap(id: string, stats: number, adminId = "gm", status: "active" | "ended" = "active") {
  const f = disarmFixture();
  const document: EncounterDocument = {
    id, adminId, status, title: id, version: 1, createdAt: new Date(0), updatedAt: new Date(0),
    participantUserIds: ["actor", "holder"], state: { ...f.encounter, id },
    session: { ...f.session, participants: { ...f.session.participants,
      actor: { ...f.session.participants.actor, heroPoints: stats } } },
  };
  store.set(`encounters/${id}`, document);
  return document;
}
function doc(id: string) { return store.get(`encounters/${id}`) as EncounterDocument; }

beforeEach(() => {
  store.clear();
  mocks.verify.mockImplementation(async (token: string) => ({ uid: token }));
  mocks.db.mockReturnValue({
    collection: (name: string) => ({
      doc: (id: string) => ref(name, id),
    }),
    runTransaction: async (run: (tx: object) => Promise<unknown>) => {
      // Simulate Firestore's optimistic retries without sharing any writes from a losing attempt.
      for (let attempt = 0; attempt < 3; attempt++) {
        const reads = new Map<string, unknown>();
        const writes = new Map<string, unknown>();
        const deletes = new Set<string>();
        const result = await run({
          get: async ({ id, key }: { id: string; key: string }) => {
            if (writes.size || deletes.size) throw new Error("Firestore reads must precede writes");
            if (!reads.has(key)) reads.set(key, store.get(key));
            const value = reads.get(key);
            return { id, exists: value !== undefined, data: () => value };
          },
          create: ({ key }: { key: string }, input: unknown) => {
            if (reads.get(key) !== undefined || writes.has(key)) throw new Error("Duplicate document");
            writes.set(key, input);
          },
          set: ({ key }: { key: string }, input: unknown) => writes.set(key, input),
          delete: ({ key }: { key: string }) => deletes.add(key),
          update: ({ key }: { key: string }, patch: object) => writes.set(key, { ...(reads.get(key) as object), ...patch }),
        });
        if ([...reads].some(([key, value]) => store.get(key) !== value)) continue;
        for (const [key, value] of writes) store.set(key, value);
        for (const key of deletes) store.delete(key);
        return result;
      }
      throw new Error("Transaction contention");
    },
  });
});

const context = (id: string) => ({ params: Promise.resolve({ encounterId: id }) });
const start = { action: "start", adventureId: "story", expectedVersion: 1, seriesPowerLevel: 10 };
function post(id: string, body: object, actor = "gm") {
  return POST(new Request("https://example.test/adventure", { method: "POST",
    headers: { authorization: `Bearer ${actor}`, "content-type": "application/json" }, body: JSON.stringify(body) }), context(id));
}
function get(id: string, actor: string, query = "") {
  return GET(new Request("https://example.test/adventure" + query, { headers: { authorization: `Bearer ${actor}` } }), context(id));
}
const switchTo = { action: "activate-map", adventureId: "story", revision: 1, expectedVersion: 1, expectedPreviousVersion: 2 };

it("atomically shares the actively earned Hero Point balance across independent encounter maps", async () => {
  makeMap("a", 0);
  makeMap("b", 99);
  expect((await post("a", start)).status).toBe(200);
  expect((await (await post("a", start)).json()).adventure.replay).toBe(true);
  expect(doc("a").version).toBe(2);
  const active = doc("a");
  expect(active.session?.participants.actor.heroPoints).toBe(1);
  const session = active.session!;
  store.set("encounters/a", { ...active, session: { ...session, participants: { ...session.participants,
    actor: { ...session.participants.actor, heroPoints: 0 } } }, version: 3 });
  expect((await post("b", { ...switchTo, expectedPreviousVersion: 3 })).status).toBe(200);
  expect(doc("a").state.standaloneAdventure?.paused).toBe(true);
  expect(doc("b").state.standaloneAdventure?.paused).toBe(false);
  expect(doc("b").session?.participants.actor.heroPoints).toBe(0);
  expect(doc("a").session?.participants.actor.heroPoints).toBe(0);
  const view = await (await get("b", "actor")).json();
  expect(view).toMatchObject({ adventure: { id: "story", round: 1, revision: 2, isActiveMap: true } });
  expect(view.adventure).not.toHaveProperty("bank");
  expect(view.adventure).not.toHaveProperty("activeMapId");
  expect((await post("b", switchTo)).status).toBe(409);
});

async function setupSpentPointOnAbsentMap() {
  makeMap("a", 0);
  const lobby = createEncounterDocument({ title: "B", tabletop: true, participants: [] }, "b", "gm");
  store.set("encounters/b", { ...lobby, participantUserIds: ["actor"] });
  expect((await post("a", start)).status).toBe(200);
  const active = doc("a");
  store.set("encounters/a", { ...active, session: { ...active.session!, participants: { ...active.session!.participants,
    actor: { ...active.session!.participants.actor, heroPoints: 0 } } }, version: 3 });
  store.set("users/actor/characters/char-actor", {
    userId: "actor", identity: { name: "A" }, status: { powerLevel: 10 },
    attributes: [], skills: [], advantages: [], powers: [],
  });
  expect((await post("b", { ...switchTo, expectedPreviousVersion: 3 })).status).toBe(200);
  expect(Object.keys(doc("b").session?.participants ?? {})).toEqual([]);
  return () => addToTabletop(new Request("https://example.test/tabletop", {
    method: "POST", headers: { authorization: "Bearer actor", "content-type": "application/json" },
    body: JSON.stringify({ type: "add-character", characterId: "char-actor" }),
  }), context("b"));
}

it("restores an exact zero when a linked sheet joins after map activation", async () => {
  const add = await setupSpentPointOnAbsentMap();
  const enrollment = await add();
  expect(enrollment.status, await enrollment.text()).toBe(200);
  expect(Object.values(doc("b").session!.participants).map(({ heroPoints }) => heroPoints)).toEqual([0]);
  expect((await add()).status).toBe(409);
  const returned = await post("a", { ...switchTo, revision: 2, expectedPreviousVersion: 3, expectedVersion: 4 });
  expect(returned.status, await returned.text()).toBe(200);
  expect(doc("a").session?.participants.actor.heroPoints).toBe(0);
});

it("does not enroll on a just-paused map or lose the balance when enrollment races a map switch", async () => {
  const add = await setupSpentPointOnAbsentMap();
  const results = await Promise.all([add(), post("a", { ...switchTo, revision: 2, expectedPreviousVersion: 2, expectedVersion: 4 })]);
  expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
  if (results[1].status === 200) {
    expect(doc("b").session?.participants).toEqual({});
    expect((await add()).status).toBe(409);
  } else {
    expect(Object.values(doc("b").session!.participants).map(({ heroPoints }) => heroPoints)).toEqual([0]);
  }
  expect(doc("a").session?.participants.actor.heroPoints).toBe(0);
});

it("does not disclose or alter foreign and ended maps, or combine campaign and independent balances", async () => {
  makeMap("a", 2); makeMap("b", 1, "other"); makeMap("ended", 8, "gm", "ended"); makeMap("legacy", 8);
  store.set("encounterLuck/legacy", { adventureId: "legacy", campaignId: "campaign" });
  expect((await post("a", start, "actor")).status).toBe(403);
  expect((await get("a", "outsider")).status).toBe(403);
  expect((await post("a", { ...start, bank: { fake: 99 } })).status).toBe(400);
  expect((await post("a", start)).status).toBe(200);
  expect((await post("b", switchTo)).status).toBe(403);
  expect((await post("ended", switchTo)).status).toBe(409);
  expect((await post("legacy", switchTo)).status).toBe(409);
  expect(doc("a").version).toBe(2);
  expect(doc("ended").version).toBe(1);
});

it("opens the owner's verified roll and consumes Luck only once before finalizing the check", async () => {
  makeMap("a", 2);
  makeMap("b", 1);
  mocks.random.mockReset().mockReturnValueOnce(3).mockReturnValueOnce(7);
  store.set("users/actor/characters/char-actor", {
    userId: "actor", identity: { name: "A" }, status: { powerLevel: 10 },
    attributes: [{ id: "AGI", value: 2 }], skills: [{ id: "ACRO", value: 4 }],
    advantages: [{ id: "luck", advantageId: "sorte", ranks: 2 }], powers: [],
  });
  expect((await post("a", start)).status).toBe(200);
  const intent = { action: "prepare-check", adventureId: "story", revision: 1, expectedVersion: 2, id: "check-1",
    participantId: "actor", skillId: "ACRO", difficulty: 15 };
  expect((await post("a", { ...intent, modifier: 50 })).status).toBe(400);
  const prepared = await post("a", intent);
  expect(prepared.status, await prepared.text()).toBe(200);
  expect(mocks.random).not.toHaveBeenCalled();
  const check = (action: string, revision: number) => ({ action, adventureId: "story", id: "check-1", expectedVersion: 2, revision });
  expect((await post("b", { ...switchTo, revision: 2 })).status).toBe(409);
  expect((await post("a", check("roll-check", 2), "holder")).status).toBe(409);
  const opened = await post("a", check("roll-check", 2), "actor");
  expect(opened.status).toBe(200);
  const initial = (await opened.json()).adventure.check.roll;
  expect(initial).toMatchObject({ initialD20: 3, total: 9, canSpend: true });
  expect(initial).not.toHaveProperty("outcome");
  expect((await post("a", check("roll-check", 3), "actor")).status).toBe(200);
  expect(mocks.random).toHaveBeenCalledTimes(1);
  const finished = await post("a", check("luck", 3), "actor");
  expect(finished.status).toBe(200);
  expect((await finished.json()).adventure.check.roll).toMatchObject({
    decision: "luck", finalD20: 17, remaining: 1, outcome: "success",
  });
  expect((await post("a", check("luck", 3), "actor")).status).toBe(200);
  const reloaded = await (await get("a", "actor")).json();
  expect(reloaded.check.roll).toMatchObject({ decision: "luck", finalD20: 17, canSpend: false });
  expect((await (await get("a", "holder")).json()).check).toBeNull();
  expect(mocks.random).toHaveBeenCalledTimes(2);
  expect(doc("a").session?.participants.actor.heroPoints).toBe(1);
});

it("offers only the active linked sheet's eligible specialization to the GM and persists its label", async () => {
  makeMap("a", 0);
  store.set("users/actor/characters/char-actor", {
    userId: "actor", identity: { name: "A" }, status: { powerLevel: 10 },
    attributes: [], skills: [{ id: "arcane-lore", parentId: "ESPECIALIDADE", specialization: "Conhecimento arcano", value: 4 }],
    advantages: [], powers: [],
  });
  expect((await post("a", start)).status).toBe(200);
  const gm = await (await get("a", "gm", "?participant=actor")).json();
  expect(gm.skillOptions).toMatchObject({ participantId: "actor" });
  expect(gm.skillOptions.options).toContainEqual({ id: "arcane-lore", label: "ESP: Conhecimento arcano" });
  expect(gm.skillOptions.options).not.toContainEqual(expect.objectContaining({ id: "ESPECIALIDADE" }));
  expect(await (await get("a", "holder", "?participant=actor")).json()).not.toHaveProperty("skillOptions");
  expect((await (await get("a", "gm", "?participant=foreign")).json()).skillOptions.options).toEqual([]);
  const prepared = await post("a", { action: "prepare-check", adventureId: "story", revision: 1, expectedVersion: 2,
    id: "specialized-check", participantId: "actor", skillId: "arcane-lore", difficulty: 15 });
  expect(prepared.status, await prepared.text()).toBe(200);
  expect((await (await get("a", "actor")).json()).check).toMatchObject({
    skillId: "arcane-lore", skillLabel: "ESP: Conhecimento arcano",
  });
});

it.each(["keep", "luck"] as const)("prepares and resolves %s for the canonical linked participant returned by tabletop enrollment", async (decision) => {
  const lobby = createEncounterDocument({ title: "Lobby", tabletop: true, participants: [] }, "a", "gm");
  store.set("encounters/a", { ...lobby, participantUserIds: ["actor"] });
  const characterId = "char:actor";
  store.set(`users/actor/characters/${characterId}`, {
    userId: "actor", identity: { name: "A" }, status: { powerLevel: 10 },
    attributes: [], skills: [{ id: "arcane-lore", parentId: "ESPECIALIDADE", specialization: "Lore", value: 4 }],
    advantages: [{ id: "luck", advantageId: "sorte", ranks: 2 }], powers: [],
  });
  const enrolled = await addToTabletop(new Request("https://example.test/tabletop", {
    method: "POST", headers: { authorization: "Bearer actor", "content-type": "application/json" },
    body: JSON.stringify({ type: "add-character", characterId }),
  }), context("a"));
  expect(enrolled.status, await enrolled.text()).toBe(200);
  const [participantId] = Object.keys(doc("a").state.participants);
  expect(participantId).toBe("character:actor:char%3Aactor");
  expect((await post("a", { ...start, expectedVersion: doc("a").version })).status).toBe(200);
  const options = await (await get("a", "gm", `?participant=${encodeURIComponent(participantId)}`)).json();
  expect(options.skillOptions).toMatchObject({ participantId, options: expect.arrayContaining([{ id: "arcane-lore", label: "ESP: Lore" }]) });
  const request = { adventureId: "story", expectedVersion: doc("a").version, id: "canonical-check" };
  const intent = { ...request, action: "prepare-check", revision: 1, participantId, skillId: "arcane-lore", difficulty: 15 };
  for (const invalid of ["", "constructor", "__proto__", "character::sheet", "character:actor:sheet/raw",
    "character:actor:sheet%", participantId + "\n", "character:actor:" + "a".repeat(8192)]) {
    expect((await post("a", { ...intent, participantId: invalid })).status).toBe(400);
  }
  expect((await post("a", { ...intent, id: participantId })).status).toBe(400);
  expect((await post("a", { ...intent, participantId: "character:foreign:char%3Aactor" })).status).toBe(409);
  expect((await post("a", intent)).status).toBe(200);
  mocks.random.mockReset().mockReturnValueOnce(3).mockReturnValueOnce(7);
  const rolled = await post("a", { ...request, action: "roll-check", revision: 2 }, "actor");
  expect(rolled.status).toBe(200);
  expect((await rolled.json()).adventure).toMatchObject({ presentationD20: 3, check: { participantId, roll: { canSpend: true } } });
  const replayOpen = await post("a", { ...request, action: "roll-check", revision: 3 }, "actor");
  expect(replayOpen.status).toBe(200);
  expect((await replayOpen.json()).adventure).not.toHaveProperty("presentationD20");
  const result = await post("a", { ...request, action: decision, revision: 3 }, "actor");
  expect(result.status).toBe(200);
  const resolved = (await result.json()).adventure;
  expect(resolved.check.roll).toMatchObject({ decision, finalD20: decision === "luck" ? 17 : 3 });
  if (decision === "luck") expect(resolved.presentationD20).toBe(7);
  else expect(resolved).not.toHaveProperty("presentationD20");
  const replayDecision = await post("a", { ...request, action: decision, revision: 3 }, "actor");
  expect(replayDecision.status).toBe(200);
  expect((await replayDecision.json()).adventure).not.toHaveProperty("presentationD20");
  expect(mocks.random).toHaveBeenCalledTimes(decision === "luck" ? 2 : 1);
});

it("counts observed initiative wraps once and preserves the total when the next map starts at a different round", async () => {
  makeMap("a", 2); makeMap("b", 1);
  expect((await post("a", start)).status).toBe(200);
  const auto = { action: "advance-round", adventureId: "story", revision: 1, expectedVersion: 2 };
  expect((await post("a", auto)).status).toBe(409);
  const current = doc("a");
  store.set("encounters/a", { ...current, state: { ...current.state, round: 3 }, version: 4 });
  for (let n = 0; n < 2; n++) {
    expect((await (await get("a", "gm")).json()).adventure.round).toBe(3);
  }
  const moved = await post("b", { ...switchTo, expectedPreviousVersion: 4 });
  expect(moved.status).toBe(200);
  expect((await moved.json()).adventure.round).toBe(3);
  expect((await (await get("b", "actor")).json()).adventure.round).toBe(3);
});

it("ends the active adventure, preserves its maps, and allows a new one on an unlinked map", async () => {
  makeMap("a", 2); makeMap("b", 1);
  expect((await post("a", start)).status).toBe(200);
  expect((await post("a", { action: "end", adventureId: "story", revision: 1, expectedVersion: 2 })).status).toBe(200);
  expect(doc("a").state.standaloneAdventure?.paused).toBe(true);
  expect(doc("a").session?.participants.actor.heroPoints).toBe(1);
  expect((await (await get("a", "actor")).json()).adventure.ended).toBe(true);
  expect((await post("b", { ...start, adventureId: "new-story" })).status).toBe(200);
  expect((await post("a", { ...start, adventureId: "third", expectedVersion: 3 })).status).toBe(409);
});

it("rejects the losing concurrent map switch and preserves the winner's single point balance", async () => {
  makeMap("a", 2); makeMap("b", 4); makeMap("c", 9);
  expect((await post("a", start)).status).toBe(200);
  const results = await Promise.all([post("b", switchTo), post("c", switchTo)]);
  expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
  const selected = (await (await get("a", "gm")).json()).adventure.activeMapId as "b" | "c";
  const unused = selected === "b" ? "c" : "b";
  expect(doc(selected).session?.participants.actor.heroPoints).toBe(1);
  expect(doc(unused).state.standaloneAdventure).toBeUndefined();
  expect(doc("a").version).toBe(3);
});
