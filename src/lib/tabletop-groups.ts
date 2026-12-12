import type { TabletopLayerObject } from "@/modules/encounter-state/domain/tabletop-layer-order";

export const maxTabletopGroups = 40;
export const maxTabletopGroupMembers = 24;
export const tabletopGroupCellFeet = 5;

export type GroupMember = TabletopLayerObject;
export type GroupMemberStamp = GroupMember & { revision: number };
export type TabletopGroup = { id: string; members: readonly GroupMember[] };
export type TabletopGroupManifest = { groups: readonly TabletopGroup[] };
export type TabletopGroupSnapshot = TabletopGroupManifest & { version: number };
export type GroupOffset = { columns: number; rows: number };
type Expected = { expectedVersion: number };
export type TabletopGroupCommand = Expected & (
  | { type: "group"; members: readonly GroupMemberStamp[] }
  | { type: "move-group"; id: string; members: readonly GroupMemberStamp[]; offset: GroupOffset }
  | { type: "ungroup"; id: string }
);

export const groupMemberKey = ({ kind, id }: GroupMember) => kind + ":" + id;

export function isGroupArtKind(kind: GroupMember["kind"]): boolean {
  return kind === "image" || kind === "stroke" || kind === "text";
}

function nonnegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value < Number.MAX_SAFE_INTEGER;
}

function groupId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(value);
}

function parseMember(value: unknown): GroupMember | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const { kind, id } = value as Partial<GroupMember>;
  if (typeof id !== "string" || !id.length || id.length > 256 || id !== id.trim() ||
      Array.from(id).some((character) => character.charCodeAt(0) < 32)) return;
  switch (kind) {
    case "participant": case "remote-vehicle": case "marker": case "image": case "stroke": case "text":
      return { kind, id };
  }
}

function parseMembers(value: unknown): GroupMemberStamp[] | undefined {
  if (!Array.isArray(value) || value.length < 2 || value.length > maxTabletopGroupMembers) return;
  const result: GroupMemberStamp[] = [];
  const used = new Set<string>();
  for (const candidate of value) {
    const member = parseMember(candidate);
    if (!member || !nonnegativeInteger(candidate.revision)) return;
    const key = groupMemberKey(member);
    if (used.has(key)) return;
    used.add(key);
    result.push({ ...member, revision: candidate.revision });
  }
  return result;
}

export function parseTabletopGroupCommand(value: unknown): TabletopGroupCommand | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const { type, id, expectedVersion, members: input, offset } = value as Record<string, unknown>;
  if (!nonnegativeInteger(expectedVersion) || !expectedVersion) return;
  if (type === "ungroup") return groupId(id) ? { type, expectedVersion, id } : undefined;
  if (type !== "group" && type !== "move-group") return;
  const members = parseMembers(input);
  if (!members) return;
  if (type === "group") return { type, members, expectedVersion };
  if (!groupId(id) || !offset || typeof offset !== "object") return;
  const { columns, rows } = offset as Partial<GroupOffset>;
  if (typeof columns !== "number" || typeof rows !== "number" || !Number.isSafeInteger(columns) ||
      !Number.isSafeInteger(rows) || !Number.isSafeInteger(columns * tabletopGroupCellFeet) ||
      !Number.isSafeInteger(rows * tabletopGroupCellFeet) || (!columns && !rows)) return;
  return { type, members, expectedVersion, id, offset: { columns, rows } };
}

/** Omit the whole group if any member is no longer an eligible placed object. */
export function projectTabletopGroups(value: unknown, eligible: ReadonlySet<string>): TabletopGroup[] {
  if (!Array.isArray(value)) return [];
  const used = new Set<string>(), ids = new Set<string>();
  const groups: TabletopGroup[] = [];
  for (const candidate of value.slice(0, maxTabletopGroups)) {
    if (!candidate || !groupId(candidate.id) || ids.has(candidate.id) || !Array.isArray(candidate.members) ||
        candidate.members.length < 2 || candidate.members.length > maxTabletopGroupMembers) continue;
    const members = (candidate.members as unknown[]).map(parseMember);
    if (!members.every((member): member is GroupMember => !!member)) continue;
    const keys = members.map(groupMemberKey);
    if (new Set(keys).size !== keys.length || keys.some((key) => !eligible.has(key) || used.has(key))) continue;
    keys.forEach((key) => used.add(key));
    ids.add(candidate.id);
    groups.push({ id: candidate.id, members });
  }
  return groups;
}

export function sameGroupMembers(a: readonly GroupMember[], b: readonly GroupMember[]): boolean {
  if (a.length !== b.length) return false;
  const wanted = new Set(a.map(groupMemberKey));
  return b.every((item) => wanted.delete(groupMemberKey(item))) && wanted.size === 0;
}
