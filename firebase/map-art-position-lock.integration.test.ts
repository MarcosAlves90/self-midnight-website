import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { doc, getDocFromServer } from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST } from "../src/app/api/encounters/[encounterId]/map-art/route";
import { watchMapArt } from "../src/lib/tabletop-map-art-client";

const firebase = vi.hoisted(() => ({
  getAdminDb: vi.fn(),
  verifyIdToken: vi.fn(),
  client: { db: undefined as unknown },
}));
vi.mock("@/lib/firebaseAdmin", () => firebase);
vi.mock("../src/lib/firebase", () => firebase.client);

const integration = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

integration("hosted map art position locks", () => {
  const projectId = "demo-midnight-map-art-position-lock";
  const encounterId = "art-lock-" + randomUUID();
  const routeContext = { params: Promise.resolve({ encounterId }) };
  const artPath = `encounters/${encounterId}/mapArt`;
  let app: ReturnType<typeof initializeApp>;
  let environment: Awaited<ReturnType<typeof initializeTestEnvironment>>;

  beforeAll(async () => {
    if (!/^(localhost|127\.0\.0\.1):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? "")) {
      throw new Error("This fixture requires a loopback Firestore emulator");
    }
    app = initializeApp({ projectId }, encounterId);
    const db = getFirestore(app);
    firebase.getAdminDb.mockReturnValue(db);
    firebase.verifyIdToken.mockImplementation(async (token: string) => {
      if (token !== "keeper" && token !== "guest") throw new Error("Invalid fixture identity");
      return { uid: token, admin: token === "keeper" };
    });
    environment = await initializeTestEnvironment({
      projectId,
      firestore: { rules: readFileSync(new URL("./firestore.rules", import.meta.url), "utf8") },
    });
    const writer = db.batch();
    writer.set(db.doc(`encounters/${encounterId}`), {
      tabletop: true, status: "active", adminId: "keeper", participantUserIds: ["guest"],
    });
    writer.set(db.doc(artPath + "/image"), {
      images: [{ id: "paper-map", width: 100, height: 50, revision: 0, placement: { x: 2, y: 3, width: 4 } }],
    });
    writer.set(db.doc(artPath + "/drawing"), {
      strokes: [{ id: "pencil-line", points: [{ x: 0, y: 0 }, { x: 1, y: 1 }], revision: 0, placement: { x: 2, y: 3, width: 4 } }],
    });
    await writer.commit();
  }, 45000);
  afterAll(async () => {
    await environment?.cleanup();
    if (app) await deleteApp(app);
  });

  async function post(uid: string, input: object) {
    const request = new Request(`http://localhost/api/encounters/${encounterId}/map-art`, {
      method: "POST",
      headers: { Authorization: "Bearer " + uid, "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    return POST(request, routeContext);
  }

  it.each([
    { kind: "image", id: "paper-map", layer: "image", collection: "images" },
    { kind: "stroke", id: "pencil-line", layer: "drawing", collection: "strokes" },
  ] as const)("persists a $kind lock to a live member and a fresh member client", async ({ kind, id, layer, collection }) => {
    type ObjectData = { revision: number; positionLocked?: boolean; placement: { x: number; y: number; width: number } };
    type ArtData = Partial<Record<"images" | "strokes", ObjectData[]>>;
    const guest = environment.authenticatedContext("guest").firestore();
    firebase.client.db = guest;
    const snapshots = new Map<number, ObjectData>();
    const unsub = await watchMapArt<ArtData>(encounterId, layer, (data) => {
      const artObject = data?.[collection]?.[0];
      if (artObject) snapshots.set(artObject.revision, artObject);
    }, () => undefined);
    const lock = (uid: string, revision: number, locked: boolean) =>
      post(uid, { type: "set-object-position-lock", target: { kind, id, revision }, locked });
    const place = (revision: number, x: number, width: number) =>
      post("keeper", { type: "place-object", target: { kind, id, revision }, placement: { x, y: 3, width } });
    try {
      await vi.waitFor(() => expect(snapshots.get(0)).toMatchObject({ placement: { x: 2, y: 3, width: 4 } }), { timeout: 5000 });
      expect(snapshots.get(0)?.positionLocked).toBeUndefined();
      expect((await lock("guest", 0, true)).status).toBe(403);
      expect((await lock("keeper", 0, true)).status).toBe(200);
      await vi.waitFor(() => expect(snapshots.get(1)?.positionLocked).toBe(true), { timeout: 5000 });

      const reloaded = environment.authenticatedContext("guest").firestore();
      const read = async (): Promise<ObjectData | undefined> =>
        (await getDocFromServer(doc(reloaded, artPath + "/" + layer))).data()?.[collection]?.[0];
      expect(await read()).toMatchObject({ revision: 1, positionLocked: true, placement: { x: 2, y: 3, width: 4 } });
      expect((await lock("guest", 1, false)).status).toBe(403);
      expect((await place(0, 8, 4)).status).toBe(409);
      expect((await place(1, 8, 4)).status).toBe(409);
      expect(await read()).toMatchObject({ revision: 1, positionLocked: true, placement: { x: 2, y: 3, width: 4 } });

      expect((await place(1, 2, 5)).status).toBe(200);
      expect(await read()).toMatchObject({ revision: 2, positionLocked: true, placement: { x: 2, y: 3, width: 5 } });
      expect((await lock("keeper", 2, false)).status).toBe(200);
      await vi.waitFor(() => {
        expect(snapshots.has(3)).toBe(true);
        expect(snapshots.get(3)?.positionLocked).toBeUndefined();
      }, { timeout: 5000 });
      expect((await place(3, 8, 5)).status).toBe(200);
      expect(await read()).toMatchObject({ revision: 4, placement: { x: 8, y: 3, width: 5 } });
    } finally {
      unsub();
    }
  }, 30000);
});
