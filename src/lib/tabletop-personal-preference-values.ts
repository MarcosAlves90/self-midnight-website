export type TabletopPersonalPreferences = { showObjectActionButtons: boolean };

export const defaultTabletopPersonalPreferences: Readonly<TabletopPersonalPreferences> = {
  showObjectActionButtons: false,
};

export function parseTabletopPersonalPreferences(value: unknown): TabletopPersonalPreferences | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const data = value as Record<string, unknown>;
  if (Object.keys(data).length !== 1 || !Object.hasOwn(data, "showObjectActionButtons") ||
      typeof data.showObjectActionButtons !== "boolean") return;
  return { showObjectActionButtons: data.showObjectActionButtons };
}
