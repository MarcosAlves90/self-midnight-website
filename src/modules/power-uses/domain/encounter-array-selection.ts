import type { CharacterDocument } from "@/lib/types/character";
import type { EncounterState } from "@/modules/encounter-state/domain/types";
import type { SessionState } from "@/modules/session-state";
import {
  allocateDynamicArray, listDynamicArrays, parseDynamicAllocation, selectMixedArrayMember, type DynamicAllocationInput,
} from "./dynamic-alternate-effects";
import { listStaticArrayOptions, selectStaticArray } from "./static-alternate-effects";

export interface StaticArraySelectionInput {
  mode: "static";
  arrayId: string;
  memberId: string;
  encounterVersion: number;
}

export type EncounterArrayInput = DynamicAllocationInput | StaticArraySelectionInput;

export function parseEncounterArrayInput(value: unknown): EncounterArrayInput {
  if (!value || typeof value !== "object" || !Object.hasOwn(value, "mode")) return parseDynamicAllocation(value);
  const keys = ["mode", "arrayId", "memberId", "encounterVersion"];
  const input = value as Record<string, unknown>;
  const validId = (id: unknown): id is string => typeof id === "string" && id.length <= 200 && id.trim() === id && id.length > 0;
  if (Array.isArray(value) || input.mode !== "static" ||
      Object.keys(value).length !== keys.length || keys.some((key) => !Object.hasOwn(value, key)) ||
      !validId(input.arrayId) || !validId(input.memberId) ||
      typeof input.encounterVersion !== "number" || !Number.isSafeInteger(input.encounterVersion) ||
      input.encounterVersion < 1) throw new Error("Seleção de arranjo estático inválida.");
  return { mode: "static", arrayId: input.arrayId, memberId: input.memberId, encounterVersion: input.encounterVersion };
}

export function listEncounterArrayOptions(
  state: EncounterState, session: SessionState, actorId: string, character: CharacterDocument, version: number,
) {
  return {
    version,
    arrays: listDynamicArrays(state, session, actorId, character.powers, character.assets),
    staticArrays: listStaticArrayOptions(state, session, actorId, character),
  };
}

export type EncounterArrayOptions = ReturnType<typeof listEncounterArrayOptions>;

export function applyEncounterArrayInput(
  state: EncounterState, session: SessionState, actorId: string, character: CharacterDocument, input: EncounterArrayInput,
): EncounterState {
  if ("mode" in input) return selectMixedArrayMember(state, session, actorId, character, input) ?? selectStaticArray(state, session, character, {
    type: "select-static-array", participantId: actorId,
    arrayId: input.arrayId, memberId: input.memberId, expectedVersion: input.encounterVersion,
  });
  return allocateDynamicArray(state, session, actorId, character.powers, input, character.assets);
}
