import type { TemperatureIntensity } from "./environment-hazard-rules";

export type EnvironmentHazardProfile =
  | { kind: "fall"; distanceRank: number }
  | { kind: "temperature"; direction: "heat" | "cold"; intensity: TemperatureIntensity }
  | { kind: "suffocation" }
  | { kind: "poison-damage"; rank: number };

interface CommandIdentity {
  operationId: string;
  expectedVersion: number;
}
export type EnvironmentHazardCommand = CommandIdentity & (
  | { action: "start"; sourceId: string; participantId: string; profile: EnvironmentHazardProfile; immunityReason?: string }
  | { action: "start-grab-suffocation"; holderId: string }
  | { action: "resolve"; exposureId: string; elapsedSeconds?: number; useSecondChance?: true }
  | { action: "end"; exposureId: string }
);

const identifier = (input: unknown): input is string =>
  typeof input === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(input);
// Roster keys include the separator and URI-encoded user/sheet segments.
const participantIdentifier = (input: unknown): input is string =>
  typeof input === "string" && /^[A-Za-z0-9][A-Za-z0-9_:%!'.()~*-]{0,767}$/.test(input);
const integer = (input: unknown, minimum: number, maximum: number): input is number =>
  typeof input === "number" && Number.isSafeInteger(input) && input >= minimum && input <= maximum;
function hasFields(input: Record<string, unknown>, ...fields: string[]): boolean {
  return fields.length === Object.keys(input).length && fields.every((key) => Object.hasOwn(input, key));
}
function objectRecord(input: unknown): input is Record<string, unknown> {
  return !!input && typeof input === "object" && !Array.isArray(input);
}

function parseProfile(input: unknown): EnvironmentHazardProfile {
  if (objectRecord(input)) {
    if (input.kind === "fall" && hasFields(input, "kind", "distanceRank") &&
      integer(input.distanceRank, -100, 100)) {
      return { kind: "fall", distanceRank: input.distanceRank };
    }
    if (input.kind === "poison-damage" && hasFields(input, "kind", "rank") && integer(input.rank, 1, 100))
      return { kind: "poison-damage", rank: input.rank };
    if (input.kind === "suffocation" && hasFields(input, "kind")) return { kind: "suffocation" };
    if (input.kind === "temperature" && hasFields(input, "kind", "direction", "intensity") &&
      (input.direction === "heat" || input.direction === "cold") &&
      (input.intensity === "uncomfortable" || input.intensity === "intense" || input.intensity === "extreme")) {
      return { kind: "temperature", direction: input.direction, intensity: input.intensity };
    }
  }
  throw new Error("Perfil ambiental incompleto ou não suportado.");
}

/** Only accept GM inputs; difficulty, dice, result and applied conditions are output, never request. */
export function parseEnvironmentHazardCommand(input: unknown): EnvironmentHazardCommand {
  if (!objectRecord(input) || !identifier(input.operationId) ||
    !integer(input.expectedVersion, 1, Number.MAX_SAFE_INTEGER - 1)) {
    throw new Error("Identificador ou versão do perigo ambiental inválida.");
  }
  const snapshot = { operationId: input.operationId, expectedVersion: input.expectedVersion };
  const common = ["action", "operationId", "expectedVersion"];
  if (input.action === "start" && identifier(input.sourceId) && participantIdentifier(input.participantId)) {
    const startFields = [...common, "sourceId", "participantId", "profile"];
    const immune = hasFields(input, ...startFields, "immunityReason") &&
      typeof input.immunityReason === "string" &&
      input.immunityReason.trim().length > 0 && input.immunityReason.length <= 280
      ? input.immunityReason.trim() : undefined;
    if (hasFields(input, ...startFields) || immune !== undefined)
      return { ...snapshot, action: "start", sourceId: input.sourceId, participantId: input.participantId,
        profile: parseProfile(input.profile), ...(immune !== undefined ? { immunityReason: immune } : {}) };
  }
  if (input.action === "start-grab-suffocation" &&
    hasFields(input, ...common, "holderId") &&
    participantIdentifier(input.holderId)) {
    return { ...snapshot, action: "start-grab-suffocation", holderId: input.holderId };
  }
  if (input.action === "end" && hasFields(input, ...common, "exposureId") && identifier(input.exposureId)) {
    return { ...snapshot, action: "end", exposureId: input.exposureId };
  }
  if (input.action === "resolve" && identifier(input.exposureId)) {
    const fields = [...common, "exposureId"];
    const timed = Object.hasOwn(input, "elapsedSeconds");
    const reroll = Object.hasOwn(input, "useSecondChance");
    if (timed) fields.push("elapsedSeconds");
    if (reroll) fields.push("useSecondChance");
    const { elapsedSeconds } = input;
    if (hasFields(input, ...fields) && (!timed || integer(elapsedSeconds, 0, 31_536_000)) &&
      (!reroll || input.useSecondChance === true))
      return { ...snapshot, action: "resolve", exposureId: input.exposureId,
        ...(typeof elapsedSeconds === "number" ? { elapsedSeconds } : {}),
        ...(reroll ? { useSecondChance: true } : {}) };
  }
  throw new Error("Comando do perigo ambiental incompleto ou inválido.");
}
