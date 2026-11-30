import { rollCheck, type D20Roller } from "../application/roll-check";
import { resolveCheck } from "./resolve-check";
import type {
  RerollCheckRequest,
  RerollCheckResolution,
} from "./types";

function validateRequest(request: RerollCheckRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("reroll request must be an object");
  }
  if (!Object.prototype.hasOwnProperty.call(request, "previous")) {
    throw new Error("reroll request fields must be own properties");
  }
  if (typeof request.previous !== "object" || request.previous === null) {
    throw new Error("reroll previous result must be an object");
  }
  if (!Object.prototype.hasOwnProperty.call(request.previous, "request")) {
    throw new Error("reroll previous result fields must be own properties");
  }
  if (
    typeof request.previous.request !== "object" ||
    request.previous.request === null
  ) {
    throw new Error("reroll previous request must be an object");
  }

  resolveCheck(request.previous.request);
  if (request.previous.request.rollSource === "ultimate-effort") {
    throw new Error("O 20 efetivo de Esforço Supremo não foi uma rolagem.");
  }
}

function validateRoller(rollD20: D20Roller | undefined): void {
  if (rollD20 !== undefined && typeof rollD20 !== "function") {
    throw new Error("roller must be a function");
  }
}

export function rerollCheck(
  request: RerollCheckRequest,
  rollD20?: D20Roller,
): RerollCheckResolution {
  validateRequest(request);
  validateRoller(rollD20);

  const { d20: _previousD20, rollSource: _source, ...context } = request.previous.request;
  const result = rollCheck(context, rollD20);

  return { request, result };
}
