import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { doc, getDocFromServer } from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET, POST } from "../src/app/api/encounters/[encounterId]/canvas-groups/route";
import { POST as updateArt } from "../src/app/api/encounters/[encounterId]/map-art/route";
import { applyEncounterEvent } from "../src/modules/encounter-state";
import { createEncounterDocument } from "../src/services/repository/encounter-repo";
import type { TabletopGroupCommand } from "../src/lib/tabletop-groups";

const firebase = vi.hoisted(() => ({
  getAdminDb: vi.fn(),
  getAdminAuth: () => ({ getUser: async (uid: string) => ({ uid, disabled: false, customClaims: { admin: uid === "keeper" } }) }),
  verifyIdToken: async (uid: string) => ({ uid, admin: uid === "keeper" }),
}));
vi.mock("@/lib/firebaseAdmin", () => firebase);
const integration = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;
const initial = [{ x: 5, y: 10 }, { x: 10, y: 25 }, { x: 20, y: 10 }];
const expected = (revision: number) => initial.map((_, n) => ({ kind: "participant" as const, id: "piece-" + n, revision }));

integration("atomic hosted canvas groups", () => {
  let app: ReturnType<typeof initializeApp>;
  let environment: Awaited<ReturnType<typeof initializeTestEnvironment>>;
  const projectId = "demo-midnight-tabletop-groups";
  beforeAll(async () => {
    if (!/^(localhost|127\.0\.0\.1):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? "")) throw new Error("Use a loopback emulator.");
    app = initializeApp({ projectId }, "canvas-groups-fixture");
    firebase.getAdminDb.mockReturnValue(getFirestore(app));
    environment = await initializeTestEnvironment({
      projectId, firestore: { rules: readFileSync(new URL("./firestore.rules", import.meta.url), "utf8") },
    });
  }, 45000);
  afterAll(async () => {
    await environment?.cleanup();
    if (app) await deleteApp(app);
  });

  async function fixture() {
    const encounterId = "group-" + randomUUID();
    const table = getFirestore(app).doc("encounters/" + encounterId);
    let encounter = createEncounterDocument({ title: "Group fixture", tabletop: true, participants: [] }, encounterId, "keeper");
    for (const [n, position] of initial.entries()) {
      encounter = { ...encounter, state: applyEncounterEvent(encounter.state, { type: "add-participant",
        participant: { id: "piece-" + n, label: "Fixture " + n, initiative: n, position } }).state };
    }
    await table.set({ ...encounter, participantUserIds: ["guest"], version: 1 });
    const routeContext = { params: Promise.resolve({ encounterId }) };
    const auth = (uid: string) => ({ Authorization: "Bearer " + uid, "Content-Type": "application/json" });
    return {
      table, encounterId,
      get: (uid: string) => GET(new Request("http://localhost/canvas-groups", { headers: auth(uid) }), routeContext),
      post: (uid: string, cmd: TabletopGroupCommand) => POST(new Request("http://localhost/canvas-groups",
        { method: "POST", headers: auth(uid), body: JSON.stringify(cmd) }), routeContext),
      art: (cmd: object) => updateArt(new Request("http://localhost/map-art",
        { method: "POST", headers: auth("keeper"), body: JSON.stringify(cmd) }), routeContext),
    };
  }
  const positions = (data: FirebaseFirestore.DocumentData | undefined) =>
    initial.map((_, index) => data?.state.participants["piece-" + index]?.position);

  it("shares a saved group, translates three tokens atomically, rejects locked movement and ungroups in place", async () => {
    const scene = await fixture();
    const create = { type: "group", expectedVersion: 1, members: expected(1) } as const;
    expect((await scene.post("guest", create)).status).toBe(404);
    const response = await scene.post("keeper", create);
    const result = await response.json();
    expect(response.status, JSON.stringify(result)).toBe(200);
    const id = result.createdId;
    expect(await (await scene.get("guest")).json()).toMatchObject({ version: 2, groups: [{ id }] });
    expect((await scene.get("outsider")).status).toBe(404);
    const guest = environment.authenticatedContext("guest").firestore();
    await expect(getDocFromServer(doc(guest, scene.table.path + "/mapArt/groups"))).rejects.toMatchObject({ code: "permission-denied" });
    const move = { type: "move-group", id, expectedVersion: 2, members: expected(2), offset: { columns: 2, rows: -1 } } as const;
    expect((await scene.post("guest", move)).status).toBe(404);
    expect((await scene.post("keeper", move)).status).toBe(200);
    const landed = initial.map(({x,y}) => ({ x: x + 10, y: y - 5 }));
    const fresh = environment.authenticatedContext("guest").firestore();
    expect(positions((await getDocFromServer(doc(fresh, scene.table.path))).data())).toEqual(landed);
    expect((await scene.post("keeper", move)).status).toBe(409);
    await scene.table.update({ version: 4, "state.participants.piece-1.positionLocked": true });
    expect((await scene.post("keeper", { ...move, expectedVersion: 4, members: expected(4) })).status).toBe(409);
    expect(positions((await scene.table.get()).data())).toEqual(landed);
    expect((await scene.post("keeper", { type: "ungroup", id, expectedVersion: 4 })).status).toBe(200);
    expect(await (await scene.get("guest")).json()).toEqual({ version: 5, groups: [] });
    expect(positions((await scene.table.get()).data())).toEqual(landed);
  }, 30000);

  it("fences mixed groups against an art edit even without a table version change", async () => {
    const scene = await fixture();
    const label = { id: "room", text: "Sala", anchor: { x: 1, y: 1 }, revision: 0 };
    const art = scene.table.collection("mapArt").doc("text");
    await art.set({ texts: [label] });
    const ref = { kind: "text", id: "room", revision: 0 } as const;
    const saved = await (await scene.post("keeper", { type: "group", expectedVersion: 1, members: [expected(1)[0], ref] })).json();
    expect(saved).toHaveProperty("createdId");
    expect((await scene.art({ type: "edit-text", target: ref, text: "Arquivo" })).status).toBe(200);
    const command = { type: "move-group", id: saved.createdId, expectedVersion: 2,
      members: [expected(2)[0], ref], offset: { columns: 1, rows: 2 } } as const;
    expect((await scene.post("keeper", command)).status).toBe(409);
    expect(positions((await scene.table.get()).data())).toEqual(initial);
    expect((await scene.post("keeper", { ...command, members: [expected(2)[0], { ...ref, revision: 1 }] })).status).toBe(200);
    expect(positions((await scene.table.get()).data())).toEqual([{ x: 10, y: 20 }, ...initial.slice(1)]);
    expect((await art.get()).data()).toEqual({ texts: [{ ...label, text: "Arquivo", anchor: { x: 2, y: 3 }, revision: 2 }] });
    await art.delete();
    expect(await (await scene.get("guest")).json()).toEqual({ version: 3, groups: [] });
  }, 30000);
});
