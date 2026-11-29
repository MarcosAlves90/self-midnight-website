import { concentrationDelayFixture } from "@/test/fixtures/concentration-delay";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resistanceFixture } from "@/modules/encounter-session-state/application/extra-effort-resistance.fixture";
import { applySessionEvent } from "@/modules/session-state";
import { applyEncounterEvent } from "@/modules/encounter-state";

const mock = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  getAdminDb: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => mock);
import { POST } from "./route";

function fixture(startOnCaster = false, initial?: EncounterDocument) {
  vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", "");
  let stored = initial ?? resistanceFixture();
  if (!initial) stored = {
    ...stored,
    state: startOnCaster
      ? applyEncounterEvent(stored.state, { type: "advance-turn" }).state
      : stored.state,
    session: applySessionEvent(stored.session!, {
      type: "use-extra-effort", participantId: "target", benefit: "save", turnKey: "1:target",
    }).state,
  };
  const update = vi.fn((_: unknown, patch: Partial<typeof stored>) => {
    stored = { ...stored, ...patch };
  });
  const reference = { id: stored.id };
  const missingLock = { id: "test-erasure-lock" };
  const collection = (name: string) => {
    if (name === "privateAccountErasureLocks") return { doc: () => missingLock };
    if (name !== "encounters") throw new Error("Unexpected test collection");
    return { doc: () => reference };
  };
  mock.getAdminDb.mockReturnValue({
    collection,
    runTransaction: async (callback: (tx: unknown) => Promise<unknown>) => callback({
      get: (target: unknown) => {
        if (target === missingLock) return { exists: false, data: () => undefined };
        if (target !== reference) throw new Error("Unexpected test document");
        return { id: reference.id, exists: true, data: () => stored };
      },
      update,
    }),
  });
  return { update, read: () => stored };
}

const preference = {
  type: "set-extra-effort-fatigue-recovery",
  participantId: "target",
  enabled: true,
  expectedVersion: 3,
};

function send(uid: string, event: object, admin = false) {
  mock.verifyIdToken.mockResolvedValueOnce({ uid, admin });
  return POST(new Request("http://test.invalid/api/encounters/encounter-1/events", {
    method: "POST",
    headers: { authorization: "Bearer test", "content-type": "application/json" },
    body: JSON.stringify({ event }),
  }), { params: Promise.resolve({ encounterId: "encounter-1" }) });
}

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("Extra Effort fatigue recovery preference API", () => {
  it("settles a previously selected recovery when the preceding actor delays", async () => {
    const { read, update } = fixture(true);
    expect(read().state.activeParticipantId).toBe("caster");
    expect((await send("owner-1", preference)).status).toBe(200);
    const delayed = await send("admin", { type: "delay-turn", participantId: "caster" }, true);
    expect(delayed.status, await delayed.text()).toBe(200);
    expect(read().state).toMatchObject({ activeParticipantId: "target", round: 2 });
    expect(read().session?.participants.target).toMatchObject({
      heroPoints: 0, fatigue: 0, extraEffort: { pendingFatigue: 0 },
    });
    expect(read().session?.participants.target.extraEffort.useHeroPointForFatigue).toBeUndefined();
    expect(update).toHaveBeenCalledTimes(2);
  });

  it("releases expired suppression and settles opted-in fatigue in the same persisted round-wrap Delay", async () => {
    const { document, caster, owner, delay, activate, targetId } = concentrationDelayFixture(true);
    const used = applySessionEvent(document.session!, {
      type: "use-extra-effort",
      participantId: targetId,
      benefit: "save",
      turnKey: `2:${targetId}`,
    }).state;
    const { read, update } = fixture(false, { ...document, session: used });
    const preference = {
      type: "set-extra-effort-fatigue-recovery",
      participantId: targetId,
      enabled: true,
      expectedVersion: document.version,
    };
    expect((await send(owner, preference)).status).toBe(200);
    expect((await send(caster, delay)).status).toBe(200);
    expect(read().state).toMatchObject({ round: 3, activeParticipantId: targetId, nullifySuppressions: [] });
    expect(read().session?.participants[targetId]).toMatchObject({
      heroPoints: 0, fatigue: 0, extraEffort: { pendingFatigue: 0 },
    });
    expect(read().session?.participants[targetId].extraEffort.useHeroPointForFatigue).toBeUndefined();
    expect((await send(caster, delay)).status).toBe(403);
    expect(update).toHaveBeenCalledTimes(2);
    expect((await send(owner, activate)).status).toBe(200);
    expect(read().session?.participants[targetId]).toMatchObject({
      heroPoints: 0, fatigue: 0, protectionEffects: [{ status: "active" }],
    });
  });

  it("applies incoming fatigue after Delay without spending an unrequested Hero Point", async () => {
    const { read } = fixture(true);
    const delayed = await send("admin", { type: "delay-turn", participantId: "caster" }, true);
    expect(delayed.status, await delayed.text()).toBe(200);
    expect(read().session?.participants.target).toMatchObject({
      heroPoints: 1, fatigue: 1, extraEffort: { pendingFatigue: 0 },
    });
  });

  it("accepts only the owner and does not spend or write again on a stale retry", async () => {
    const { update, read } = fixture();
    expect((await send("admin", preference, true)).status).toBe(403);
    expect((await send("caster-1", preference)).status).toBe(403);
    expect(update).not.toHaveBeenCalled();
    const saved = await send("owner-1", preference);
    expect(saved.status, await saved.text()).toBe(200);
    expect(read().session?.participants.target).toMatchObject({
      heroPoints: 1, fatigue: 0,
      extraEffort: { pendingFatigue: 1, useHeroPointForFatigue: true },
    });
    expect(read().version).toBe(4);
    expect((await send("owner-1", preference)).status).toBe(409);
    expect((await send("owner-1", { ...preference, expectedVersion: 4, heroPoints: 5 })).status).toBe(400);
    expect(update).toHaveBeenCalledTimes(1);
    const cancelled = await send("owner-1", { ...preference, enabled: false, expectedVersion: 4 });
    expect(cancelled.status).toBe(200);
    expect(read().session?.participants.target.extraEffort.useHeroPointForFatigue).toBeUndefined();
  });
});
