import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyEncounterEvent,
  createCharacterEncounterParticipantId,
  createEncounterState,
  startEncounterStateWithInitiative,
} from "@/modules/encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type SessionState,
} from "@/modules/session-state";

const mocks = vi.hoisted(() => ({
  getAdminDb: vi.fn(),
  verifyIdToken: vi.fn(),
  mapFirestoreToCharacter: vi.fn(),
}));

vi.mock("@/lib/firebaseAdmin", () => ({
  getAdminDb: mocks.getAdminDb,
  verifyIdToken: mocks.verifyIdToken,
}));
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: mocks.mapFirestoreToCharacter,
}));
import { POST as grantPOST } from "../hero-point-grants/route";
import { GET, POST } from "./route";

interface Snapshot {
  id: string;
  exists: boolean;
  data: () => Record<string, unknown> | undefined;
}

interface Reference {
  id: string;
  path: string;
  collection: (name: string) => Collection;
  get: () => Promise<Snapshot>;
}

interface Collection {
  doc: (id: string) => Reference;
}

interface Transaction {
  get: (reference: Reference) => Promise<Snapshot>;
  update: (reference: Reference, fields: Record<string, unknown>) => void;
}

function createFixture() {
  const participantId = createCharacterEncounterParticipantId(
    "player-1",
    "hero-1",
  );
  const setup = applyEncounterEvent(createEncounterState("encounter-1"), {
    type: "add-participant",
    participant: {
      id: participantId,
      userId: "player-1",
      characterId: "hero-1",
      label: "Hero",
      initiative: 10,
    },
  }).state;
  const state = startEncounterStateWithInitiative(setup, () => 10).state;
  const session = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId,
    kind: "character",
  }).state;
  const documents = new Map<string, Record<string, unknown>>([
    [
      "encounters/encounter-1",
      {
        adminId: "admin-1",
        title: "Complication test",
        participantUserIds: ["player-1"],
        state,
        session,
        status: "active",
        version: 1,
      },
    ],
    [
      "users/player-1/characters/hero-1",
      {
        id: "hero-1",
        userId: "player-1",
        identity: {
          complications: [
            {
              id: "complication-1",
              name: "Proteção aos inocentes",
              description: "O herói não abandona quem precisa de ajuda.",
            },
          ],
        },
      },
    ],
  ]);
  const snapshot = (path: string, id: string): Snapshot => ({
    id,
    exists: documents.has(path),
    data: () => documents.get(path),
  });
  const collection = (path: string): Collection => ({
    doc: (id) => {
      const documentPath = `${path}/${id}`;
      return {
        id,
        path: documentPath,
        collection: (name) => collection(`${documentPath}/${name}`),
        get: async () => snapshot(documentPath, id),
      };
    },
  });
  const transaction: Transaction = {
    get: vi.fn(async (reference) => snapshot(reference.path, reference.id)),
    update: vi.fn((reference, fields) => {
      documents.set(reference.path, {
        ...(documents.get(reference.path) ?? {}),
        ...fields,
      });
    }),
  };
  const runTransaction = vi.fn(
    async (callback: (transaction: Transaction) => Promise<unknown>) =>
      callback(transaction),
  );
  const database = { collection, runTransaction };
  const character = documents.get("users/player-1/characters/hero-1");
  mocks.getAdminDb.mockReturnValue(database);
  mocks.verifyIdToken.mockResolvedValue({ uid: "admin-1" });
  mocks.mapFirestoreToCharacter.mockReturnValue(character as never);

  return {
    participantId,
    runTransaction,
    transaction,
    storedEncounter: () =>
      documents.get("encounters/encounter-1") as unknown as {
        version: number;
        session: SessionState;
      },
  };
}

function makeRequest(
  method: "GET" | "POST",
  body?: object,
  token: string | null = "admin-token",
  endpoint: "complications" | "hero-point-grants" = "complications",
) {
  const headers = new Headers();
  if (token !== null) headers.set("Authorization", `Bearer ${token}`);
  if (body !== undefined) headers.set("Content-Type", "application/json");
  return new Request(
    `http://localhost/api/encounters/encounter-1/${endpoint}`,
    {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
  );
}

const routeContext = {
  params: Promise.resolve({ encounterId: "encounter-1" }),
};

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

beforeEach(() => {
  mocks.getAdminDb.mockReset();
  mocks.verifyIdToken.mockReset();
  mocks.mapFirestoreToCharacter.mockReset();
});

describe("encounter complication API", () => {
  it("keeps the lasting injury flow administrator-only and trusted", () => {
    expect(source).toContain("assertAdministrator");
    expect(source).toContain("transaction.get(characterReference)");
    expect(source).toContain("getEncounterParticipantUserId");
    expect(source).toContain("getComplicationDefinitions");
    expect(source).toContain("recordEncounterComplication");
    expect(source).toContain("grantEncounterHeroPoint");
    expect(source).toContain("transaction.update(encounterReference");
    expect(source).toContain("duplicate");
  });

  it("does not accept a browser-authored complication definition or reward", () => {
    expect(source).toContain("parseEncounterComplicationInput");
    expect(source).toContain("trustedComplication.name");
    expect(source).toContain("trustedComplication.description");
    expect(source).not.toContain("input.complicationName");
    expect(source).not.toContain("heroPointAwarded: input");
    expect(source).not.toContain("heroPoints: input");
  });

  it("does not award a point when loading an existing Complication", async () => {
    const fixture = createFixture();
    const response = await GET(makeRequest("GET"), routeContext);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.options.targets[0].complications[0].id).toBe("complication-1");
    expect(fixture.runTransaction).not.toHaveBeenCalled();
    expect(fixture.transaction.update).not.toHaveBeenCalled();
    expect(
      fixture.storedEncounter().session.participants[fixture.participantId]
        ?.heroPoints,
    ).toBe(1);
    expect(
      fixture.storedEncounter().session.complicationOccurrences,
    ).toBeUndefined();
  });

  it("persists one explicit GM award and makes the retried request idempotent", async () => {
    const fixture = createFixture();
    const input = {
      occurrenceId: "occurrence-1",
      participantId: fixture.participantId,
      complicationId: "complication-1",
      description: "Uma criança ficou presa durante a fuga.",
    };
    const firstResponse = await POST(makeRequest("POST", input), routeContext);
    const first = await firstResponse.json();
    const stored = fixture.storedEncounter();
    const retryResponse = await POST(makeRequest("POST", input), routeContext);
    const retry = await retryResponse.json();

    expect(firstResponse.status).toBe(200);
    expect(stored.version).toBe(2);
    expect(stored.session.participants[fixture.participantId]?.heroPoints).toBe(
      2,
    );
    expect(stored.session.complicationOccurrences?.[0]).toMatchObject({
      id: input.occurrenceId,
      participantId: input.participantId,
      description: input.description,
      heroPointAwarded: true,
      heroPointAwardReason: input.description,
    });
    expect(first.occurrence).toMatchObject({
      id: input.occurrenceId,
      participantId: input.participantId,
      heroPointAwarded: true,
      heroPointAwardReason: input.description,
    });
    expect(first.encounter.version).toBe(2);
    expect(
      first.encounter.session.participants[fixture.participantId]?.heroPoints,
    ).toBe(2);
    expect(retryResponse.status).toBe(200);
    expect(retry.duplicate).toBe(true);
    expect(retry.encounter.version).toBe(2);
    expect(
      retry.encounter.session.participants[fixture.participantId]?.heroPoints,
    ).toBe(2);
    expect(fixture.transaction.update).toHaveBeenCalledTimes(1);
  });

  it.each(["act-of-heroism", "roleplaying"] as const)(
    "persists an explicit %s grant and makes retries idempotent",
    async (source) => {
      const fixture = createFixture();
      const input = {
        occurrenceId: `${source}-occurrence-1`,
        participantId: fixture.participantId,
        source,
        reason: `O GM confirmou ${source}.`,
      };
      const firstResponse = await grantPOST(
        makeRequest("POST", input, "admin-token", "hero-point-grants"),
        routeContext,
      );
      const first = await firstResponse.json();
      const stored = fixture.storedEncounter();
      const retryResponse = await grantPOST(
        makeRequest("POST", input, "admin-token", "hero-point-grants"),
        routeContext,
      );
      const retry = await retryResponse.json();

      expect(firstResponse.status).toBe(200);
      expect(stored.version).toBe(2);
      expect(
        stored.session.participants[fixture.participantId]?.heroPoints,
      ).toBe(2);
      expect(
        stored.session.participants[fixture.participantId]?.heroPointGrants,
      ).toEqual([
        {
          id: input.occurrenceId,
          participantId: fixture.participantId,
          source,
          reason: input.reason,
        },
      ]);
      expect(first.grant).toMatchObject({
        id: input.occurrenceId,
        participantId: fixture.participantId,
        source,
        reason: input.reason,
      });
      expect(retryResponse.status).toBe(200);
      expect(retry.duplicate).toBe(true);
      expect(retry.encounter.version).toBe(2);
      expect(fixture.transaction.update).toHaveBeenCalledTimes(1);
    },
  );

  it("rejects conflicting narrative grant occurrence reuse without a second write", async () => {
    const fixture = createFixture();
    const input = {
      occurrenceId: "roleplaying-occurrence-1",
      participantId: fixture.participantId,
      source: "roleplaying",
      reason: "O jogador interpretou a motivação do personagem.",
    };
    const firstResponse = await grantPOST(
      makeRequest("POST", input, "admin-token", "hero-point-grants"),
      routeContext,
    );
    const conflictResponse = await grantPOST(
      makeRequest(
        "POST",
        { ...input, reason: "Outro motivo" },
        "admin-token",
        "hero-point-grants",
      ),
      routeContext,
    );

    expect(firstResponse.status).toBe(200);
    expect(conflictResponse.status).toBe(409);
    expect(fixture.storedEncounter().version).toBe(2);
    expect(fixture.transaction.update).toHaveBeenCalledTimes(1);
  });

  it("rejects an unauthenticated award request without a write", async () => {
    const fixture = createFixture();
    const response = await POST(
      makeRequest(
        "POST",
        {
          occurrenceId: "occurrence-1",
          participantId: fixture.participantId,
          complicationId: "complication-1",
          description: "Uma criança ficou presa durante a fuga.",
        },
        null,
      ),
      routeContext,
    );

    expect(response.status).toBe(401);
    expect(fixture.runTransaction).not.toHaveBeenCalled();
    expect(fixture.transaction.update).not.toHaveBeenCalled();
  });

  it("rejects a non-administrator award request without a write", async () => {
    const fixture = createFixture();
    mocks.verifyIdToken.mockResolvedValue({ uid: "player-1" });
    const response = await POST(
      makeRequest("POST", {
        occurrenceId: "occurrence-1",
        participantId: fixture.participantId,
        complicationId: "complication-1",
        description: "Uma criança ficou presa durante a fuga.",
      }),
      routeContext,
    );

    expect(response.status).toBe(403);
    expect(fixture.transaction.update).not.toHaveBeenCalled();
  });

  it("rejects a non-administrator narrative grant without a write", async () => {
    const fixture = createFixture();
    mocks.verifyIdToken.mockResolvedValue({ uid: "player-1" });
    const response = await grantPOST(
      makeRequest(
        "POST",
        {
          occurrenceId: "roleplaying-occurrence-1",
          participantId: fixture.participantId,
          source: "roleplaying",
          reason: "O jogador interpretou a motivação do personagem.",
        },
        "admin-token",
        "hero-point-grants",
      ),
      routeContext,
    );

    expect(response.status).toBe(403);
    expect(fixture.transaction.update).not.toHaveBeenCalled();
  });

  it("rejects an unauthenticated narrative grant without a transaction", async () => {
    const fixture = createFixture();
    const response = await grantPOST(
      makeRequest(
        "POST",
        {
          occurrenceId: "act-of-heroism-occurrence-1",
          participantId: fixture.participantId,
          source: "act-of-heroism",
          reason: "O herói protegeu os demais.",
        },
        null,
        "hero-point-grants",
      ),
      routeContext,
    );

    expect(response.status).toBe(401);
    expect(fixture.runTransaction).not.toHaveBeenCalled();
    expect(fixture.transaction.update).not.toHaveBeenCalled();
  });

  it("rejects narrative grant payloads on the complications endpoint before a transaction", async () => {
    const fixture = createFixture();
    const response = await POST(
      makeRequest("POST", {
        occurrenceId: "roleplaying-occurrence-1",
        participantId: fixture.participantId,
        source: "roleplaying",
        reason: "O jogador interpretou a motivação do personagem.",
      }),
      routeContext,
    );

    expect(response.status).toBe(400);
    expect(fixture.runTransaction).not.toHaveBeenCalled();
    expect(fixture.transaction.update).not.toHaveBeenCalled();
  });

  it("rejects Complication payloads on the narrative grant endpoint before a transaction", async () => {
    const fixture = createFixture();
    const response = await grantPOST(
      makeRequest(
        "POST",
        {
          occurrenceId: "occurrence-1",
          participantId: fixture.participantId,
          complicationId: "complication-1",
          description: "Uma criança ficou presa durante a fuga.",
        },
        "admin-token",
        "hero-point-grants",
      ),
      routeContext,
    );

    expect(response.status).toBe(400);
    expect(fixture.runTransaction).not.toHaveBeenCalled();
    expect(fixture.transaction.update).not.toHaveBeenCalled();
  });
});
