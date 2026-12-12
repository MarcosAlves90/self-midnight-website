import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DICE_RECEIPT_LIMIT, encodeDiceCursor, parseDiceCursor, prepareDiceReceipt, projectDiceReceipt } from "./tabletop-dice-receipts";

function scenario(data?: Record<string, unknown>) {
  const ref = (path: string) => ({
    path,
    doc: (id: string) => ref(path + "/" + id),
    collection: (id: string) => ref(path + "/" + id),
  });
  const table = { ...ref("encounters/test"), firestore: { collection: ref } };
  const tx = { get: vi.fn().mockResolvedValue({ data: () => data }), set: vi.fn() };
  return { table: table as unknown as FirebaseFirestore.DocumentReference, tx: tx as unknown as FirebaseFirestore.Transaction, mock: tx };
}
const ordinary = { rollerId: "player", rollerRole: "player", audience: "eligible-table" } as const;
const gm = { rollerId: "gm", rollerRole: "gm", audience: "eligible-table" } as const;

beforeEach(() => vi.unstubAllEnvs());

describe("private dice receipts", () => {
  it("keeps a bounded ring of exactly committed rolls, not draws on rejected or incomplete attempts", async () => {
    const { tx, table, mock } = scenario();
    const stage = await prepareDiceReceipt(tx, table, ordinary, 10);
    expect(mock.get).not.toHaveBeenCalled();
    stage?.(10, [1], 1, []);
    stage?.(11, [4], 2, []);
    stage?.(11, [0], 1, []);
    expect(mock.set).not.toHaveBeenCalled();
    stage?.(10 + DICE_RECEIPT_LIMIT, [4, 20], 2, ["token", "token"]);
    const [[ref, saved]] = mock.set.mock.calls;
    expect(ref.path).toBe("encounters/test/diceReceipts/10");
    expect(projectDiceReceipt(saved)).toEqual({
      ...ordinary, id: expect.any(String), gmSharingAtRoll: false, faces: [4, 20], subjectIds: ["token"],
    });
  });

  it("defaults a GM's broadcast off, even if viewing is enabled; never promotes a private roll", async () => {
    const opted = scenario({ enabled: true });
    const roller = await prepareDiceReceipt(opted.tx, opted.table, gm, 2);
    roller?.(3, [5], 1, []);
    expect(opted.mock.set.mock.calls[0][1]).toMatchObject({ gmSharingAtRoll: false });
    const shared = scenario({ enabled: true, shareOwnRolls: true });
    const stage = await prepareDiceReceipt(shared.tx, shared.table, { ...gm, audience: "roller-only" }, 8);
    stage?.(9, [7, 3], 2, []);
    expect(shared.mock.set.mock.calls[0][1]).toMatchObject({ audience: "roller-only", gmSharingAtRoll: false });
    const consent = await prepareDiceReceipt(shared.tx, shared.table, gm, 9, 10, true);
    consent?.(10, [11], 1, []);
    expect(shared.mock.set.mock.calls[1][1]).toMatchObject({ audience: "eligible-table", gmSharingAtRoll: true });
    const off = scenario();
    expect(await prepareDiceReceipt(off.tx, off.table, gm, 2)).toBeUndefined();
    expect(await prepareDiceReceipt(off.tx, off.table, { ...ordinary, audience: "roller-only" }, 2)).toBeUndefined();
  });

  it("starts separately from audit and supports operational rollback without writes", async () => {
    vi.stubEnv("MIDNIGHT_TABLETOP_DICE_ENABLED", "false");
    const { tx, table, mock } = scenario();
    expect(await prepareDiceReceipt(tx, table, ordinary, 4)).toBeUndefined();
    expect(mock.get).not.toHaveBeenCalled();
    expect(mock.set).not.toHaveBeenCalled();
    vi.stubEnv("MIDNIGHT_TABLETOP_DICE_ENABLED", "true");
    vi.stubEnv("MIDNIGHT_TABLETOP_AUDIT_ENABLED", "false");
    expect(await prepareDiceReceipt(tx, table, ordinary, 4)).toBeTypeOf("function");
  });

  it("preserves Firestore's exact nanoseconds and discards future or stale cursors", () => {
    const now = new Timestamp(100, 1_234_567);
    const early = new Timestamp(100, 1_234_566);
    expect(parseDiceCursor(encodeDiceCursor(early, 3), now, 8)).toEqual({ at: early, afterVersion: 3 });
    expect(parseDiceCursor(encodeDiceCursor(new Timestamp(100, 1_234_568), 3), now, 8)).toBeUndefined();
    expect(parseDiceCursor(encodeDiceCursor(new Timestamp(92, 1_234_565), 3), now, 8)).toBeUndefined();
    expect(parseDiceCursor("999999999999.000000000.3", now, 8)).toBeUndefined();
    expect(parseDiceCursor("100", now, 8)).toBeUndefined();
    expect(parseDiceCursor(encodeDiceCursor(early, 9), now, 8)).toBeUndefined();
    expect(parseDiceCursor(encodeDiceCursor(early, 9999999999999999), now, 8)).toBeUndefined();
  });
});
