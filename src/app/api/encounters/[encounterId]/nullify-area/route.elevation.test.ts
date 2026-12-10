import { describe, expect, it, vi } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { POST } from "./route";

const back = vi.hoisted(() => ({
  uid: "gm",
  record: {} as Record<string, unknown>,
  sheets: {} as Record<string, unknown>,
  update: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => {
  type Reference = {
    id: string;
    collections: string;
    collection: (name: string) => Collection;
  };
  type Collection = { doc: (id: string) => Reference };
  const collection = (collections: string): Collection => ({
    doc: (id) => ({ id, collections, collection: (name) => collection(name) }),
  });
  return {
    verifyIdToken: async () => ({ uid: back.uid }),
    getAdminDb: () => ({
      collection,
      runTransaction: async (operation: (t: unknown) => Promise<unknown>) =>
        operation({
          get: async (ref: Reference) => ({
            id: ref.id,
            exists: ref.collections !== "privateAccountErasureLocks",
            data: () =>
              ref.collections === "privateAccountErasureLocks"
                ? undefined
                : ref.collections === "encounters"
                  ? back.record
                  : back.sheets[ref.id],
          }),
          update: (ref: Reference, data: Record<string, unknown>) => {
            back.update(ref.id, data);
            back.record = { ...back.record, ...data };
          },
        }),
    }),
  };
});
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: (id: string, data: unknown) => ({
    id,
    ...(data as object),
  }),
}));
vi.mock("@/lib/encounter-archive/storage", () => ({
  prepareEncounterArchiveCapture: async () => () => {},
}));

function setup(shape: "cylinder" | "line" | "cone" | "shapeable" | "perception" = "cylinder") {
  let state = createEncounterState("elevation");
  let session = createSessionState();
  for (const [id, userId, initiative, x] of [
    ["actor", "gm", 10, 0],
    ["target", "player", 1, 30],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        userId,
        characterId: id,
        label: id,
        initiative,
        position: { x, y: 0 },
      },
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  back.record = {
    adminId: "gm",
    state,
    session,
    version: 4,
    status: "active",
    participantUserIds: ["gm", "player"],
  };
  back.sheets = {
    actor: {
      userId: "gm",
      status: { powerLevel: 10, extraPoints: 0 },
      powers: [
        {
          id: "n",
          name: "N",
          descriptors: ["energia"],
          rank: 5,
          effects: [EFFECTS.find((effect) => effect.id === "nulificar")!],
          modifiers: [
            {
              id: "area",
              modifierId: "area",
              modifier: {
                id: "area",
                name: "Area",
                type: "extra",
                costPerRank: 1,
                description: "",
              },
              options: { rank: 1, areaShape: shape, ...(shape === "perception" ? { perceptionSense: "visual" } : {}) },
            },
          ],
        },
      ],
      attributes: [],
      defenses: {},
    },
    target: {
      userId: "player",
      powers: [
        {
          id: "p",
          name: "P",
          descriptors: ["energia"],
          rank: 1,
          modifiers: [],
          effects: [EFFECTS.find((effect) => effect.id === "protecao")!],
        },
      ],
      attributes: [],
      defenses: {},
    },
  };
  back.uid = "gm";
  back.update.mockClear();
}
const elevation = {
  mode: "elevated-v1",
  expectedVersion: 4,
  actorZ: -3,
  originZ: -3,
  targets: [{ participantId: "target", z: 27, solidBarrier: false }],
};
const geometry = { shape: "cylinder", origin: { x: 0, y: 0 }, elevation };
function submit(override: unknown = geometry, version?: { expectedVersion: unknown }) {
  return POST(
    new Request("http://localhost/test", {
      method: "POST",
      headers: { Authorization: "Bearer test" },
      body: JSON.stringify({
        powerId: "n",
        effectId: "nulificar",
        targets: [
          {
            targetId: "target",
            targetPowerId: "p",
            targetEffectId: "protecao",
          },
        ],
        geometry: override,
        ...version,
      }),
    }),
    { params: Promise.resolve({ encounterId: "elevation" }) },
  );
}

describe("real elevated-cylinder HTTP transaction with in-memory Firestore", () => {
  it("rejects over-cap Area Nullify before rolling or saving", async () => {
    setup();
    const sheet = back.sheets.actor as Record<string, unknown>;
    sheet.status = { powerLevel: 4, extraPoints: 0 };
    const dice = vi.spyOn(Math, "random");
    try {
      const response = await submit();
      expect(response.status).toBe(400);
      expect((await response.json()).message).toContain("Nível de Poder");
      expect(dice).not.toHaveBeenCalled();
      expect(back.update).not.toHaveBeenCalled();
    } finally {
      dice.mockRestore();
    }
  });

  it("persists an elevated boundary hit once and rejects replay before new dice", async () => {
    setup();
    const dice = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      const response = await submit();
      const body = await response.json();
      expect(response.status, body.message).toBe(200);
      expect(body.summary.geometry).toMatchObject({
        projection: "elevated-v1",
        heightFeet: 30,
      });
      expect(body.encounter.version).toBe(5);
      expect(back.update).toHaveBeenCalledOnce();
      expect(dice).toHaveBeenCalled();
      dice.mockClear();
      expect((await submit()).status).toBe(409);
      expect(dice).not.toHaveBeenCalled();
      expect(back.update).toHaveBeenCalledOnce();
    } finally {
      dice.mockRestore();
    }
  });
  it("rejects unapproved, stale, dimensions, missing altitudes, and other shapes before dice and writes", async () => {
    setup();
    const dice = vi.spyOn(Math, "random");
    try {
      back.uid = "player";
      expect((await submit()).status).toBe(403);
      back.uid = "gm";
      expect(
        (
          await submit({
            ...geometry,
            elevation: { ...elevation, expectedVersion: 3 },
          })
        ).status,
      ).toBe(409);
      expect((await submit({ ...geometry, heightFeet: 60 })).status).toBe(400);
      expect((await submit({ ...geometry, shape: "cloud" })).status).toBe(400);
      expect(
        (
          await submit({
            ...geometry,
            elevation: { ...elevation, targets: [] },
          })
        ).status,
      ).toBe(400);
      expect(dice).not.toHaveBeenCalled();
      expect(back.update).not.toHaveBeenCalled();
    } finally {
      dice.mockRestore();
    }
  });
  it("authorizes the full Shapeable payload, refuses stale/forged values, and persists only accepted evidence", async () => {
    setup("shapeable");
    const cells = Array.from({ length: 4 }, (_, i) => ({ x: 30, y: 0, z: -3 + i }));
    const shapedElevation = {
      ...elevation, targets: [{ participantId: "target", z: -3, solidBarrier: false, size: "average", occupiedCells: cells }],
    };
    const shaped = { shape: "shapeable", origin: { x: 30, y: 0 }, cells, elevation: shapedElevation };
    const dice = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      back.uid = "player";
      expect((await submit(shaped)).status).toBe(403);
      back.uid = "gm";
      expect((await submit({ ...shaped, volumeCubicFeet: 300 })).status).toBe(400);
      expect((await submit({ ...shaped, elevation: { ...shapedElevation, expectedVersion: 3 } })).status).toBe(409);
      expect((await submit({ ...shaped, elevation: { ...shapedElevation, targets: [
        { ...shapedElevation.targets[0], minimumCubicFeet: 1 },
      ] } })).status).toBe(400);
      expect(dice).not.toHaveBeenCalled();
      expect(back.update).not.toHaveBeenCalled();
      const response = await submit(shaped);
      const body = await response.json();
      expect(response.status, body.message).toBe(200);
      expect(body.encounter.state.lastElevatedArea).toMatchObject({
        shape: "shapeable", cells, selectedTargetIds: ["target"],
      });
      expect(back.update).toHaveBeenCalledOnce();
      dice.mockClear();
      expect((await submit(shaped)).status).toBe(409);
      expect(dice).not.toHaveBeenCalled();
    } finally {
      dice.mockRestore();
    }
  });

  it.each(["line", "cone"] as const)("validates actual elevated %s shape payload, preserving server dimensions", async (shape) => {
    setup(shape);
    const directed = { shape, origin: { x: 0, y: 0 }, direction: { x: 1, y: 0 },
      elevation: { ...elevation, ...(shape === "cone" ? { groundSurface: true } : {}),
        targets: [{ participantId: "target", z: 0, solidBarrier: false }] },
    };
    expect((await submit({ ...directed, widthFeet: 100 })).status).toBe(400);
    expect((await submit({ ...directed, direction: { x: 0, y: 0 } })).status).toBe(400);
    expect(back.update).not.toHaveBeenCalled();
    const response = await submit(directed);
    const body = await response.json();
    expect(response.status, body.message).toBe(200);
    expect(body.encounter.state.lastElevatedArea).toMatchObject({
      shape, widthFeet: shape === "cone" ? 60 : 6,
      lengthFeet: shape === "cone" ? 60 : 30, selectedTargetIds: ["target"],
    });
  });

  it("separates Shape Perception witness from range and returns no Dodge when the target cannot perceive", async () => {
    setup("perception");
    const evidence = [{ targetId: "target", sense: "visual", targetPointPerceived: false }];
    const sensed = { shape: "perception", expectedVersion: 4, origin: { x: 0, y: 0 }, evidence };
    expect((await submit({ ...sensed, elevation })).status).toBe(400);
    expect((await submit({ ...sensed, evidence: [{ ...evidence[0], sense: "auditory" }] })).status).toBe(400);
    expect(back.update).not.toHaveBeenCalled();
    const response = await submit(sensed);
    const body = await response.json();
    expect(response.status, body.message).toBe(200);
    expect(body.summary.targets[0]).not.toHaveProperty("dodge");
    expect(body.encounter.state.lastPerceptionArea).toMatchObject({ sense: "visual",
      targets: [{ targetId: "target", couldPerceive: false, outcome: "not-selected" }],
    });
  });

  it("rejects stale and unversioned Shape Perception evidence before any die or write", async () => {
    setup("perception");
    const geometry = { shape: "perception", origin: { x: 0, y: 0 },
      evidence: [{ targetId: "target", sense: "visual", targetPointPerceived: true }],
    };
    const random = vi.spyOn(Math, "random");
    try {
      expect((await submit(geometry)).status).toBe(400);
      expect((await submit({ ...geometry, expectedVersion: "4" })).status).toBe(400);
      expect((await submit({ ...geometry, expectedVersion: 3 })).status).toBe(409);
      expect(random).not.toHaveBeenCalled();
      expect(back.update).not.toHaveBeenCalled();
    } finally {
      random.mockRestore();
    }
  });

  it("accepts legacy planar input without a perception field", async () => {
    setup();
    const response = await submit({
      shape: "cylinder",
      origin: { x: 0, y: 0 },
    });
    const body = await response.json();
    expect(response.status, body.message).toBe(200);
    expect(body.summary.geometry).toMatchObject({ projection: "planar" });
    expect(body.summary.geometry).not.toHaveProperty("elevation");
  });
});


it("rejects stale and malformed board-origin versions before rolls and writes", async () => {
  setup();
  const dice = vi.spyOn(Math, "random");
  try {
    const geometry = { shape: "cylinder", origin: { x: 5, y: 0 } };
    expect((await submit(geometry, { expectedVersion: "4" })).status).toBe(400);
    expect((await submit(geometry, { expectedVersion: 3 })).status).toBe(409);
    expect((await submit({ ...geometry, origin: { x: 1000, y: 0 } }, { expectedVersion: 4 })).status).toBe(400);
    expect(dice).not.toHaveBeenCalled();
    expect(back.update).not.toHaveBeenCalled();
  } finally {
    dice.mockRestore();
  }
});
