export type StandaloneAdventureCommand =
  | { action: "start"; adventureId: string; expectedVersion: number; seriesPowerLevel: number }
  | { action: "activate-map"; adventureId: string; revision: number; expectedVersion: number; expectedPreviousVersion: number }
  | { action: "advance-round" | "end"; adventureId: string; revision: number; expectedVersion: number }
  | { action: "prepare-check"; adventureId: string; revision: number; expectedVersion: number;
      id: string; participantId: string; skillId: string; difficulty: number }
  | { action: "roll-check" | "keep" | "luck" | "cancel-check"; adventureId: string; revision: number; expectedVersion: number; id: string };

const rollShape = ["action", "adventureId", "revision", "expectedVersion", "id"] as const;
const shapes = {
  "prepare-check": [...rollShape, "participantId", "skillId", "difficulty"],
  "roll-check": rollShape,
  "cancel-check": rollShape,
  keep: rollShape,
  luck: rollShape,
  start: ["action", "adventureId", "expectedVersion", "seriesPowerLevel"],
  "activate-map": ["action", "adventureId", "revision", "expectedVersion", "expectedPreviousVersion"],
  "advance-round": ["action", "adventureId", "revision", "expectedVersion"],
  end: ["action", "adventureId", "revision", "expectedVersion"],
} as const;

const legacyParticipantId = /^[a-zA-Z0-9_-]{1,200}$/;
// Mirrors encodeURIComponent segments produced by createCharacterEncounterParticipantId.
const linkedParticipantId = /^character:(?:[a-zA-Z0-9_.!~*'()-]|%[0-9A-Fa-f]{2})+:(?:[a-zA-Z0-9_.!~*'()-]|%[0-9A-Fa-f]{2})+$/;

function parseParticipantId(value: unknown): string {
  if (typeof value !== "string" || value.length > 8192 || value !== value.trim() ||
      value === "__proto__" || value === "constructor" ||
      (!legacyParticipantId.test(value) && !linkedParticipantId.test(value))) {
    throw new Error("Identificador do participante inválido.");
  }
  // An opaque map key, never decoded or used as a Firestore document path.
  return value;
}

export function parseStandaloneAdventureCommand(value: unknown): StandaloneAdventureCommand {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("Comando de aventura inválido.");
  const row = value as Record<string, unknown>;
  if (typeof row.action !== "string" || !Object.hasOwn(shapes, row.action))
    throw new Error("Ação da aventura inválida.");
  const action = row.action as keyof typeof shapes;
  const keys: readonly string[] = shapes[action];
  if (Object.keys(row).length !== keys.length || Object.keys(row).some((key) => !keys.includes(key)))
    throw new Error("O comando contém campos inválidos.");
  const number = (key: string, maximum = Number.MAX_SAFE_INTEGER, minimum = 1) => {
    const value = row[key];
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum || value > maximum)
      throw new Error("Versão ou valor da aventura inválido.");
    return value;
  };
  const adventureId = row.adventureId;
  if (typeof adventureId !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(adventureId))
    throw new Error("Identificador da aventura inválido.");
  const expectedVersion = number("expectedVersion");
  if (action === "start") return { action, adventureId, expectedVersion, seriesPowerLevel: number("seriesPowerLevel", 50) };
  const revision = number("revision");
  if (action === "activate-map") return { action, adventureId, revision, expectedVersion, expectedPreviousVersion: number("expectedPreviousVersion") };
  if (action === "advance-round" || action === "end") return { action, adventureId, revision, expectedVersion };
  const shortId = (key: string) => {
    const value = row[key];
    if (typeof value !== "string" || !/^[a-zA-Z0-9_-]{1,200}$/.test(value))
      throw new Error("Identificador do teste inválido.");
    return value;
  };
  const id = shortId("id");
  if (action === "prepare-check") return { action, adventureId, revision, expectedVersion, id,
    participantId: parseParticipantId(row.participantId), skillId: shortId("skillId"), difficulty: number("difficulty", 100, 0) };
  return { action, adventureId, revision, expectedVersion, id };
}
