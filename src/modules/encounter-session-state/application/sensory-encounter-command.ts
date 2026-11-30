import { isValidEncounterPosition } from "@/modules/encounter-state/domain/area-geometry";
import type { EncounterPosition } from "@/modules/encounter-state/domain/types";

type CommandFields = { actorId: string; powerId: string; expectedVersion: number };

export type SensoryEncounterCommand = CommandFields & (
  | { kind: "start-concealment" | "end-sensory-power" }
  | { kind: "set-remote-origin"; origin: EncounterPosition }
  | { kind: "communicate"; targetId: string; accepts: boolean; sharedLanguage: boolean;
      channel: "clear" | "blocked" | "unknown"; scale?: "regional" | "planetary" | "same-plane"; message: string }
  | { kind: "interpret"; languageDirection: "speaking" | "understanding" | "reading"; subjectHasLanguage: boolean }
  | { kind: "observe-sense"; targetId: string; observedSenseId: string; path: "clear" | "obscured" | "unknown" }
  | { kind: "read-mind"; targetId: string; observedSenseId: string; path: "clear" | "obscured" | "unknown"; useExtraEffort?: true }
  | { kind: "settle-mind-reading" | "maintain-mind-reading"; targetId: string }
  | { kind: "set-illusion"; volumeRank: number; shape: "static" | "active"; perceivedRegion: true }
  | { kind: "observe-illusion"; targetId: string; interacting: boolean; proof: boolean; informedById?: string }
);

const common = ["kind", "actorId", "powerId", "expectedVersion"];
const reserved = new Set([".", "..", "__proto__", "constructor", "prototype"]);
const identifier = (value: unknown): value is string => typeof value === "string" &&
  value.length > 0 && value.length <= 320 && value.trim() === value &&
  !/[\/\p{C}]/u.test(value) && !reserved.has(value);
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const shape = (value: Record<string, unknown>, required: readonly string[], optional: readonly string[] = []) =>
  [...common, ...required].every((key) => Object.hasOwn(value, key)) &&
  Object.keys(value).every((key) => common.includes(key) || required.includes(key) || optional.includes(key));
const context = (value: unknown): value is "clear" | "blocked" | "unknown" =>
  value === "clear" || value === "blocked" || value === "unknown";

/** No caller-supplied ranks, character owners, audiences, dice, or results. */
export function parseSensoryEncounterCommand(input: unknown): SensoryEncounterCommand {
  const invalid = () => new Error("Dados da ação sensorial inválidos.");
  if (!record(input) || !identifier(input.actorId) || !identifier(input.powerId) ||
      typeof input.expectedVersion !== "number" || !Number.isSafeInteger(input.expectedVersion) ||
      input.expectedVersion < 1 || input.expectedVersion >= Number.MAX_SAFE_INTEGER) throw invalid();

  const { actorId, powerId, expectedVersion, kind } = input;
  const base = { actorId, powerId, expectedVersion };
  switch (kind) {
    case "start-concealment":
    case "end-sensory-power":
      if (shape(input, [])) return { ...base, kind };
      break;
    case "set-remote-origin": {
      const point = input.origin;
      if (shape(input, ["origin"]) && record(point) && Object.keys(point).length === 2 &&
          Object.hasOwn(point, "x") && Object.hasOwn(point, "y") && isValidEncounterPosition(point))
        return { ...base, kind, origin: { x: point.x, y: point.y } };
      break;
    }
    case "communicate": {
      const { targetId, accepts, sharedLanguage, channel, scale, message } = input;
      if (shape(input, ["targetId", "accepts", "sharedLanguage", "channel", "message"], ["scale"]) &&
          identifier(targetId) && targetId !== actorId && typeof accepts === "boolean" &&
          typeof sharedLanguage === "boolean" && context(channel) &&
          (scale === undefined || scale === "regional" || scale === "planetary" || scale === "same-plane") &&
          typeof message === "string" && message.length <= 1000 && message.trim() &&
          !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(message))
        return { ...base, kind, targetId, accepts, sharedLanguage, channel, message: message.trim(),
          ...(scale === undefined ? {} : { scale }) };
      break;
    }
    case "interpret": {
      const { languageDirection, subjectHasLanguage } = input;
      if (shape(input, ["languageDirection", "subjectHasLanguage"]) && typeof subjectHasLanguage === "boolean" &&
          (languageDirection === "speaking" || languageDirection === "understanding" || languageDirection === "reading"))
        return { ...base, kind, languageDirection, subjectHasLanguage };
      break;
    }
    case "observe-sense": {
      const { targetId, observedSenseId, path } = input;
      if (shape(input, ["targetId", "observedSenseId", "path"]) && identifier(targetId) && targetId !== actorId &&
          identifier(observedSenseId) && (path === "clear" || path === "obscured" || path === "unknown"))
        return { ...base, kind, targetId, observedSenseId, path };
      break;
    }
    case "read-mind": {
      const { targetId, observedSenseId, path, useExtraEffort } = input;
      if (shape(input, ["targetId", "observedSenseId", "path"], ["useExtraEffort"]) &&
          (useExtraEffort === undefined || useExtraEffort === true) && identifier(targetId) && targetId !== actorId &&
          identifier(observedSenseId) && (path === "clear" || path === "obscured" || path === "unknown"))
        return { ...base, kind, targetId, observedSenseId, path, ...(useExtraEffort ? { useExtraEffort: true } : {}) };
      break;
    }
    case "settle-mind-reading":
    case "maintain-mind-reading":
      if (shape(input, ["targetId"]) && identifier(input.targetId) && input.targetId !== actorId)
        return { ...base, kind, targetId: input.targetId };
      break;
    case "set-illusion": {
      const { volumeRank, shape: illusionShape, perceivedRegion } = input;
      if (shape(input, ["volumeRank", "shape", "perceivedRegion"]) && typeof volumeRank === "number" &&
          Number.isSafeInteger(volumeRank) && (illusionShape === "static" || illusionShape === "active") && perceivedRegion === true)
        return { ...base, kind, volumeRank, shape: illusionShape, perceivedRegion };
      break;
    }
    case "observe-illusion": {
      const { targetId, interacting, proof, informedById } = input;
      if (shape(input, ["targetId", "interacting", "proof"], ["informedById"]) &&
          identifier(targetId) && targetId !== actorId && typeof interacting === "boolean" && typeof proof === "boolean" &&
          (informedById === undefined || identifier(informedById) && informedById !== targetId))
        return { ...base, kind, targetId, interacting, proof, ...(informedById === undefined ? {} : { informedById }) };
      break;
    }
  }
  throw invalid();
}
