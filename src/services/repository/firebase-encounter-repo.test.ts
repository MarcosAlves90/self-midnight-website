import { afterEach, describe, expect, it, vi } from "vitest";
import type { EncounterEventCommand } from "@/modules/encounter-state";

const authState = vi.hoisted(() => ({
  getIdToken: vi.fn(async () => "test-token"),
}));

vi.mock("firebase/auth", () => ({
  getAuth: () => ({ currentUser: { getIdToken: authState.getIdToken } }),
}));
vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  onSnapshot: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
}));
vi.mock("@/lib/firebase", () => ({ db: {} }));

import { FirebaseEncounterRepository } from "./firebase-encounter-repo";

const event: EncounterEventCommand = {
  type: "stand-up",
  participantId: "character:owner%3A1:hero%2F1",
  method: "acrobatics",
};

function responseBody(standUpCheck: unknown) {
  return {
    encounter: {
      id: "encounter-1",
      adminId: "admin-1",
      title: "Levantar-se",
      participantUserIds: ["owner:1"],
      state: {
        participants: {},
        initiativeOrder: [],
        actionsByParticipant: {},
      },
      status: "active",
      version: 2,
      createdAt: "2026-09-29T12:00:00.000Z",
      updatedAt: "2026-09-29T12:01:00.000Z",
    },
    standUpCheck,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  authState.getIdToken.mockReset().mockResolvedValue("test-token");
});

describe("FirebaseEncounterRepository stand-up response", () => {
  it("attaches the validated server check to the returned encounter only", async () => {
    const check = {
      outcome: "success",
      difficultyClass: 20,
      d20: 15,
      modifierTotal: 8,
      total: 23,
      explanation: "Sucesso por três pontos.",
    };
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify(responseBody(check)), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const repository = new FirebaseEncounterRepository("owner:1", false);
    const updated = await repository.applyEvent("encounter-1", event);

    expect(updated.standUpCheck).toEqual(check);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/encounters/encounter-1/events",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ event }),
        headers: expect.objectContaining({
          Authorization: "Bearer test-token",
        }),
      }),
    );
  });

  it("preserves an unawarded complication and its later adjudication reason", async () => {
    const occurrence = {
      id: "occurrence-1",
      sceneId: "encounter-1",
      participantId: "hero-1",
      complicationId: "complication-1",
      complicationName: "Proteção",
      complicationDescription: "Protege uma pessoa vulnerável.",
      description: "A pessoa ficou em perigo.",
      heroPointAwarded: false,
    };
    const awardedOccurrence = {
      ...occurrence,
      heroPointAwarded: true,
      heroPointAwardReason: "O GM confirmou o gatilho da regra.",
    };
    const encounter = {
      id: "encounter-1",
      adminId: "owner:1",
      title: "Teste",
      participantUserIds: ["owner:1"],
      state: {
        participants: {},
        initiativeOrder: [],
        actionsByParticipant: {},
      },
      session: {
        participants: {},
        complicationOccurrences: [awardedOccurrence],
      },
      status: "active",
      version: 2,
      createdAt: "2026-09-29T12:00:00.000Z",
      updatedAt: "2026-09-29T12:01:00.000Z",
    };
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            encounter,
            occurrence: awardedOccurrence,
            duplicate: false,
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const repository = new FirebaseEncounterRepository("owner:1", true);
    const result = await repository.executeComplication("encounter-1", {
      occurrenceId: "occurrence-1",
      participantId: "hero-1",
      complicationId: "complication-1",
      description: "A pessoa ficou em perigo.",
    });

    expect(result.occurrence).toEqual(awardedOccurrence);
    expect(result.encounter.session?.complicationOccurrences).toEqual([
      awardedOccurrence,
    ]);
  });

  it("preserves an unawarded complication in the Firebase response", async () => {
    const occurrence = {
      id: "occurrence-1",
      sceneId: "encounter-1",
      participantId: "hero-1",
      complicationId: "complication-1",
      complicationName: "Proteção",
      complicationDescription: "Protege uma pessoa vulnerável.",
      description: "A pessoa ficou em perigo.",
      heroPointAwarded: false,
    };
    const encounter = {
      id: "encounter-1",
      adminId: "owner:1",
      title: "Teste",
      participantUserIds: ["owner:1"],
      state: {
        participants: {},
        initiativeOrder: [],
        actionsByParticipant: {},
      },
      session: {
        participants: {},
        complicationOccurrences: [occurrence],
      },
      status: "active",
      version: 2,
      createdAt: "2026-09-29T12:00:00.000Z",
      updatedAt: "2026-09-29T12:01:00.000Z",
    };
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ encounter, occurrence, duplicate: false }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const repository = new FirebaseEncounterRepository("owner:1", true);
    const result = await repository.executeComplication("encounter-1", {
      occurrenceId: "occurrence-1",
      participantId: "hero-1",
      complicationId: "complication-1",
      description: "A pessoa ficou em perigo.",
    });

    expect(result.occurrence).toEqual(occurrence);
    expect(result.occurrence.heroPointAwarded).toBe(false);
    expect(result.occurrence).not.toHaveProperty("heroPointAwardReason");
    const sessionOccurrence =
      result.encounter.session?.complicationOccurrences?.[0];
    expect(result.encounter.session?.complicationOccurrences).toEqual([
      occurrence,
    ]);
    expect(sessionOccurrence).toEqual(occurrence);
    expect(sessionOccurrence?.heroPointAwarded).toBe(false);
    expect(sessionOccurrence).not.toHaveProperty("heroPointAwardReason");
  });

  it.each(["act-of-heroism", "roleplaying"] as const)(
    "posts an explicit %s grant through the Firebase repository",
    async (source) => {
      const grant = {
        id: `${source}-occurrence-1`,
        participantId: "hero-1",
        source,
        reason: `O GM confirmou ${source}.`,
      };
      const input = {
        occurrenceId: grant.id,
        participantId: grant.participantId,
        source,
        reason: grant.reason,
      };
      const encounter = {
        id: "encounter-1",
        adminId: "owner:1",
        title: "Teste",
        participantUserIds: ["owner:1"],
        state: {
          participants: {},
          initiativeOrder: [],
          actionsByParticipant: {},
        },
        session: {
          participants: {
            "hero-1": {
              conditions: [],
              damage: 0,
              fatigue: 0,
              heroPoints: 2,
              extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
              temporaryModifiers: [],
              heroPointGrants: [grant],
            },
          },
        },
        status: "active",
        version: 2,
        createdAt: "2026-09-29T12:00:00.000Z",
        updatedAt: "2026-09-29T12:01:00.000Z",
      };
      const fetchMock = vi.fn(
        async () =>
          new Response(JSON.stringify({ encounter, grant, duplicate: false }), {
            status: 200,
          }),
      );
      vi.stubGlobal("fetch", fetchMock);

      const repository = new FirebaseEncounterRepository("owner:1", true);
      const result = await repository.executeHeroPointGrant(
        "encounter-1",
        input,
      );

      expect(result.grant).toEqual(grant);
      expect(result.duplicate).toBe(false);
      expect(
        result.encounter.session?.participants["hero-1"]?.heroPointGrants,
      ).toEqual([grant]);
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/encounters/encounter-1/hero-point-grants",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify(input),
          headers: expect.objectContaining({
            Authorization: "Bearer test-token",
          }),
        }),
      );
    },
  );

  it("rejects an internally inconsistent server roll summary", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify(
            responseBody({
              outcome: "success",
              difficultyClass: 20,
              d20: 11,
              modifierTotal: 8,
              total: 19,
              explanation: "Inválido.",
            }),
          ),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const repository = new FirebaseEncounterRepository("owner:1", false);
    await expect(repository.applyEvent("encounter-1", event)).rejects.toThrow(
      /resultado do teste para ficar de pé é inválido/,
    );
  });
});
