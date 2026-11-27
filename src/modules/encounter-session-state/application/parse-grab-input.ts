export type GrabInput = { actorId: string; expectedVersion: number } & (
  | { kind: "grab"; targetId: string }
  | { kind: "maintain" | "release" }
  | { kind: "escape"; holderId: string; skill: "athletics" | "acrobatics" }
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
      fields.push("targetId");
      break;
    case "escape":
      fields.push("holderId", "skill");
      break;
    case "maintain":
    case "release":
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
  if (kind === "grab") {
    if (!isId(input.targetId) || input.targetId === actorId)
      throw new Error("Selecione outro personagem para agarrar.");
    return { ...base, kind, targetId: input.targetId };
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
    return { ...base, kind, holderId, skill };
  }
  return { ...base, kind };
}
