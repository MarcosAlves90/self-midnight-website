import { randomUUID } from "node:crypto";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET, POST } from "../src/app/api/encounters/[encounterId]/narrative-items/route";

const firebase = vi.hoisted(() => ({
  getAdminDb: vi.fn(),
  verifyIdToken: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => firebase);

const integration = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

integration("narrative item transfer transactions", () => {
  const id = "item-integration-" + randomUUID();
  const game = { params: Promise.resolve({ encounterId: id }) };
  let app: ReturnType<typeof initializeApp>;
  let db: ReturnType<typeof getFirestore>;
  beforeAll(async () => {
    if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("This suite requires the Firestore emulator");
    app = initializeApp({ projectId: "demo-midnight-narrative-items" }, id);
    db = getFirestore(app);
    firebase.getAdminDb.mockReturnValue(db);
    firebase.verifyIdToken.mockImplementation(async (token: string) => {
      if (!["keeper","alice","bob","outside"].includes(token)) throw new Error("Invalid fixture identity");
      return { uid: token, admin: token === "keeper" };
    });
    await Promise.all(["alice", "bob"].map((uid) =>
      db.doc(`users/${uid}/characters/${uid}-hero`).set({userId: uid})));
    const participants = Object.fromEntries(["alice","bob"].map((uid) =>
      [uid, { id: uid, label: uid, userId: uid, characterId: uid + "-hero" }]));
    await db.doc("encounters/" + id).set({
      title: "Test table", tabletop: true, status: "active", adminId: "keeper", version: 1,
      participantUserIds: ["alice","bob"], state: { participants },
      session: { participants: { alice: { kind: "character" }, bob: { kind: "character" } } },
    });
  });
  afterAll(async () => { if (app) await deleteApp(app); });

  async function call(uid: string, input?: object, query = "") {
    const request = new Request("http://localhost/items" + query, {
      method: input ? "POST" : "GET", headers: { Authorization: "Bearer " + uid, "Content-Type": "application/json" },
      ...(input ? { body: JSON.stringify(input) } : {}),
    });
    const response = await (input ? POST(request, game) : GET(request, game));
    return { status: response.status, body: await response.json() };
  }

  it("isolates private inventories, expires stale offers, and transfers only once on simultaneous accepts", async () => {
    expect((await call("invalid")).status).toBe(401);
    expect((await call("outside")).status).toBe(403);
    expect((await call("keeper", undefined, "?sheet=alice")).status).toBe(403);
    expect((await call("bob", undefined, "?sheet=alice")).status).toBe(403);
    expect((await call("alice", {type:"stock", label:"Copper coins", quantity:7})).status).toBe(403);
    expect((await call("keeper", {type:"stock", label:"Copper coins", quantity:7})).status).toBe(200);
    const {body:{scene:[scene]}} = await call("keeper");
    const handoff = {type:"handoff", stackId:scene.id, sourceVersion:scene.version, quantity:6, destinationId:"alice"};
    expect((await call("alice", handoff)).status).toBe(403);
    expect((await call("keeper", handoff)).status).toBe(200);
    expect((await call("keeper", handoff)).status).toBe(409);
    expect((await call("bob")).body.scene).toEqual([]);
    const {body:{items:[item]}} = await call("alice");
    const offer = { type:"offer", sourceId:"alice", destinationId:"bob", quantity:4, stackId:item.id, sourceVersion:item.version };
    expect((await call("bob",{...offer,nonce:randomUUID()})).status).toBe(403);
    expect((await call("alice",{...offer,nonce:randomUUID(),quantity:9})).status).toBe(409);
    const declinedOffer = {...offer,nonce:randomUUID(),quantity:1};
    const cancelledOffer = {...offer,nonce:randomUUID(),quantity:1};
    const declinedId = (await call("alice",declinedOffer)).body.id;
    const cancelledId = (await call("alice",cancelledOffer)).body.id;
    expect((await call("bob",{type:"respond",offerId:declinedId,version:1,decision:"decline"})).status).toBe(200);
    expect((await call("alice",{type:"respond",offerId:cancelledId,version:1,decision:"cancel"})).status).toBe(200);
    expect((await call("alice",declinedOffer)).status).toBe(409);
    expect((await call("alice",cancelledOffer)).status).toBe(409);
    expect((await call("bob")).body.offers).toEqual([]);
    for (const terminalId of [declinedId,cancelledId]) {
      const marker = await db.collection("encounters").doc(id).collection("narrativeOffers").doc(terminalId).get();
      expect(marker.data()).toEqual({status:"resolved"});
    }
    const left = (await call("alice",{...offer,nonce:randomUUID()})).body.id;
    const parallel = (await call("alice",{...offer,nonce:randomUUID(),quantity:1})).body.id;
    expect((await call("keeper")).body.offers).toHaveLength(0);
    const accept = {type:"respond",offerId:left,version:1,decision:"accept"};
    expect((await call("alice",accept)).status).toBe(403);
    const simultaneous = await Promise.all([call("bob", accept), call("bob", accept)]);
    expect(simultaneous.map(({status}) => status).sort()).toEqual([200,403]);
    expect((await call("bob",{...accept,offerId:parallel})).status).toBe(409);
    expect((await call("bob",{...accept,offerId:parallel,decision:"decline"})).status).toBe(200);
    expect((await call("alice")).body.items[0].quantity).toBe(2);
    expect((await call("bob")).body.items[0].quantity).toBe(4);
    expect((await call("bob")).body.offers).toEqual([]);
    expect((await db.collection("encounterArchives").doc("narrative-inventory").collection("owners").doc("bob").collection("offers").get()).empty).toBe(true);
  }, 45000);
});
