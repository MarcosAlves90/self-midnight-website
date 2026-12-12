export interface InitiativeModifierInput {
  agility: number;
  improvedInitiativeRanks: number;
  powerModifier?: number;
}

export interface InitiativeTieBreak {
  dodge: number;
  agility: number;
  awareness: number;
  rolls: readonly number[];
}

export interface InitiativeProfile extends InitiativeModifierInput {
  id: string;
  dodge: number;
  awareness: number;
}

export interface InitiativeResolvedParticipant {
  id: string;
  roll: number;
  modifier: number;
  initiative: number;
  initiativeTieBreak: InitiativeTieBreak;
}

export interface InitiativeOrderedParticipant {
  id: string;
  initiative: number;
  initiativeTieBreak?: InitiativeTieBreak;
  tiebreaker?: number;
  seizeInitiativeUsed?: boolean;
}

export interface InitiativeStartParticipant extends InitiativeOrderedParticipant {
  initiativeProfile?: InitiativeProfile;
  initiativeCheckSkipped?: boolean;
}

export type ResolvedInitiativeDice = { participantId: string; faces: readonly number[] };

export interface InitiativeStartResolution {
  participants: InitiativeStartParticipant[];
  initiativeOrder: string[];
}

export type InitiativeRoller = () => number;

const MAX_TIE_ROUNDS = 100;

function assertInteger(
  value: unknown,
  message: string,
): asserts value is number {
  if (!Number.isInteger(value) || !Number.isFinite(value)) {
    throw new Error(message);
  }
}

function assertNonNegativeInteger(
  value: unknown,
  message: string,
): asserts value is number {
  assertInteger(value, message);
  if (value < 0) throw new Error(message);
}

function assertD20(value: unknown): asserts value is number {
  assertInteger(value, "initiative d20 roll must be an integer from 1 to 20");
  if (value < 1 || value > 20) {
    throw new Error("initiative d20 roll must be an integer from 1 to 20");
  }
}

export function validateInitiativeTieBreak(tieBreak: InitiativeTieBreak): void {
  if (typeof tieBreak !== "object" || tieBreak === null) {
    throw new Error("initiative tie-break must be an object");
  }
  assertInteger(tieBreak.dodge, "initiative Dodge must be a finite integer");
  assertInteger(
    tieBreak.agility,
    "initiative Agility must be a finite integer",
  );
  assertInteger(
    tieBreak.awareness,
    "initiative Awareness must be a finite integer",
  );
  if (!Array.isArray(tieBreak.rolls)) {
    throw new Error("initiative tie-break rolls must be a list");
  }
  tieBreak.rolls.forEach(assertD20);
}

export function calculateInitiativeModifier(
  input: InitiativeModifierInput,
): number {
  if (typeof input !== "object" || input === null) {
    throw new Error("initiative modifier input must be an object");
  }
  assertInteger(input.agility, "initiative Agility must be a finite integer");
  assertNonNegativeInteger(
    input.improvedInitiativeRanks,
    "Improved Initiative ranks must be a non-negative integer",
  );
  const powerModifier = input.powerModifier ?? 0;
  assertInteger(
    powerModifier,
    "initiative power modifier must be a finite integer",
  );
  return input.agility + input.improvedInitiativeRanks * 4 + powerModifier;
}

export function validateInitiativeProfile(profile: InitiativeProfile): void {
  if (typeof profile !== "object" || profile === null) {
    throw new Error("initiative profile must be an object");
  }
  if (typeof profile.id !== "string" || profile.id.trim() === "") {
    throw new Error("initiative participant id must be a non-empty string");
  }
  assertInteger(profile.dodge, "initiative Dodge must be a finite integer");
  assertInteger(
    profile.awareness,
    "initiative Awareness must be a finite integer",
  );
  calculateInitiativeModifier(profile);
}

export function resolveInitiativeCheck(
  profile: InitiativeProfile,
  roller: InitiativeRoller,
): InitiativeResolvedParticipant {
  validateInitiativeProfile(profile);
  if (typeof roller !== "function") {
    throw new Error("initiative roller must be a function");
  }
  const modifier = calculateInitiativeModifier(profile);
  const roll = roller();
  assertD20(roll);

  return {
    id: profile.id,
    roll,
    modifier,
    initiative: roll + modifier,
    initiativeTieBreak: {
      dodge: profile.dodge,
      agility: profile.agility,
      awareness: profile.awareness,
      rolls: [],
    },
  };
}

function compareDescending(left: number, right: number): number {
  return right - left;
}

function compareStructuredTieBreak(
  left: InitiativeTieBreak,
  right: InitiativeTieBreak,
): number {
  validateInitiativeTieBreak(left);
  validateInitiativeTieBreak(right);

  const staticComparisons = [
    compareDescending(left.dodge, right.dodge),
    compareDescending(left.agility, right.agility),
    compareDescending(left.awareness, right.awareness),
  ];
  for (const comparison of staticComparisons) {
    if (comparison !== 0) return comparison;
  }

  const rollCount = Math.max(left.rolls.length, right.rolls.length);
  for (let index = 0; index < rollCount; index += 1) {
    const leftRoll = left.rolls[index] ?? 0;
    const rightRoll = right.rolls[index] ?? 0;
    const comparison = compareDescending(leftRoll, rightRoll);
    if (comparison !== 0) return comparison;
  }
  return 0;
}

export function compareInitiativeParticipants(
  left: InitiativeOrderedParticipant,
  right: InitiativeOrderedParticipant,
): number {
  if (
    left.seizeInitiativeUsed !== undefined &&
    typeof left.seizeInitiativeUsed !== "boolean"
  ) {
    throw new Error("Seize Initiative election must be a boolean");
  }
  if (
    right.seizeInitiativeUsed !== undefined &&
    typeof right.seizeInitiativeUsed !== "boolean"
  ) {
    throw new Error("Seize Initiative election must be a boolean");
  }
  const leftUsedSeizeInitiative = left.seizeInitiativeUsed === true;
  const rightUsedSeizeInitiative = right.seizeInitiativeUsed === true;
  if (leftUsedSeizeInitiative !== rightUsedSeizeInitiative) {
    return leftUsedSeizeInitiative ? -1 : 1;
  }

  assertInteger(
    left.initiative,
    "participant initiative must be a finite integer",
  );
  assertInteger(
    right.initiative,
    "participant initiative must be a finite integer",
  );

  if (left.initiative !== right.initiative) {
    return compareDescending(left.initiative, right.initiative);
  }

  if (left.initiativeTieBreak && right.initiativeTieBreak) {
    const comparison = compareStructuredTieBreak(
      left.initiativeTieBreak,
      right.initiativeTieBreak,
    );
    if (comparison !== 0) return comparison;
  } else {
    const leftTiebreaker = left.tiebreaker ?? 0;
    const rightTiebreaker = right.tiebreaker ?? 0;
    assertInteger(
      leftTiebreaker,
      "participant tiebreaker must be a finite integer",
    );
    assertInteger(
      rightTiebreaker,
      "participant tiebreaker must be a finite integer",
    );
    if (leftTiebreaker !== rightTiebreaker) {
      return compareDescending(leftTiebreaker, rightTiebreaker);
    }
  }

  if (left.id < right.id) return -1;
  if (left.id > right.id) return 1;
  return 0;
}

function staticTieKey(entry: InitiativeResolvedParticipant): string {
  const tieBreak = entry.initiativeTieBreak;
  return JSON.stringify([
    entry.initiative,
    tieBreak.dodge,
    tieBreak.agility,
    tieBreak.awareness,
  ]);
}

function cloneEntry(
  entry: InitiativeResolvedParticipant,
): InitiativeResolvedParticipant {
  return {
    ...entry,
    initiativeTieBreak: {
      ...entry.initiativeTieBreak,
      rolls: [...entry.initiativeTieBreak.rolls],
    },
  };
}

export function resolveInitiativeTies(
  entries: readonly InitiativeResolvedParticipant[],
  roller: InitiativeRoller,
): InitiativeResolvedParticipant[] {
  if (!Array.isArray(entries)) {
    throw new Error("initiative entries must be a list");
  }
  if (typeof roller !== "function") {
    throw new Error("initiative roller must be a function");
  }

  const resolved = entries.map(cloneEntry);
  const initialGroups = new Map<string, InitiativeResolvedParticipant[]>();
  for (const entry of resolved) {
    validateInitiativeTieBreak(entry.initiativeTieBreak);
    const key = staticTieKey(entry);
    const group = initialGroups.get(key) ?? [];
    group.push(entry);
    initialGroups.set(key, group);
  }

  let tiedGroups = [...initialGroups.values()].filter(
    (group) => group.length > 1,
  );

  for (let round = 0; tiedGroups.length > 0; round += 1) {
    if (round >= MAX_TIE_ROUNDS) {
      throw new Error("initiative tie could not be resolved after 100 rerolls");
    }

    const nextGroups: InitiativeResolvedParticipant[][] = [];
    for (const group of tiedGroups) {
      const byRoll = new Map<number, InitiativeResolvedParticipant[]>();
      for (const entry of group) {
        const roll = roller();
        assertD20(roll);
        entry.initiativeTieBreak = {
          ...entry.initiativeTieBreak,
          rolls: [...entry.initiativeTieBreak.rolls, roll],
        };
        const sameRoll = byRoll.get(roll) ?? [];
        sameRoll.push(entry);
        byRoll.set(roll, sameRoll);
      }
      nextGroups.push(
        ...[...byRoll.values()].filter((sameRoll) => sameRoll.length > 1),
      );
    }
    tiedGroups = nextGroups;
  }

  return resolved;
}

export function startEncounterWithInitiative(
  participants: readonly InitiativeStartParticipant[],
  roller: InitiativeRoller,
  observeRolls?: (roll: ResolvedInitiativeDice) => void,
): InitiativeStartResolution {
  if (!Array.isArray(participants)) {
    throw new Error("initiative participants must be a list");
  }
  if (typeof roller !== "function") {
    throw new Error("initiative roller must be a function");
  }

  const ids = new Set<string>();
  const copied = participants.map((participant) => {
    if (typeof participant !== "object" || participant === null) {
      throw new Error("initiative participant must be an object");
    }
    if (typeof participant.id !== "string" || participant.id.trim() === "") {
      throw new Error("initiative participant id must be a non-empty string");
    }
    if (ids.has(participant.id)) {
      throw new Error("initiative participant ids must be unique");
    }
    ids.add(participant.id);
    assertInteger(
      participant.initiative,
      "participant initiative must be a finite integer",
    );
    if (
      participant.seizeInitiativeUsed !== undefined &&
      typeof participant.seizeInitiativeUsed !== "boolean"
    ) {
      throw new Error("Seize Initiative election must be a boolean");
    }
    if (
      participant.initiativeProfile !== undefined &&
      participant.initiativeProfile.id !== participant.id
    ) {
      throw new Error("initiative profile id must match participant id");
    }
    if (
      participant.seizeInitiativeUsed === true &&
      participant.initiativeProfile === undefined
    ) {
      throw new Error("Seize Initiative requires an initiative profile");
    }
    return { ...participant };
  });

  const elected = copied.filter(
    (participant) => participant.seizeInitiativeUsed === true,
  );
  const automaticFirstId = elected.length === 1 ? elected[0].id : undefined;
  const groups =
    elected.length > 1
      ? [
          copied.filter((participant) => participant.seizeInitiativeUsed),
          copied.filter((participant) => !participant.seizeInitiativeUsed),
        ]
      : [copied.filter((participant) => participant.id !== automaticFirstId)];

  const resolvedById = new Map<string, InitiativeResolvedParticipant>();
  for (const group of groups) {
    const checked = group.flatMap((participant) => {
      if (participant.initiativeProfile === undefined) return [];
      return [resolveInitiativeCheck(participant.initiativeProfile, roller)];
    });
    for (const resolved of resolveInitiativeTies(checked, roller)) {
      resolvedById.set(resolved.id, resolved);
      observeRolls?.({ participantId: resolved.id, faces: [resolved.roll, ...resolved.initiativeTieBreak.rolls] });
    }
  }

  const resolvedParticipants = copied.map((participant) => {
    if (participant.id === automaticFirstId) {
      const profile = participant.initiativeProfile!;
      return {
        ...participant,
        initiativeCheckSkipped: true,
        initiativeTieBreak: {
          dodge: profile.dodge,
          agility: profile.agility,
          awareness: profile.awareness,
          rolls: [],
        },
      };
    }
    const resolved = resolvedById.get(participant.id);
    if (resolved === undefined) {
      return participant;
    }
    return {
      ...participant,
      initiative: resolved.initiative,
      initiativeTieBreak: resolved.initiativeTieBreak,
      initiativeCheckSkipped: false,
    };
  });
  const initiativeOrder = [...resolvedParticipants]
    .sort(compareInitiativeParticipants)
    .map((participant) => participant.id);

  return { participants: resolvedParticipants, initiativeOrder };
}
