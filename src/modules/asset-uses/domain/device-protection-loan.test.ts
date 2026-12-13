import { describe, expect, it } from "vitest";
import type { CharacterAsset } from "@/modules/character-assets";
import type { Power } from "@/modules/powers/domain/types";
import { projectCharacterToughness } from "@/modules/character-defense/domain/project-character-toughness";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { expireSceneEquipment } from "@/modules/session-state/domain/session-state";
import { lendCertifiedDeviceProtection } from "../application/lend-certified-device-protection";
import { applyDeviceProtectionLoan, certifyDeviceProtectionLoan, getBorrowedDeviceProtection,
  parseDeviceProtectionLoanCommand, pruneDepartedDeviceLoans } from "./device-protection-loan";

const asset: CharacterAsset = { id: "fictional-vest", kind: "device", name: "Colete sintético", pointCost: 4,
  linkedPowerIds: ["plain"], deviceRemovability: "removable" };
const power: Power = { id: "plain", name: "Proteção sintética", rank: 5, descriptors: [],
  effects: [{ id: "protecao", name: "Proteção", description: "", baseCost: 1, category: "defesa",
    range: "pessoal", duration: "permanente", action: "nenhuma" }],
  modifiers: [{ id: "removable", modifierId: "removivel", modifier: {
    id: "removivel", name: "Removível", description: "", type: "falha", costPerRank: -1,
  }, options: { removableMode: "normal" } }],
};
const open = {
  type: "manage-device-protection-loan", operation: "lend", participantId: "actor",
  borrowerId: "holder", assetId: asset.id, expectedVersion: 1,
} as const;

describe("scene-only certified Device loan", () => {
  it("requires a canonically priced simple Protection source and rejects linked modes", () => {
    expect(certifyDeviceProtectionLoan([asset], [power], asset.id)).toMatchObject({ rank: 5 });
    expect(certifyDeviceProtectionLoan([{ ...asset, pointCost: 1 }], [power], asset.id)).toBeUndefined();
    expect(certifyDeviceProtectionLoan([{ ...asset, deviceIndestructible: true }], [power], asset.id)).toBeUndefined();
    expect(certifyDeviceProtectionLoan([asset], [{ ...power, alternatives: [{ ...power, id: "alternative" }] }], asset.id)).toBeUndefined();
    expect(certifyDeviceProtectionLoan([asset], [{ ...power, effectOptions: { protecao: { duration: "sustentado" } } }], asset.id)).toBeUndefined();
    expect(() => parseDeviceProtectionLoanCommand({ ...open, borrowerId: "actor" })).toThrow();
  });

  it("re-evaluates PL, refuses duplicate benefit, prunes departure, and returns without sheet changes", () => {
    const { session, actor, holder } = disarmFixture();
    const lender = { ...actor, powers: [power], assets: [asset] };
    expect(() => lendCertifiedDeviceProtection(session, open, lender,
      { ...holder, status: { ...holder.status, powerLevel: 2 } })).toThrow("limite de NP");
    const loan = lendCertifiedDeviceProtection(session, open, lender, holder);
    expect(lendCertifiedDeviceProtection(loan, open, lender, holder)).toBe(loan);
    expect(projectCharacterToughness({ ...holder, powerLevel: 10, session: loan, participantId: "holder" }).protection).toBe(5);
    expect(projectCharacterToughness({ ...holder, powerLevel: 2, session: loan, participantId: "holder" }).protection).toBe(0);
    expect(projectCharacterToughness({ ...lender, powerLevel: 10, session: loan, participantId: "actor" }).protection).toBe(0);
    expect(getBorrowedDeviceProtection(expireSceneEquipment(loan), "holder")).toBeUndefined();
    expect(pruneDepartedDeviceLoans({ ...loan, participants: { actor: loan.participants.actor } }).deviceProtectionLoans).toEqual([]);
    const returned = applyDeviceProtectionLoan(loan, { type: open.type, operation: "return",
      participantId: open.participantId, assetId: open.assetId, expectedVersion: 2 });
    expect(projectCharacterToughness({ ...lender, powerLevel: 10, session: returned, participantId: "actor" }).protection).toBe(5);
    expect(returned.participants).toBe(loan.participants);
    expect(returned.participants.actor.deviceLifecycle?.assets).toMatchObject([{ id: asset.id, linkedPowerIds: ["plain"] }]);
    expect(returned.participants.holder).toBe(session.participants.holder);
  });
});
