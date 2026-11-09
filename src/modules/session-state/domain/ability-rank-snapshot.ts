export type AbilityId =
  | "FOR"
  | "VIG"
  | "AGI"
  | "DES"
  | "LUT"
  | "INT"
  | "PRO"
  | "PRE";

export const ABILITY_IDS = [
  "FOR",
  "VIG",
  "AGI",
  "DES",
  "LUT",
  "INT",
  "PRO",
  "PRE",
] as const satisfies readonly AbilityId[];

export type BaseAbilityRankSnapshot = Readonly<Record<AbilityId, number>>;

export interface AbilityRankSnapshotEntry {
  id: string;
  value: number;
}

const ABILITY_ID_BY_TRAIT_ID: Readonly<Record<string, AbilityId>> = {
  for: "FOR",
  forca: "FOR",
  str: "FOR",
  strength: "FOR",
  vig: "VIG",
  vigor: "VIG",
  sta: "VIG",
  stamina: "VIG",
  agi: "AGI",
  agilidade: "AGI",
  agility: "AGI",
  des: "DES",
  dex: "DES",
  destreza: "DES",
  dexterity: "DES",
  lut: "LUT",
  luta: "LUT",
  fgt: "LUT",
  fighting: "LUT",
  int: "INT",
  intelecto: "INT",
  intellect: "INT",
  pro: "PRO",
  prontidao: "PRO",
  awe: "PRO",
  awareness: "PRO",
  pre: "PRE",
  presenca: "PRE",
  presence: "PRE",
};

function normalizeTraitId(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function getAbilityIdFromTraitId(
  traitId: unknown,
): AbilityId | undefined {
  if (typeof traitId !== "string") return undefined;
  return ABILITY_ID_BY_TRAIT_ID[normalizeTraitId(traitId)];
}

function isKnownAbilityId(value: string): value is AbilityId {
  return ABILITY_IDS.includes(value as AbilityId);
}

function assertValidRank(value: unknown): asserts value is number {
  if (!Number.isInteger(value)) {
    throw new Error("base ability rank must be an integer");
  }
  const num = value as number;
  if (num < -5 || num > 20) {
    throw new Error("base ability rank must be between -5 and 20");
  }
}

function cloneValidatedSnapshot(
  snapshot: BaseAbilityRankSnapshot,
): BaseAbilityRankSnapshot {
  if (
    typeof snapshot !== "object" ||
    snapshot === null ||
    Array.isArray(snapshot)
  ) {
    throw new Error("base ability ranks must be an object");
  }

  const keys = Object.keys(snapshot);
  if (keys.length !== ABILITY_IDS.length) {
    throw new Error("base ability ranks must contain exactly eight abilities");
  }

  for (const abilityId of ABILITY_IDS) {
    if (!Object.prototype.hasOwnProperty.call(snapshot, abilityId)) {
      throw new Error(
        "base ability ranks must contain exactly eight abilities",
      );
    }
    assertValidRank(snapshot[abilityId]);
  }

  if (keys.some((key) => !isKnownAbilityId(key))) {
    throw new Error("base ability ranks contain an unknown ability");
  }

  return Object.fromEntries(
    ABILITY_IDS.map((abilityId) => [abilityId, snapshot[abilityId]]),
  ) as BaseAbilityRankSnapshot;
}

export function createBaseAbilityRankSnapshot(
  entries: readonly AbilityRankSnapshotEntry[],
): BaseAbilityRankSnapshot {
  if (!Array.isArray(entries)) {
    throw new Error("base ability rank entries must be a list");
  }
  if (entries.length !== ABILITY_IDS.length) {
    throw new Error("base ability ranks must contain exactly eight abilities");
  }

  const snapshot: Partial<Record<AbilityId, number>> = {};
  for (const entry of entries) {
    if (
      typeof entry !== "object" ||
      entry === null ||
      typeof entry.id !== "string" ||
      entry.id.trim() === ""
    ) {
      throw new Error("base ability rank entry must have a valid id");
    }
    const abilityId = entry.id;
    if (!isKnownAbilityId(abilityId)) {
      throw new Error("base ability ranks contain an unknown ability");
    }
    if (Object.prototype.hasOwnProperty.call(snapshot, abilityId)) {
      throw new Error("base ability ranks must not contain duplicates");
    }
    assertValidRank(entry.value);
    snapshot[abilityId] = entry.value;
  }

  return cloneValidatedSnapshot(snapshot as BaseAbilityRankSnapshot);
}

export function cloneBaseAbilityRankSnapshot(
  snapshot: BaseAbilityRankSnapshot | undefined,
): BaseAbilityRankSnapshot | undefined {
  return snapshot === undefined ? undefined : cloneValidatedSnapshot(snapshot);
}

export function areBaseAbilityRankSnapshotsEqual(
  first: BaseAbilityRankSnapshot | undefined,
  second: BaseAbilityRankSnapshot | undefined,
): boolean {
  if (first === undefined || second === undefined) {
    return first === second;
  }

  return ABILITY_IDS.every(
    (abilityId) => first[abilityId] === second[abilityId],
  );
}
