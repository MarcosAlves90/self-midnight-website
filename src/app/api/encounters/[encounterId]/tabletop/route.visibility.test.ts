import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  role: new Map<string, boolean>(),
  actor: { uid: "host", isAdministrator: true } as { uid: string; isAdministrator: boolean },
}));

vi.mock("@/lib/account-erasure-write-guard", () => ({
  assertAccountNotUnderErasure: async () => undefined,
}));
vi.mock("@/lib/tabletop-account-access", () => ({
  assertEligibleTabletopAccount: async (_db: unknown, _tx: unknown, uid: string) => ({
    userId: uid, administrator: store.role.get(uid) === true,
  }),
}));
vi.mock("../encounter-route-support", async (importOriginal) => ({
  ...await importOriginal<Record<string, unknown>>(),
  verifyRequest: async () => store.actor,
}));
vi.mock("@/lib/firebaseAdmin", () => {
  function ref(path: string) {
    return { path, id: path.split("/").at(-1)!, get: () => snapshot(path),
      collection: (name: string) => collection(path + "/" + name) };
  }
  function collection(path: string) {
    return { doc: (id = "clone") => ref(path + "/" + id) };
  }
  function snapshot(path: string) {
    return { id: path.split("/").at(-1)!, exists: store.docs.has(path), data: () => store.docs.get(path) };
  }
  return { getAdminDb: () => ({
    collection,
    runTransaction: async (callback: (tx: unknown) => Promise<unknown>) => {
      const staged: Array<() => unknown> = [];
      const result = await callback({
        get: ({ path }: { path: string }) => snapshot(path),
        getAll: (...refs: Array<{ path: string }>) => refs.map(({ path }) => snapshot(path)),
        set: ({ path }: { path: string }, value: Record<string, unknown>) => staged.push(() => store.docs.set(path, value)),
        update: ({ path }: { path: string }, delta: Record<string, unknown>) => staged.push(() =>
          store.docs.set(path, { ...store.docs.get(path), ...delta })),
      });
      for (const commit of staged) commit();
      return result;
    },
  }) };
});

import { createEncounterDocument } from "@/services/repository/encounter-repo";
import { POST as write } from "./route";

const path = "encounters/synthetic-table";
const context = { params: Promise.resolve({ encounterId: "synthetic-table" }) };
const visibility = (hiddenFromOtherAdmins: boolean, expectedVersion = 1) => write(
  new Request("http://localhost/tabletop", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "set-visibility", hiddenFromOtherAdmins, expectedVersion }),
  }), context,
);

beforeEach(() => {
  store.docs.clear();
  store.role.clear();
  store.role.set("host", true);
  store.role.set("remote-admin", true);
  store.actor = { uid: "host", isAdministrator: true };
  store.docs.set(path, { ...createEncounterDocument({ title: "Synthetic", tabletop: true, participants: [] }, "synthetic-table", "host"), participantUserIds: ["guest", "remote-admin"] });
});
afterEach(() => vi.unstubAllEnvs());

describe("server-owned table privacy settings", () => {
  it("defaults to flag-off and never writes privacy or the marker without enablement", async () => {
    vi.stubEnv("MIDNIGHT_PRIVATE_TABLES_ENABLED", "false");
    expect((await visibility(true)).status).toBe(409);
    expect(store.docs.get(path)?.hiddenFromOtherAdmins).toBeUndefined();
    expect(store.docs.has("privateTableAccountRoles/host")).toBe(false);
  });

  it("atomically changes visibility, preserves invited users and denies other admins even with a historical row", async () => {
    vi.stubEnv("MIDNIGHT_PRIVATE_TABLES_ENABLED", "true");
    store.actor = { uid: "remote-admin", isAdministrator: true };
    expect((await visibility(true)).status).toBe(403);
    store.actor = { uid: "host", isAdministrator: true };
    expect((await visibility(true)).status).toBe(200);
    expect(store.docs.get(path)).toMatchObject({ hiddenFromOtherAdmins: true, version: 2,
      participantUserIds: ["guest", "remote-admin"] });
    expect(store.docs.get("privateTableAccountRoles/host")).toEqual({ admin: true, blocked: false, disabled: false });

    store.actor = { uid: "remote-admin", isAdministrator: true };
    expect((await visibility(false, 2)).status).toBe(404);
    store.actor = { uid: "host", isAdministrator: true };
    expect((await visibility(false, 1)).status).toBe(409);
    expect((await visibility(false, 2)).status).toBe(200);
    expect(store.docs.get(path)).toMatchObject({ hiddenFromOtherAdmins: false, version: 3,
      participantUserIds: ["guest", "remote-admin"] });
  });
});