import {
  applyEncounterEvent,
  type EncounterEvent,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  getSessionAbsentAbilityIds,
  type AbilityId,
  type SessionState,
} from "@/modules/session-state";
import { getConstructAbilitySemantics } from "@/modules/constructs";
import type { ConstructOperationalMode } from "@/modules/constructs";

export interface ConstructControlRegistrationInput {
  constructId: string;
  ownerId: string;
  profile: unknown;
}

export interface ConstructOrder {
  issuedBy: string;
  text: string;
  actionCost: "move";
  interpretation: "literal" | "interpretive";
}

export interface ConstructControl {
  constructId: string;
  ownerId: string;
  mode: ConstructOperationalMode;
  absentAbilityIds: readonly AbilityId[];
  lastOrder?: ConstructOrder;
}

export interface IssueConstructOrderRequest {
  actorId: string;
  text: string;
}

export interface IssueConstructOrderResult {
  encounter: EncounterState;
  control: ConstructControl;
  order: ConstructOrder;
  event: Extract<EncounterEvent, { type: "spend-action" }>;
}

function assertNonEmpty(
  value: unknown,
  message: string,
): asserts value is string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function expectedAbsentAbilityIds(
  mode: ConstructOperationalMode,
): readonly AbilityId[] {
  return mode === "automaton" ? ["VIG", "INT", "PRE"] : ["FOR", "VIG", "AGI"];
}

function sameAbilityIds(
  left: readonly AbilityId[],
  right: readonly AbilityId[],
): boolean {
  return (
    left.length === right.length &&
    left.every((abilityId, index) => abilityId === right[index])
  );
}

function cloneOrder(order: ConstructOrder): ConstructOrder {
  return { ...order };
}

function cloneControl(control: ConstructControl): ConstructControl {
  return {
    ...control,
    absentAbilityIds: [...control.absentAbilityIds],
    ...(control.lastOrder === undefined
      ? {}
      : { lastOrder: cloneOrder(control.lastOrder) }),
  };
}

function validateControl(control: ConstructControl): void {
  if (typeof control !== "object" || control === null) {
    throw new Error("construct control must be an object");
  }
  assertNonEmpty(control.constructId, "construct id must not be empty");
  assertNonEmpty(control.ownerId, "construct owner id must not be empty");
  if (control.mode !== "automaton" && control.mode !== "immobile-intellect") {
    throw new Error("construct control mode is invalid");
  }
  if (
    !Array.isArray(control.absentAbilityIds) ||
    !control.absentAbilityIds.includes("VIG") ||
    new Set(control.absentAbilityIds).size !== control.absentAbilityIds.length ||
    !control.absentAbilityIds.every((id) => expectedAbsentAbilityIds(control.mode).includes(id))
  ) {
    throw new Error("construct control absent abilities are invalid");
  }
  if (control.lastOrder !== undefined) {
    assertNonEmpty(
      control.lastOrder.issuedBy,
      "construct order issuer must not be empty",
    );
    assertNonEmpty(
      control.lastOrder.text,
      "construct order text must not be empty",
    );
    if (
      control.lastOrder.actionCost !== "move" ||
      (control.lastOrder.interpretation !== "literal" &&
        control.lastOrder.interpretation !== "interpretive")
    ) {
      throw new Error("construct last order is invalid");
    }
  }
}

export function registerConstructControl(
  input: ConstructControlRegistrationInput,
): ConstructControl {
  assertNonEmpty(input.constructId, "construct id must not be empty");
  assertNonEmpty(input.ownerId, "construct owner id must not be empty");
  const semantics = getConstructAbilitySemantics(input.profile);
  if (semantics === undefined) {
    throw new Error("construct profile is invalid");
  }

  return {
    constructId: input.constructId,
    ownerId: input.ownerId,
    mode: semantics.mode,
    absentAbilityIds: [...semantics.absentAbilityIds],
  };
}

export function issueConstructOrder(
  encounter: EncounterState,
  session: SessionState,
  control: ConstructControl,
  request: IssueConstructOrderRequest,
): IssueConstructOrderResult {
  validateControl(control);
  assertNonEmpty(request.actorId, "construct order actor must not be empty");
  assertNonEmpty(request.text, "construct order must not be empty");

  if (request.actorId !== control.ownerId) {
    throw new Error("only the construct owner can issue an order");
  }

  const sessionParticipant = session.participants[control.constructId];
  if (
    sessionParticipant === undefined ||
    sessionParticipant.kind !== "character" ||
    sessionParticipant.noStamina !== true
  ) {
    throw new Error("construct is not registered in session");
  }
  const registeredAbsentAbilityIds = getSessionAbsentAbilityIds(
    session,
    control.constructId,
  );
  if (!sameAbilityIds(registeredAbsentAbilityIds, control.absentAbilityIds)) {
    throw new Error("construct registration does not match control");
  }

  if (
    !Object.prototype.hasOwnProperty.call(
      encounter.participants,
      control.constructId,
    )
  ) {
    throw new Error("construct is not registered in encounter");
  }
  if (
    !Object.prototype.hasOwnProperty.call(
      encounter.participants,
      control.ownerId,
    )
  ) {
    throw new Error("construct owner is not registered in encounter");
  }

  const event: Extract<EncounterEvent, { type: "spend-action" }> = {
    type: "spend-action",
    participantId: control.ownerId,
    actionType: "move",
    actionNature: "mental",
  };
  const applied = applyEncounterEvent(encounter, event, session);
  const order: ConstructOrder = {
    issuedBy: control.ownerId,
    text: request.text.trim(),
    actionCost: "move",
    interpretation: registeredAbsentAbilityIds.includes("INT") ? "literal" : "interpretive",
  };

  return {
    encounter: applied.state,
    control: {
      ...cloneControl(control),
      lastOrder: cloneOrder(order),
    },
    order: cloneOrder(order),
    event: { ...event },
  };
}
