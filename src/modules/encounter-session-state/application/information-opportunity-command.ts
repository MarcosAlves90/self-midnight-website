import type { InformationOpportunity, InformationOpportunityResult } from "./resolve-information-opportunity";

export type InformationSubject =
  | { kind: "participant"; participantId: string }
  | { kind: "group" | "organization"; canonicalName: string };
export type InformationCommand = {
  participantId: string;
  expectedVersion: number;
  subject: InformationSubject;
  opportunity: InformationOpportunity;
};
export type InformationResponse = { result: InformationOpportunityResult; encounterVersion: number };

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const exact = (item: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(item).length === keys.length && keys.every((key) => Object.hasOwn(item, key));
const numeric = (value: unknown, low: number, high: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= low && value <= high;
const participant = (value: unknown): value is string =>
  typeof value === "string" && value.trim() === value && value.length > 0 && value.length <= 768 &&
  !/[\/\p{C}]/u.test(value) && !["__proto__", "constructor", "prototype"].includes(value);
export const normalizeInformationSubject = (value: string) =>
  value.normalize("NFKD").replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");

function parseSubject(value: unknown): InformationSubject {
  if (record(value) && value.kind === "participant" && exact(value, ["kind", "participantId"]) && participant(value.participantId))
    return { kind: "participant", participantId: value.participantId };
  if (record(value) && (value.kind === "group" || value.kind === "organization") &&
      exact(value, ["kind", "canonicalName"]) && typeof value.canonicalName === "string" &&
      value.canonicalName.trim().length >= 3 && value.canonicalName.length <= 96 && !/\p{C}/u.test(value.canonicalName))
    {
      const canonicalName = normalizeInformationSubject(value.canonicalName);
      if (canonicalName.length >= 3 && canonicalName.length <= 96 && /\p{L}/u.test(canonicalName))
        return { kind: value.kind, canonicalName };
    }
  throw new Error("Selecione pessoa, grupo ou organização já conhecido pelo mestre.");
}

function parseOpportunity(value: unknown): InformationOpportunity {
  const common = ["method", "sceneConfirmed", "difficulty"];
  if (!record(value) || value.sceneConfirmed !== true || !numeric(value.difficulty, 10, 100))
    throw new Error("Confirme o contexto e uma CD entre 10 e 100.");
  const { method, difficulty } = value;
  if (method === "contacts" || method === "investigate") {
    if (!exact(value, [...common, "elapsedSeconds", "networkAccess"]) || value.networkAccess !== true ||
        !numeric(value.elapsedSeconds, 0, 31_536_000))
      throw new Error("Confirme o tempo e o meio de consulta.");
    return { method, difficulty, sceneConfirmed: true, networkAccess: true, elapsedSeconds: value.elapsedSeconds };
  }
  if (method === "well-informed" && (value.skill === "INVESTIGACAO" || value.skill === "PERSUASAO")) {
    const fields = [...common, "skill"];
    const repeats = Object.hasOwn(value, "significantTimePassed");
    if (repeats) fields.push("significantTimePassed");
    if (exact(value, fields) && (!repeats || value.significantTimePassed === true))
      return {
        method, difficulty, sceneConfirmed: true, skill: value.skill,
        ...(repeats ? { significantTimePassed: true } : {}),
      };
  }
  throw new Error("Método de investigação inválido.");
}

export function parseInformationCommand(value: unknown): InformationCommand {
  if (!record(value) || !exact(value, ["participantId", "expectedVersion", "subject", "opportunity"]) ||
      !participant(value.participantId) || !numeric(value.expectedVersion, 1, Number.MAX_SAFE_INTEGER - 1))
    throw new Error("Dados da oportunidade de investigação inválidos.");
  return { participantId: value.participantId, expectedVersion: value.expectedVersion,
    subject: parseSubject(value.subject), opportunity: parseOpportunity(value.opportunity) };
}
