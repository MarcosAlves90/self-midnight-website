type ConditionPower = {
  powerId: string;
  effectId: string;
  mountedVehicleAssetId?: string;
  label: string;
  rank: number;
  eligibleTargetIds?: readonly string[];
};
type PowerSnapshot = {
  actorId: string;
  attacks: readonly ConditionPower[];
  targets: readonly { participantId: string }[];
};
export type MapConditionAttackOptions = Partial<Record<"affliction" | "weaken", PowerSnapshot>>;

export const conditionAttackKey = (power: ConditionPower) =>
  JSON.stringify([power.powerId, power.effectId, power.mountedVehicleAssetId]);

export function listTokenAttackChoices(options: MapConditionAttackOptions | undefined, actorId: string, targetId: string) {
  const choices: ({ action: "damage"; power?: undefined } |
    { action: "affliction" | "weaken"; power: ConditionPower })[] = [{ action: "damage" }];
  for (const action of ["affliction", "weaken"] as const) {
    const snapshot = options?.[action];
    if (snapshot?.actorId !== actorId || !snapshot.targets.some((target) => target.participantId === targetId)) continue;
    const seen = new Set<string>();
    for (const power of snapshot.attacks) {
      const key = conditionAttackKey(power);
      if (!power.eligibleTargetIds?.includes(targetId) || seen.has(key)) continue;
      seen.add(key);
      choices.push({ action, power });
    }
  }
  return choices;
}
