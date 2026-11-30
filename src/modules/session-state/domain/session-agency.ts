import type { ConditionInstance, SessionState } from "./types";

export type AgencyConditionKind = "compelled" | "controlled" | "transformed";

const catalog: Readonly<Record<string, AgencyConditionKind>> = {
  compelled: "compelled", compulsao: "compelled", compelido: "compelled", compelida: "compelled",
  controlled: "controlled", controlado: "controlled", controlada: "controlled",
  transformed: "transformed", transformado: "transformed", transformada: "transformed",
};

export function getAgencyConditionKind(id: string): AgencyConditionKind | undefined {
  return Object.hasOwn(catalog, id) ? catalog[id] : undefined;
}

export function getImposedActionConditions(session: SessionState, participantId: string): readonly ConditionInstance[] {
  const row = Object.hasOwn(session.participants, participantId) ? session.participants[participantId] : undefined;
  const conditions = row?.conditions ?? [];
  const controlled = conditions.filter(({ conditionId }) => getAgencyConditionKind(conditionId) === "controlled");
  return controlled.length ? controlled : conditions.filter(({ conditionId }) => getAgencyConditionKind(conditionId) === "compelled");
}

export function getTransformationConditions(session: SessionState, participantId: string): readonly ConditionInstance[] {
  const row = Object.hasOwn(session.participants, participantId) ? session.participants[participantId] : undefined;
  return row?.conditions.filter(({ conditionId }) => getAgencyConditionKind(conditionId) === "transformed") ?? [];
}

/** Narrow transient input for already authorized imposed choices or the
 * character's explicit chance to resist that controlling source. Never save
 * this snapshot: it deliberately omits only the two agency conditions. */
export function withoutAgencyActionGate(session: SessionState, participantId: string): SessionState {
  const row = Object.hasOwn(session.participants, participantId) ? session.participants[participantId] : undefined;
  if (!row) return session;
  return { ...session, participants: { ...session.participants, [participantId]: { ...row,
    conditions: row.conditions.filter(({ conditionId }) => {
      const kind = getAgencyConditionKind(conditionId);
      return kind !== "controlled" && kind !== "compelled";
    }),
  } } };
}
