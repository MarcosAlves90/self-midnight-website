import { createHash } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import type { Campaign } from "@/modules/campaigns";
import { createNpcTemplate } from "@/modules/gm-prep/prep";
import { disarmCharacter } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { sceneEnvironmentFixture } from "@/modules/encounter-session-state/application/scene-environment.fixture";
import { reconcileSceneSummons } from "@/modules/encounter-session-state/application/scene-summon-lifecycle";
import { applySessionEvent } from "@/modules/session-state";
import { getEnhancedTraitRank } from "@/modules/power-uses/domain/enhanced-trait-session";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const mocks = vi.hoisted(() => ({ verifyIdToken: vi.fn(), getAdminDb: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => mocks);
import { POST } from "./route";

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

function setup() {
  vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", "");
  const { actor, record } = sceneEnvironmentFixture();
  const minion = { ...disarmCharacter("helper", 2, 0), userId: "gm", status: { powerLevel: 3, extraPoints: 0 } };
  const campaign: Campaign = {
    id: "campaign", name: "Test", ownerUserId: "gm", version: 1, invitations: [], vehicleAssetIds: [],
    createdAt: new Date(0), updatedAt: new Date(0),
    members: [
      { userId: "gm", role: "administrator", characterIds: [minion.id], joinedAt: new Date(0) },
      { userId: "actor", role: "member", characterIds: [actor.id], joinedAt: new Date(0) },
    ],
  };
  const key = createHash("sha256").update(JSON.stringify(["gm", minion.id])).digest("hex");
  const template = createNpcTemplate(campaign, "gm", {
    sheetId: minion.id, role: "minion", animalMinion: false, estimatedPowerLevel: 3, context: "Treino",
  }, minion);
  actor.powers = [
    { id: "summon", name: "Capanga", rank: 3, modifiers: [], descriptors: [],
      effects: EFFECTS.filter(({ id }) => id === "invocar"), effectOptions: { invocar: { summonTemplateId: minion.id } } },
    { id: "adapt", name: "Adaptação", rank: 1, modifiers: [], descriptors: [],
      effects: EFFECTS.filter(({ id }) => id === "variavel"), effectOptions: { variavel: { variableScope: "adaptação-motora" } } },
  ];
  const documents = new Map<string, unknown>([
    ["encounters/" + record.id, record], ["users/actor/characters/" + actor.id, actor],
    ["users/gm/characters/" + minion.id, minion], ["gmEncounterPrep/" + record.id, { campaignId: campaign.id }],
    ["campaigns/" + campaign.id, campaign], ["gmCampaignPrep/" + campaign.id + "/npcTemplates/" + key, template],
  ]);
  type Ref = { id: string; path: string };
  function collection(path: string) { return { doc: (id: string) => ({
    id, path: path + "/" + id, collection: (sub: string) => collection(path + "/" + id + "/" + sub),
  }) }; }
  const update = vi.fn((ref: Ref, patch: object) => {
    const prior = documents.get(ref.path);
    documents.set(ref.path, { ...prior as object, ...patch });
  });
  const tx = {
    get: async (ref: Ref) => ({ id: ref.id, exists: documents.has(ref.path), data: () => documents.get(ref.path) }),
    update,
  };
  mocks.getAdminDb.mockReturnValue({ collection, runTransaction: (fn: (trx: typeof tx) => unknown) => fn(tx) });
  function send(uid: string, event: object) {
    mocks.verifyIdToken.mockResolvedValueOnce({ uid, admin: uid === "gm" || uid === "stranger" });
    return POST(new Request("http://test.invalid/events", {
      method: "POST", headers: { authorization: "Bearer test", "content-type": "application/json" },
      body: JSON.stringify({ event }),
    }), { params: Promise.resolve({ encounterId: record.id }) });
  }
  return { send, update, documents, record, actor, minion, key };
}

const summon = { type: "manage-scene-summon", participantId: "actor", powerId: "summon", expectedVersion: 4, operation: "activate" };
const variable = { type: "manage-scene-variable", participantId: "actor", powerId: "adapt", expectedVersion: 4,
  operation: "configure", choices: ["FOR:2"] };

it("loads only the bound GM template and stages one durable summoned minion", async () => {
  const { send, update, documents, minion, key, record } = setup();
  expect((await send("actor", summon)).status).toBe(403);
  expect((await send("stranger", summon)).status).toBe(403);
  expect((await send("gm", { ...summon, templateId: minion.id })).status).toBe(400);
  const path = "gmCampaignPrep/campaign/npcTemplates/" + key;
  const row = documents.get(path);
  documents.delete(path);
  expect((await send("gm", summon)).status).toBe(409);
  expect(update).not.toHaveBeenCalled();
  documents.set(path, row);
  const accepted = await send("gm", summon);
  expect(accepted.status, await accepted.clone().text()).toBe(200);
  const saved = documents.get("encounters/" + record.id) as EncounterDocument;
  const token = saved.state.sceneSummons?.[0]?.token ?? "";
  expect(saved.state.pendingSceneSummonsById?.[token]).toBe(1);
  expect(saved.state.participants[token]).toMatchObject({ characterId: minion.id, userId: "gm" });
  expect(saved.session?.participants[token].conditions).toMatchObject([{ conditionId: "tonto" }]);
  expect((await send("gm", summon)).status).toBe(409);
  expect(update).toHaveBeenCalledTimes(1);
});

it("persists only a referee-authorized and budgeted Variable configuration", async () => {
  const { send, documents, update, record, actor } = setup();
  expect((await send("actor", variable)).status).toBe(403);
  expect((await send("gm", { ...variable, choices: ["FOR:2", "AGI:1"] })).status).toBe(409);
  expect(update).not.toHaveBeenCalled();
  const accepted = await send("gm", variable);
  expect(accepted.status, await accepted.clone().text()).toBe(200);
  const saved = documents.get("encounters/" + record.id) as EncounterDocument;
  expect(getEnhancedTraitRank(saved.session, "actor", "ability", "FOR")).toBe(2);
  expect(saved.state.actionsByParticipant.actor.standard).toBe(0);
  expect(actor.powers[1].effects[0].id).toBe("variavel");
  expect((await send("gm", variable)).status).toBe(409);
  expect(update).toHaveBeenCalledTimes(1);
});

it.each(["incapacitated", "dead", "injured"] as const)(
  "preserves the first source binding across retired campaign templates at the HTTP boundary (%s)", async (status) => {
    const { send, update, documents, record, actor } = setup();
    const second = { ...actor.powers[0], id: "second-summon" };
    actor.powers = [...actor.powers, second];
    expect((await send("gm", summon)).status).toBe(200);
    const path = "encounters/" + record.id;
    const staged = documents.get(path) as EncounterDocument;
    const token = staged.state.sceneSummons![0].token;
    let session = { ...staged.session!, participants: { ...staged.session!.participants,
      [token]: { ...staged.session!.participants[token], damage: 2, fatigue: 1 } } };
    if (status !== "injured") session = applySessionEvent(session, { type: "apply-condition", condition: {
      id: "minion-end", participantId: token, label: status, conditionId: status, components: ["condition"],
    } }).state;
    const retired = reconcileSceneSummons({ ...staged.state, round: 2 }, session, { participantId: "actor", round: 2 });
    const ready = { ...staged, state: { ...retired.encounter, actionsByParticipant: { ...retired.encounter.actionsByParticipant,
      actor: { standard: 1, move: 1, free: 1 } } }, session: retired.session, version: 6 };
    documents.set(path, ready);
    update.mockClear();
    const denied = await send("gm", { ...summon, expectedVersion: 6, powerId: second.id });
    expect(denied.status, await denied.clone().text()).toBe(409);
    expect(await denied.json()).toMatchObject({ message: expect.stringContaining("outra fonte") });
    expect(update).not.toHaveBeenCalled();
    expect(documents.get(path)).toBe(ready);
    expect(ready.state.retiredSceneSummons).toMatchObject([{ token, damage: 2, fatigue: 1,
      canReturn: status === "injured", ...(status === "dead" ? { permanentlyUnavailable: true } : {}) }]);
    expect(ready.state.actionsByParticipant.actor.standard).toBe(1);
  },
);
