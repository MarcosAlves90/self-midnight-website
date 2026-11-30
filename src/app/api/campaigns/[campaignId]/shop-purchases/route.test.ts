import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ getAdminDb: vi.fn(), verifyIdToken: vi.fn() }));
vi.mock("@/lib/firebaseAdmin", () => mock);
import { GET, POST } from "./route";

type Data = Record<string, unknown>;
const docs = new Map<string, Data>();
const snapshot = (path: string) => ({ id: path.split("/").at(-1), exists: docs.has(path), data: () => docs.get(path) });
function collection(path: string) {
  return {
    doc: (id: string) => ({
      path: `${path}/${id}`,
      get: async () => snapshot(`${path}/${id}`),
      collection: (name: string): ReturnType<typeof collection> => collection(`${path}/${id}/${name}`),
    }),
    where: (field: string, equality: "==", value: unknown) => ({
      get: async () => ({ docs: [...docs.entries()].filter(([key, data]) => {
        const leaf = key.slice(path.length + 1);
        return equality === "==" && key.startsWith(path + "/") && !leaf.includes("/") && data[field] === value;
      }).map(([key]) => snapshot(key)) }),
    }),
  };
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

const serviceBuy = { ...buy, listingId: "repair", price: 4 };
const lookup = (collectionName: string) => [...docs].find(([path]) => path.includes(`/${collectionName}/`));
async function load(user: string) {
  const response = await GET(new Request("http://localhost/api/campaigns/c/shop-purchases", {
    headers: { Authorization: `Bearer ${user}` },
  }), params);
  expect(response.status).toBe(200);
  return response.json();
}

async function pendingService(stock: number | null = 1) {
  docs.set("campaigns/c/shopListings/repair", {
    version: 1, name: "Reparo", description: "Serviço da campanha", kind: "service",
    price: 4, stock, limitPerMember: 1, published: true,
  });
  expect((await post("gm", grant)).status).toBe(200);
  expect((await post("alice", serviceBuy)).status).toBe(200);
  const [path] = lookup("shopReceipts")!;
  return { path, action: { action: "resolve-service", receiptId: path.split("/").at(-1), key: "decision" } };
}

it("shows pending state to the buyer, shares campaign service orders only with its GM, and leaves credit unchanged on completion", async () => {
  const { action } = await pendingService();
  expect(await load("alice")).toMatchObject({ credits: 1, purchases: [
    { kind: "service", status: "pending" },
  ], serviceOrders: [] });
  expect(await load("gm")).toMatchObject({ purchases: [], serviceOrders: [
    { name: "Reparo", buyerId: "alice", status: "pending" },
  ] });
  expect((await post("alice", { ...action, decision: "complete" })).status).toBe(403);
  expect((await post("outsider", { ...action, decision: "cancel" })).status).toBe(403);
  expect((await post("gm", { ...action, decision: "complete", refundedCredits: 5 })).status).toBe(400);
  const completed = await post("gm", { ...action, decision: "complete" });
  expect(completed.status).toBe(200);
  expect(await completed.json()).toMatchObject({ receipt: { status: "completed", refundedCredits: 0 } });
  expect((await post("gm", { ...action, decision: "complete" })).status).toBe(200);
  expect((await post("gm", { ...action, decision: "cancel" })).status).toBe(409);
  expect(await load("alice")).toMatchObject({ credits: 1, purchases: [{ status: "completed" }] });
  expect(lookup("shopCounts")?.[1]).toMatchObject({ quantity: 1 });
  expect(docs.get("campaigns/c/shopListings/repair")).toMatchObject({ version: 2, stock: 0 });
});

it("cancels exactly once at the historic price even after repricing, restores reserved stock, and releases the member limit", async () => {
  const { action } = await pendingService();
  const path = "campaigns/c/shopListings/repair";
  docs.set(path, { ...docs.get(path), version: 3, price: 30, published: false });
  const [a, b] = await Promise.all([
    post("gm", { ...action, decision: "cancel" }),
    post("gm", { ...action, decision: "complete", key: "different" }),
  ]);
  expect([a.status, b.status]).toEqual([200, 409]);
  expect(await a.json()).toMatchObject({ receipt: { status: "canceled", refundedCredits: 4 } });
  expect((await post("gm", { ...action, decision: "cancel" })).status).toBe(200);
  expect((await post("gm", { ...action, decision: "cancel", key: "reopen" })).status).toBe(409);
  expect(lookup("shopWallets")?.[1]).toEqual({ credits: 5 });
  expect(lookup("shopCounts")?.[1]).toEqual({ quantity: 0 });
  expect(docs.get(path)).toMatchObject({ price: 30, version: 4, stock: 1, published: false });
  expect(await load("alice")).toMatchObject({ credits: 5, purchases: [{ status: "canceled", refundedCredits: 4 }] });
});

it("refunds a legacy receipt without inventing a stock reservation", async () => {
  const { action, path } = await pendingService();
  const legacy = { ...docs.get(path) };
  delete legacy.reservedStock;
  docs.set(path, legacy);
  const canceled = await post("gm", { ...action, decision: "cancel" });
  expect(canceled.status).toBe(200);
  expect(await canceled.json()).toMatchObject({ receipt: {
    status: "canceled", refundedCredits: 4, stockNeedsReview: true,
  } });
  expect(docs.get("campaigns/c/shopListings/repair")).toMatchObject({ stock: 0, version: 2 });
  expect(lookup("shopWallets")?.[1]).toEqual({ credits: 5 });
  expect(lookup("shopCounts")?.[1]).toEqual({ quantity: 0 });
});

it("does not resolve goods or mutate an inconsistent account", async () => {
  const { action, path } = await pendingService(null);
  const service = { ...docs.get(path) };
  docs.set(path, { ...service, kind: "equipment" });
  expect((await post("gm", { ...action, decision: "cancel" })).status).toBe(409);
  docs.set(path, service);
  const [counter] = lookup("shopCounts")!;
  docs.set(counter, { quantity: 0 });
  const before = structuredClone([...docs.entries()]);
  expect((await post("gm", { ...action, decision: "cancel" })).status).toBe(409);
  expect([...docs.entries()]).toEqual(before);
  docs.set(counter, { quantity: 1 });
  expect((await post("gm", { ...action, decision: "cancel" })).status).toBe(200);
  expect(docs.get("campaigns/c/shopListings/repair")).toMatchObject({ stock: null, version: 2 });
});


it("quarantines malformed legacy service records without blocking receipt history or balances", async () => {
  const { action, path } = await pendingService();
  docs.set(path, { ...docs.get(path), total: 9 });
  expect(await load("alice")).toMatchObject({ credits: 1, purchases: [], serviceRecordsNeedReview: true });
  expect(await load("gm")).toMatchObject({ serviceOrders: [], serviceRecordsNeedReview: true });
  const before = structuredClone([...docs.entries()]);
  expect((await post("gm", { ...action, decision: "cancel" })).status).toBe(409);
  expect([...docs.entries()]).toEqual(before);
});

it.each(["gm", "alice"])("leaves the complete, cancel and refund records untouched when %s has an active erasure lock", async (lockedUser) => {
  const { action } = await pendingService();
  docs.set(`privateAccountErasureLocks/${lockedUser}`, { jobId: "fixture-erasure" });
  const before = structuredClone([...docs.entries()]);
  for (const decision of ["complete", "cancel"]) {
    const response = await post("gm", { ...action, decision });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ message: "Este pedido não pode ser alterado no momento." });
  }
  expect([...docs.entries()]).toEqual(before);
});
