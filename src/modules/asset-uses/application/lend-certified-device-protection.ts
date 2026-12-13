import { freezeDeviceLifecycleSource } from "../domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import type { SessionState } from "@/modules/session-state";
import { projectCharacterToughness } from "@/modules/character-defense/domain/project-character-toughness";
import { applyDeviceProtectionLoan, certifyDeviceProtectionLoan, type DeviceProtectionLoanCommand } from "../domain/device-protection-loan";

export function lendCertifiedDeviceProtection(
  session: SessionState,
  command: Extract<DeviceProtectionLoanCommand, { operation: "lend" }>,
  lender: CharacterDocument,
  borrower: CharacterDocument,
): SessionState {
  const next = applyDeviceProtectionLoan(session, command, certifyDeviceProtectionLoan(
    lender.assets ?? [], lender.powers, command.assetId,
  ));
  if (next === session) return session;
  const projection = projectCharacterToughness({
    ...borrower, session: next, participantId: command.borrowerId, powerLevel: borrower.status.powerLevel,
  });
  if (!projection.borrowedDevice?.applied)
    throw new Error("A Proteção emprestada não melhora a Resistência dentro do limite de NP desta ficha.");
  const asset = lender.assets?.find((row) => row.id === command.assetId);
  if (!asset) throw new Error("Device não consta mais na ficha.");
  return freezeDeviceLifecycleSource(next, command.participantId, asset);
}
