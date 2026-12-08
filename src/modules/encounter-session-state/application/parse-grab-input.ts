import type { ExtraLimbsGrabChoice } from "./extra-limbs-grab";
import type {
  EncounterPosition,
  EncounterState,
} from "@/modules/encounter-state/domain/types";
import { findEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
export type GrabInput = { actorId: string; expectedVersion: number } & (
  | { kind: "grab" | "fast-grab"; targetId: string; useDexterity?: true; extraLimbs?: ExtraLimbsGrabChoice }
  | { kind: "drag"; destination: EncounterPosition }
  | { kind: "maintain" | "release" }
  | { kind: "damage" }
  | {
      kind: "escape";
      holderId: string;
      skill: "athletics" | "acrobatics";
      destination?: EncounterPosition;
    }
);

function isId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 240 &&
    value.trim() === value &&
    value !== ""
  );
}

export function parseGrabInput(raw: unknown): GrabInput {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    throw new Error("Comando de agarrão inválido.");
  const input = raw as Record<string, unknown>;
  const { kind, actorId, expectedVersion } = input;
  const fields = ["kind", "actorId", "expectedVersion"];
  switch (kind) {
    case "grab":
    case "fast-grab":
      fields.push("targetId");
      if (Object.hasOwn(input, "useDexterity")) fields.push("useDexterity");
      if (Object.hasOwn(input, "extraLimbs")) fields.push("extraLimbs");
      break;
    case "drag":
      fields.push("destination");
      break;
    case "escape":
      fields.push("holderId", "skill");
      if (Object.hasOwn(input, "destination")) fields.push("destination");
      break;
    case "maintain":
    case "release":
    case "damage":
      break;
    default:
      throw new Error("Ação de agarrão inválida.");
  }
  if (
    Object.keys(input).length !== fields.length ||
    fields.some((key) => !Object.hasOwn(input, key)) ||
    !isId(actorId) ||
    typeof expectedVersion !== "number" ||
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 1
  )
    throw new Error("Campos do comando de agarrão inválidos.");

  const base = { actorId, expectedVersion };
  if (kind === "grab" || kind === "fast-grab") {
    if (!isId(input.targetId) || input.targetId === actorId)
      throw new Error("Selecione outro personagem para agarrar.");
    if (Object.hasOwn(input, "useDexterity") && input.useDexterity !== true)
      throw new Error("A escolha de Destreza para agarrar é inválida.");
    const extraLimbs = Object.hasOwn(input, "extraLimbs") ? parseExtraLimbsChoice(input.extraLimbs) : undefined;
    if (kind === "fast-grab" && extraLimbs?.allocation === "all")
      throw new Error("Use Agarrar para aplicar todos os membros à tentativa.");
    return {
      ...base,
      kind,
      targetId: input.targetId,
      ...(extraLimbs ? { extraLimbs } : {}),
      ...(input.useDexterity === true ? { useDexterity: true } : {}),
    };
  }
  if (kind === "drag") {
    return { ...base, kind, destination: parseDestination(input.destination) };
  }
  if (kind === "escape") {
    const { holderId, skill } = input;
    if (
      !isId(holderId) ||
      holderId === actorId ||
      (skill !== "athletics" && skill !== "acrobatics")
    )
      throw new Error(
        "Selecione quem está segurando o personagem e uma perícia válida.",
      );
    const destination = Object.hasOwn(input, "destination")
      ? parseDestination(input.destination)
      : undefined;
    return {
      ...base,
      kind,
      holderId,
      skill,
      ...(destination === undefined ? {} : { destination }),
    };
  }
  if (kind === "damage") return { ...base, kind };
  return { ...base, kind };
}

export function getGrabCommandTargetId(
  state: EncounterState,
  command: GrabInput,
): string | undefined {
  if (command.kind === "grab" || command.kind === "fast-grab")
    return command.targetId;
  if (command.kind === "drag" || command.kind === "damage")
    return findEncounterGrabHold(state, command.actorId)?.targetId;
  return undefined;
}

function parseExtraLimbsChoice(raw: unknown): ExtraLimbsGrabChoice {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    throw new Error("Escolha de Membros Extras inválida.");
  const choice = raw as Record<string, unknown>;
  if (Object.keys(choice).length !== 2 || !Object.hasOwn(choice, "powerId") ||
      !Object.hasOwn(choice, "allocation") || !isId(choice.powerId) ||
      (choice.allocation !== "all" && choice.allocation !== "spare"))
    throw new Error("Escolha de Membros Extras inválida.");
  return { powerId: choice.powerId, allocation: choice.allocation };
}

function parseDestination(destination: unknown): EncounterPosition {
  if (
    typeof destination !== "object" ||
    !destination ||
    Array.isArray(destination) ||
    Object.keys(destination).length !== 2 ||
    !Object.hasOwn(destination, "x") ||
    !Object.hasOwn(destination, "y")
  )
    throw new Error("Destino inválido.");
  const { x, y } = destination as Record<string, unknown>;
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(y)
  )
    throw new Error("Destino inválido.");
  return { x, y };
}
