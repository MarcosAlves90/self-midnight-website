export const TABLES_PATH = "/dashboard/mesas";
export const TABLE_RESOURCES_PATH = `${TABLES_PATH}?recursos=1`;

type Query = Record<string, string | string[] | undefined>;

export function legacyTableDestination(query: Query, resources = false): string {
  const params = new URLSearchParams(resources ? { recursos: "1" } : undefined);
  for (const key of resources ? ["campaignId", "invite"] : ["mesa"]) {
    const value = query[key];
    if (typeof value === "string" && value) params.set(key, value);
  }
  const search = params.toString();
  return search ? `${TABLES_PATH}?${search}` : TABLES_PATH;
}
