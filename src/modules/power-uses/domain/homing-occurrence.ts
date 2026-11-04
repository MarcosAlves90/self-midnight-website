function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateTurnKey(turnKey: string): void {
  const match = /^(\d+):(.*)$/.exec(turnKey);
  if (match === null || Number(match[1]) <= 0) {
    throw new Error("homing due turn key must be round:participant");
  }
  assertNonEmpty(match[2], "homing due turn participant must not be empty");
}

export function getHomingScheduleOccurrenceId(
  scheduleId: string,
  dueTurnKey: string,
): string {
  assertNonEmpty(scheduleId, "homing schedule id must not be empty");
  assertNonEmpty(dueTurnKey, "homing due turn key must not be empty");
  validateTurnKey(dueTurnKey);
  return `${scheduleId}@${dueTurnKey}`;
}
