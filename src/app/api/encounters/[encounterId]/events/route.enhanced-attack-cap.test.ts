import { activateProjectedDexterity, enhancedAttackCapFixture } from "@/modules/encounter-session-state/application/enhanced-attack-cap.fixture";
import { afterEach, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ verifyIdToken: vi.fn(), getAdminDb: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => mock);
import { POST } from "./route";
import { POST as attackDamage } from "../damage/route";

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it.each([{ rank: 5 }, { rank: 4 }, { rank: 4, useSpecialty: true }, { rank: 5, useSpecialty: true }])("checks purchased attack $rank (linked: $useSpecialty) before the trusted HTTP session commits Enhanced DES", async ({ rank, useSpecialty }) => {
  vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", "");
  const { record, actor, holder } = enhancedAttackCapFixture(rank);
  if (useSpecialty) {
    actor.advantages = [];
    actor.skills = [{ id: "solar", name: "Solar", specialization: "Solar", parentId: "COMBATE_DISTANCIA", attribute: "DES", value: rank }];
    actor.powers[1].effectOptions = { dano: { attackProfileSkillId: "solar" } };
  }
  const reference = { id: record.id };
  const lock = { id: "lock" };
  const sheet = { id: actor.id };
  const targetSheet = { id: holder.id };
  const update = vi.fn((_: unknown, patch: Partial<typeof record>) => Object.assign(record, patch));
  const get = (doc: typeof reference) => {
    if (doc === reference) return { exists: true, id: record.id, data: () => record };
    if (doc === targetSheet) return { exists: true, id: holder.id, data: () => holder };
    if (doc === sheet) return { exists: true, id: actor.id, data: () => actor };
    if (doc === lock) return { exists: false, data: () => undefined };
    throw new Error("Unexpected test document");
  };
  mock.verifyIdToken.mockResolvedValueOnce({ uid: "admin", admin: true });
  mock.getAdminDb.mockReturnValue({
    collection: (collection: string) => {
      if (collection === "encounters") return { doc: () => reference };
      if (collection === "privateAccountErasureLocks") return { doc: () => lock };
      if (collection === "users") return { doc: (owner: string) => ({
        collection: (sub: string) => ({ doc: (id: string) => {
          expect(sub).toBe("characters");
          if (owner === "actor" && id === actor.id) return sheet;
          if (owner === "holder" && id === holder.id) return targetSheet;
          throw new Error("Unexpected owner/sheet");
        } }),
      }) };
      throw new Error("Unexpected test collection " + collection);
    },
    runTransaction: (run: (tx: { get: typeof get; update: typeof update }) => Promise<unknown>) => run({ get, update }),
  });
  const response = await POST(new Request("http://test.invalid/events", {
    method: "POST",
    headers: { authorization: "Bearer test", "content-type": "application/json" },
    body: JSON.stringify({ event: activateProjectedDexterity }),
  }), { params: Promise.resolve({ encounterId: record.id }) });
  const body = await response.json();
  if (rank === 5) {
    expect(response.status).toBe(409);
    expect(body.message).toMatch(/Nível de Poder de um ataque direto/);
    expect(update).not.toHaveBeenCalled();
  } else {
    expect(response.status).toBe(200);
    expect(body.encounter.version).toBe(5);
    expect(update).toHaveBeenCalledOnce();
    expect(update.mock.calls[0][1].session?.participants.actor.activeEnhancedTraits).toMatchObject([
      { powerId: "dexterity", additions: [{ traitId: "DES", rank: 1 }] },
    ]);
    mock.verifyIdToken.mockResolvedValueOnce({ uid: "actor" });
    vi.spyOn(Math, "random").mockReturnValue(0.56);
    const attack = await attackDamage(new Request("http://test.invalid/damage", {
      method: "POST",
      headers: { authorization: "Bearer test", "content-type": "application/json" },
      body: JSON.stringify({ powerId: "blast", effectId: "dano", targetId: "holder" }),
    }), { params: Promise.resolve({ encounterId: record.id }) });
    expect(attack.status).toBe(200);
    expect((await attack.json()).summary).toMatchObject({ attackTotal: 22 });
  }
});
