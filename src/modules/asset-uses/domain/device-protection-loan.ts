import { diagnoseAssetPricing } from "@/modules/character-assets/domain/canonical-asset-pricing";
import { isRemovableModifier } from "@/modules/powers/domain/power-cost";
import type { CharacterAsset } from "@/modules/character-assets";
import type { SessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers/domain/types";
import { getPowerEffectProfile } from "@/modules/powers/domain/power-effect-profile";
import { getDeviceCondition, isSessionDevicePowerAvailable } from "./device-lifecycle";

export interface DeviceProtectionLoan {
  lenderId: string;
  borrowerId: string;
  assetId: string;
  powerId: string;
  label: string;
  rank: number;
}

export type DeviceProtectionLoanCommand = {
  type: "manage-device-protection-loan";
  operation: "lend" | "return";
  participantId: string;
  assetId: string;
  expectedVersion: number;
} & ({ operation: "lend"; borrowerId: string } | { operation: "return" });

export function parseDeviceProtectionLoanCommand(raw: Record<string, unknown>): DeviceProtectionLoanCommand {
  const id = (value: unknown): value is string =>
    typeof value === "string" && !!value.trim() && value.length <= 300;
  const { participantId, assetId, operation, borrowerId, expectedVersion } = raw;
  const keys = ["type", "operation", "participantId", "assetId", "expectedVersion"];
  if (operation === "lend") keys.push("borrowerId");
  if (raw.type !== "manage-device-protection-loan" || !id(participantId) || !id(assetId) ||
      typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1 ||
      Object.keys(raw).length !== keys.length || !keys.every((key) => Object.hasOwn(raw, key)))
    throw new Error("Comando de empréstimo inválido.");
  const common = { type: "manage-device-protection-loan" as const, participantId, assetId, expectedVersion };
  if (operation === "return") return { ...common, operation };
  if (operation === "lend" && id(borrowerId) && borrowerId !== participantId)
    return { ...common, operation, borrowerId };
  throw new Error("Escolha outra ficha desta mesa para receber o Device.");
}

/** Narrow certification: one canonically priced permanent Protection source, optionally Removable.
 * Arrays, other powers, unusual effects and overlapping sources are left to GM adjudication without automated effects. */
export function certifyDeviceProtectionLoan(
  assets: readonly CharacterAsset[], powers: readonly Power[], assetId: string,
): Pick<DeviceProtectionLoan, "assetId" | "powerId" | "label" | "rank"> | undefined {
  const matches = assets.filter((asset) => asset.id === assetId);
  const asset = matches[0];
  if (matches.length !== 1 || asset.kind !== "device" || asset.linkedPowerIds?.length !== 1) return;
  const [powerId] = asset.linkedPowerIds;
  if (assets.some((other) => other !== asset && other.linkedPowerIds?.includes(powerId))) return;
  const candidates = powers.filter((power) => power.id === powerId);
  const power = candidates[0];
  if (candidates.length !== 1 || powers.some((entry) => entry.alternatives?.some((alternate) => alternate.id === powerId)) ||
      power.alternatives?.length || !Array.isArray(power.modifiers) || power.modifiers.some((modifier) => !isRemovableModifier(modifier)) || !Array.isArray(power.effects) || power.effects.length !== 1 || power.effects[0].id !== "protecao")
    return;
  const options = power.effectOptions;
  if (options && (Object.keys(options).some((key) => key !== "protecao") ||
      Object.keys(options.protecao ?? {}).some((key) => !["rank", "customName", "duration"].includes(key)))) return;
  const profile = getPowerEffectProfile(power, "protecao");
  if (profile.duration !== "permanente" || !Number.isSafeInteger(profile.rank) || profile.rank < 1 || profile.rank > 40)
    return;
  const pricing = diagnoseAssetPricing(asset, { assets, powers });
  if (pricing.status !== "consistent" || pricing.unit !== "PP" || pricing.modifiersDiffer) return;
  return { assetId, powerId, rank: profile.rank, label: asset.name };
}

export function getBorrowedDeviceProtection(session?: SessionState, participantId?: string): DeviceProtectionLoan | undefined {
  if (!session || !participantId || !Object.hasOwn(session.participants, participantId)) return;
  return session.deviceProtectionLoans?.find((loan) => loan.borrowerId === participantId &&
    Object.hasOwn(session.participants, loan.lenderId) &&
    getDeviceCondition(session, loan.lenderId, loan.assetId) === "intact");
}

export function pruneDepartedDeviceLoans(session: SessionState): SessionState {
  const loans = session.deviceProtectionLoans;
  if (!loans?.length) return session;
  const retained = loans.filter((loan) => Object.hasOwn(session.participants, loan.lenderId) &&
    Object.hasOwn(session.participants, loan.borrowerId));
  return retained.length === loans.length ? session : { ...session, deviceProtectionLoans: retained };
}

export function applyDeviceProtectionLoan(
  session: SessionState,
  command: DeviceProtectionLoanCommand,
  eligible?: ReturnType<typeof certifyDeviceProtectionLoan>,
): SessionState {
  const { participantId: lenderId, assetId, operation } = command;
  const loans = session.deviceProtectionLoans ?? [];
  const previous = loans.find((loan) => loan.lenderId === lenderId && loan.assetId === assetId);
  if (operation === "return") return previous
    ? { ...session, deviceProtectionLoans: loans.filter((loan) => loan !== previous) } : session;
  const { borrowerId } = command;
  if (previous?.borrowerId === borrowerId) return session;
  if (!eligible || eligible.assetId !== assetId || previous || borrowerId === lenderId ||
      !Object.hasOwn(session.participants, borrowerId) || session.participants[borrowerId].kind !== "character" ||
      !Object.hasOwn(session.participants, lenderId) || session.participants[lenderId].kind !== "character" ||
      loans.some((loan) => loan.borrowerId === borrowerId || (loan.lenderId === lenderId && loan.powerId === eligible.powerId)) ||
      getDeviceCondition(session, lenderId, assetId) !== "intact" ||
      !isSessionDevicePowerAvailable(session, lenderId, eligible.powerId))
    throw new Error("Este Device não está disponível para empréstimo nesta mesa.");
  return { ...session, deviceProtectionLoans: [...loans, { ...eligible, lenderId, borrowerId }] };
}
