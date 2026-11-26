import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ getAdminDb: vi.fn(), verifyIdToken: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => mock);
import { POST } from "./route";

type Data = Record<string, unknown>;
const docs = new Map<string, Data>();
const snapshot = (path: string) => ({ id: path.split("/").at(-1), exists: docs.has(path), data: () => docs.get(path) });
function collection(path: string) {
  return { doc: (id: string) => ({
    path: `${path}/${id}`,
    collection: (name: string): ReturnType<typeof collection> => collection(`${path}/${id}/${name}`),
  }) };
}
type Identity = { path: string };
function runMockTransactions() {
  let queue: Promise<unknown> = Promise.resolve();
  const tx = {
    get: async (ref: Identity) => snapshot(ref.path),
    set: (ref: Identity, data: Data) => { docs.set(ref.path, data); },
    update: (ref: Identity, data: Data) => { docs.set(ref.path, { ...docs.get(ref.path), ...data }); },
  };
  type Transaction = typeof tx;
  return (callback: (transaction: Transaction) => Promise<unknown>) => {
    const current = queue.then(() => callback(tx));
    queue = current.catch(() => undefined);
    return current;
  };
}
beforeEach(() => {
  docs.clear();
  docs.set("campaigns/c", { ownerUserId: "gm", members: [
    { userId: "gm", role: "administrator" }, { userId: "alice", role: "member" },
  ] });
  docs.set("campaigns/c/shopListings/radio", {
    version: 1, name: "Rádio", description: "Comunicador", kind: "equipment",
    price: 4, stock: 1, limitPerMember: 1, published: true,
  });
  mock.getAdminDb.mockReturnValue({ collection, runTransaction: runMockTransactions() });
  mock.verifyIdToken.mockImplementation(async (uid: string) => ({ uid }));
});
const params = { params: Promise.resolve({ campaignId: "c" }) };
const buy = { action: "buy", key: "order-one", listingId: "radio", price: 4, version: 1, quantity: 1 };
const grant = { action: "credit", key: "grant-one", recipient: "alice", amount: 5 };
async function post(user: string, body: object) {
  return POST(new Request("http://localhost/api/campaigns/c/shop-purchases", {
    method: "POST", headers: { Authorization: `Bearer ${user}` }, body: JSON.stringify(body),
  }), params);
}
it("rechecks membership, funds and quote before any stock or ledger change", async () => {
  expect((await post("outsider", buy)).status).toBe(403);
  expect((await post("alice", grant)).status).toBe(403);
  expect((await post("alice", buy)).status).toBe(409);
  expect((await post("alice", { ...buy, price: 0 })).status).toBe(409);
  expect(docs.get("campaigns/c/shopListings/radio")?.stock).toBe(1);
  expect(docs.size).toBe(2);
});
it("serializes competing orders, and charge, stock and ledger remain idempotent", async () => {
  expect((await post("gm", grant)).status).toBe(200);
  expect((await post("gm", grant)).status).toBe(200);
  const competing = await Promise.all([post("alice", buy), post("alice", { ...buy, key: "order-two" })]);
  expect(competing.map((response) => response.status)).toEqual([200, 409]);
  expect((await post("alice", buy)).status).toBe(200);
  expect(docs.get("campaigns/c/shopListings/radio")).toMatchObject({ version: 2, stock: 0 });
  expect([...docs].filter(([path]) => path.includes("/shopReceipts/"))).toHaveLength(1);
  expect([...docs].find(([path]) => path.includes("/shopWallets/"))?.[1]).toEqual({ credits: 1 });
});
