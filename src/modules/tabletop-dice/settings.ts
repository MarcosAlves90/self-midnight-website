export type DiceSettingsCommand =
  | { type: "viewer" | "own-sharing"; enabled: boolean }
  | { type: "eligibility"; userId: string; enabled: boolean };

export function parseDiceSettingsCommand(value: unknown): DiceSettingsCommand | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const input = value as Record<string, unknown>;
  const { type, enabled, userId } = input;
  if (typeof enabled !== "boolean") return;
  if ((type === "viewer" || type === "own-sharing") && Object.keys(input).length === 2)
    return { type, enabled };
  if (type === "eligibility" && Object.keys(input).length === 3 && typeof userId === "string")
    return { type, enabled, userId };
}

export type TableDiceSettings = {
  viewerEnabled: boolean;
  eligible: boolean;
  ownSharing: boolean;
  canManage: boolean;
  participants?: { userId: string; displayName: string; eligible: boolean }[];
};
