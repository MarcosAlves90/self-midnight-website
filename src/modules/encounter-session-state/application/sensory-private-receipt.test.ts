import { expect, it } from "vitest";
import { buildPrivateSensoryReceipt, getSensoryReceiptView } from "./sensory-private-receipt";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const scopeFor = () => {
  const { encounter } = disarmFixture();
  return { id: encounter.id, adminId: "gm", participantUserIds: ["actor", "holder", "unrelated"], state: encounter };
};

it("does not treat the tabletop creator as GM after the role is removed", () => {
  const scope = { ...scopeFor(), tabletop: true as const };
  const receipt = buildPrivateSensoryReceipt(scope, 5, "actor", "holder", { kind: "communication", text: "no cais" });
  expect(getSensoryReceiptView(scope, "gm", receipt)).toBeUndefined();
  expect(getSensoryReceiptView(scope, "other-admin", receipt, true)).toMatchObject({ outcome: { text: "no cais" } });
  expect(getSensoryReceiptView(scope, "holder", receipt)).toMatchObject({ outcome: { text: "no cais" } });
  expect(getSensoryReceiptView(scope, "unrelated", receipt)).toBeUndefined();
});

it("limits a message to its sender, actual recipient and current GM", () => {
  const scope = scopeFor();
  const receipt = buildPrivateSensoryReceipt(scope, 5, "actor", "holder", { kind: "communication", text: "no cais" });
  for (const viewer of ["actor", "holder", "gm"]) {
    expect(getSensoryReceiptView(scope, viewer, receipt)).toMatchObject({ outcome: { text: "no cais" } });
  }
  expect(getSensoryReceiptView(scope, "unrelated", receipt)).toBeUndefined();
  expect(getSensoryReceiptView(scope, "other-admin", receipt)).toBeUndefined();
  expect(getSensoryReceiptView(scope, "holder", receipt)).not.toHaveProperty("gmId");
});

it("does not notify the subject of Mind Reading, or disclose a failed or unopened illusion", () => {
  const scope = scopeFor();
  const read = buildPrivateSensoryReceipt(scope, 5, "actor", "holder", { kind: "mind-reading", contact: "memory" });
  expect(getSensoryReceiptView(scope, "actor", read)?.outcome).toMatchObject({ contact: "memory" });
  expect(getSensoryReceiptView(scope, "holder", read)).toBeUndefined();
  const illusion = buildPrivateSensoryReceipt(scope, 6, "actor", "holder", { kind: "illusion", recognition: "believed" });
  expect(getSensoryReceiptView(scope, "holder", illusion)).toBeUndefined();
  expect(getSensoryReceiptView(scope, "gm", illusion)?.outcome).toMatchObject({ recognition: "believed" });
  const seen = buildPrivateSensoryReceipt(scope, 7, "actor", "holder", { kind: "illusion", recognition: "recognized" });
  const perceived = getSensoryReceiptView(scope, "holder", seen);
  expect(perceived).toMatchObject({ actorId: "holder", outcome: { recognition: "recognized" } });
  expect(perceived).not.toHaveProperty("targetId");
  expect(getSensoryReceiptView(scope, "gm", seen)).toMatchObject({ actorId: "actor", targetId: "holder" });
});

it("refuses cross-encounter readers, changed sheets/owners, former members and invalid targets", () => {
  const scope = scopeFor();
  const receipt = buildPrivateSensoryReceipt(scope, 5, "actor", "holder", { kind: "communication", text: "no cais" });
  expect(getSensoryReceiptView({ ...scope, id: "elsewhere" }, "holder", receipt)).toBeUndefined();
  expect(getSensoryReceiptView({ ...scope, adminId: "replaced" }, "holder", receipt)).toBeUndefined();
  expect(getSensoryReceiptView({ ...scope, participantUserIds: ["actor"] }, "holder", receipt)).toBeUndefined();
  const foreign = { ...scope, state: { ...scope.state, participants: { ...scope.state.participants,
    holder: { ...scope.state.participants.holder, characterId: "new-sheet" },
  } } };
  expect(getSensoryReceiptView(foreign, "holder", receipt)).toBeUndefined();
  expect(getSensoryReceiptView(scope, "holder", { ...receipt, targetOwnerId: "forged" })).toBeUndefined();
  expect(() => buildPrivateSensoryReceipt(scope, 5, "actor", "object", { kind: "communication", text: "no cais" })).toThrow();
});
