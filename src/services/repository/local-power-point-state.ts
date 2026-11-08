import type { CampaignPowerPointGrant } from "@/modules/campaigns";
import { campaignPowerPointRecipientKey } from "./campaign-repo";

export const LOCAL_POWER_POINT_GRANT_LOCK = "midnight-local-power-point-grants";
export const LOCAL_POWER_POINT_STATE_STORAGE_KEY =
  "midnight-local-power-point-state-v1";

export interface LocalPowerPointBalance {
  userId: string;
  characterId: string;
  balance: number;
}

export interface LocalPowerPointGrantState {
  grants: CampaignPowerPointGrant[];
  balances: LocalPowerPointBalance[];
}

const emptyState = (): LocalPowerPointGrantState => ({
  grants: [],
  balances: [],
});
let localPowerPointGrantLock = Promise.resolve();
let memoryState = emptyState();

function reviveGrant(value: unknown): CampaignPowerPointGrant {
  if (!value || typeof value !== "object") {
    throw new Error("O histórico local de Power Points está inválido.");
  }
  const grant = value as Record<string, unknown>;
  const createdAt = new Date(String(grant.createdAt));
  if (
    typeof grant.id !== "string" ||
    !/^[A-Za-z0-9_-]{1,128}$/.test(grant.id) ||
    typeof grant.campaignId !== "string" ||
    !Number.isSafeInteger(grant.amount) ||
    Number(grant.amount) <= 0 ||
    typeof grant.source !== "string" ||
    typeof grant.reason !== "string" ||
    typeof grant.createdBy !== "string" ||
    !Number.isFinite(createdAt.getTime()) ||
    !Array.isArray(grant.recipients) ||
    grant.recipients.length === 0
  ) {
    throw new Error("O histórico local de Power Points está inválido.");
  }
  const recipientKeys = new Set<string>();
  const recipients = grant.recipients.map((value) => {
    if (!value || typeof value !== "object") {
      throw new Error("O histórico local de Power Points está inválido.");
    }
    const recipient = value as Record<string, unknown>;
    if (
      typeof recipient.userId !== "string" ||
      typeof recipient.characterId !== "string" ||
      !Number.isSafeInteger(recipient.balanceBefore) ||
      !Number.isSafeInteger(recipient.balanceAfter) ||
      Number(recipient.balanceBefore) < 0 ||
      Number(recipient.balanceAfter) < Number(recipient.balanceBefore)
    ) {
      throw new Error("O histórico local de Power Points está inválido.");
    }
    const key = campaignPowerPointRecipientKey(
      recipient.userId,
      recipient.characterId,
    );
    if (recipientKeys.has(key)) {
      throw new Error("O histórico local de Power Points está inválido.");
    }
    recipientKeys.add(key);
    return {
      userId: recipient.userId,
      characterId: recipient.characterId,
      balanceBefore: Number(recipient.balanceBefore),
      balanceAfter: Number(recipient.balanceAfter),
    };
  });
  return {
    id: grant.id,
    campaignId: grant.campaignId,
    amount: Number(grant.amount),
    source: grant.source,
    reason: grant.reason,
    createdBy: grant.createdBy,
    createdAt,
    recipients,
  };
}

function reviveState(value: unknown): LocalPowerPointGrantState {
  if (!value || typeof value !== "object") {
    throw new Error("O estado local de Power Points está inválido.");
  }
  const state = value as Record<string, unknown>;
  if (!Array.isArray(state.grants) || !Array.isArray(state.balances)) {
    throw new Error("O estado local de Power Points está inválido.");
  }
  const grants = state.grants.map(reviveGrant);
  const balanceKeys = new Set<string>();
  const balances = state.balances.map((value) => {
    if (!value || typeof value !== "object") {
      throw new Error("O estado local de Power Points está inválido.");
    }
    const balance = value as Record<string, unknown>;
    if (
      typeof balance.userId !== "string" ||
      typeof balance.characterId !== "string" ||
      !Number.isSafeInteger(balance.balance) ||
      Number(balance.balance) < 0
    ) {
      throw new Error("O estado local de Power Points está inválido.");
    }
    const key = campaignPowerPointRecipientKey(
      balance.userId,
      balance.characterId,
    );
    if (balanceKeys.has(key)) {
      throw new Error("O estado local de Power Points está inválido.");
    }
    balanceKeys.add(key);
    return {
      userId: balance.userId,
      characterId: balance.characterId,
      balance: Number(balance.balance),
    };
  });
  return { grants, balances };
}

export async function withLocalPowerPointGrantLock<T>(
  operation: () => Promise<T>,
): Promise<T> {
  if (typeof window !== "undefined") {
    if (typeof navigator === "undefined" || !navigator.locks) {
      // In Vitest (jsdom), navigator.locks is never natively available;
      // fall back to memory-based serialization only when running in the test runner.
      if (import.meta.env?.MODE !== "test") {
        throw new Error(
          "Este navegador não oferece suporte a concessões locais seguras.",
        );
      }
    } else {
      return navigator.locks.request(LOCAL_POWER_POINT_GRANT_LOCK, operation);
    }
  }

  // Fallback em memória: suficiente para SSR e ambientes sem Web Locks
  const previous = localPowerPointGrantLock;
  let release!: () => void;
  localPowerPointGrantLock = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    return await operation();
  } finally {
    release();
  }
}

export function readLocalPowerPointGrantState(): LocalPowerPointGrantState {
  if (typeof localStorage === "undefined") return memoryState;
  const raw = localStorage.getItem(LOCAL_POWER_POINT_STATE_STORAGE_KEY);
  if (!raw) {
    memoryState = emptyState();
    return memoryState;
  }
  memoryState = reviveState(JSON.parse(raw));
  return memoryState;
}

export function tryReadLocalPowerPointGrantState(): LocalPowerPointGrantState | null {
  try {
    return readLocalPowerPointGrantState();
  } catch {
    return null;
  }
}

export function writeLocalPowerPointGrantState(
  state: LocalPowerPointGrantState,
): void {
  const validated = reviveState(state);
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(
      LOCAL_POWER_POINT_STATE_STORAGE_KEY,
      JSON.stringify(validated),
    );
  }
  memoryState = validated;
}

export function getLocalPowerPointBalance(
  state: LocalPowerPointGrantState,
  userId: string,
  characterId: string,
): number | undefined {
  const key = campaignPowerPointRecipientKey(userId, characterId);
  const stored = state.balances.find(
    (item) =>
      campaignPowerPointRecipientKey(item.userId, item.characterId) === key,
  );
  if (stored) return stored.balance;
  const total = state.grants.reduce((balance, grant) => {
    const recipient = grant.recipients.find(
      (item) => item.userId === userId && item.characterId === characterId,
    );
    return recipient ? Math.max(balance, recipient.balanceAfter) : balance;
  }, 0);
  return total > 0 ? total : undefined;
}
