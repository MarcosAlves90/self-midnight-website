import {
  resolveCharacterTeamworkCheckOutcome,
  type CharacterTeamworkCheckOutcome,
} from "../../skill-resolution";
import type { D20Roller } from "../../check-resolution";
import type { SessionState } from "../../session-state";
import { executeExtraEffortBonus } from "./execute-extra-effort-bonus";
import type {
  ExtraEffortTeamworkRequest,
  ExtraEffortTeamworkResult,
} from "./types";

function assertOwnProperties(
  value: object,
  fields: readonly string[],
  message: string,
): void {
  if (
    fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))
  ) {
    throw new Error(message);
  }
}

function validateRequest(request: ExtraEffortTeamworkRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("extra-effort teamwork request must be an object");
  }
  assertOwnProperties(
    request,
    ["extraEffort", "participantId", "participant", "teamwork"],
    "extra-effort teamwork request fields must be own properties",
  );
  if (typeof request.extraEffort !== "object" || request.extraEffort === null) {
    throw new Error("extra-effort teamwork bonus must be an object");
  }
  if (typeof request.participant !== "object" || request.participant === null) {
    throw new Error("extra-effort teamwork participant must be an object");
  }
  if (typeof request.teamwork !== "object" || request.teamwork === null) {
    throw new Error("extra-effort teamwork check must be an object");
  }
  if (
    typeof request.participantId !== "string" ||
    request.participantId.trim() === ""
  ) {
    throw new Error("extra-effort teamwork participant id must not be empty");
  }
  if (request.extraEffort.checkKind !== "pericia") {
    throw new Error("extra-effort teamwork bonus kind must be pericia");
  }
  if (
    request.participant.role !== "leader" &&
    request.participant.role !== "helper"
  ) {
    throw new Error("extra-effort teamwork participant role is invalid");
  }
  const selected =
    request.participant.role === "leader"
      ? request.teamwork.leader
      : request.teamwork.helpers[request.participant.index];
  if (request.participant.role === "helper") {
    if (
      !Number.isInteger(request.participant.index) ||
      request.participant.index < 0 ||
      request.participant.index >= request.teamwork.helpers.length
    ) {
      throw new Error("extra-effort teamwork helper index is invalid");
    }
  }
  if (
    request.extraEffort.participantId !== request.participantId ||
    selected?.actorId !== request.participantId
  ) {
    throw new Error(
      "extra-effort teamwork participant must match selected actor",
    );
  }
}

export function executeExtraEffortTeamwork(
  session: SessionState,
  request: ExtraEffortTeamworkRequest,
  rollD20?: D20Roller,
): ExtraEffortTeamworkResult {
  validateRequest(request);
  const bonus = executeExtraEffortBonus(session, request.extraEffort);
  const participant = request.participant;
  const selected =
    participant.role === "leader"
      ? request.teamwork.leader
      : request.teamwork.helpers[participant.index];
  const selectedWithBonus = {
    ...selected,
    modifiers: [...(selected.modifiers ?? []), bonus.modifier],
    session: bonus.session,
  };
  const teamwork =
    participant.role === "leader"
      ? {
          ...request.teamwork,
          leader: selectedWithBonus,
          helpers: request.teamwork.helpers.map((helper) => ({
            ...helper,
            session: bonus.session,
          })),
        }
      : {
          ...request.teamwork,
          leader: {
            ...request.teamwork.leader,
            session: bonus.session,
          },
          helpers: request.teamwork.helpers.map((helper, index) =>
            index === participant.index
              ? selectedWithBonus
              : { ...helper, session: bonus.session },
          ),
        };
  const resolution: CharacterTeamworkCheckOutcome =
    resolveCharacterTeamworkCheckOutcome(teamwork, rollD20);

  return {
    request,
    bonus,
    resolution,
    session: bonus.session,
  };
}
