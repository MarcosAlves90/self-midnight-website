export type DiceAudience = "roller-only" | "eligible-table";
export type DiceRollScope = {
  /** This actor's server-proven role at the time of the roll. */
  rollerId: string;
  rollerRole: "gm" | "player";
  /** Derived by the server from the existing result visibility, never clients. */
  audience: DiceAudience;
  gmSharingAtRoll: boolean;
};
type Viewer = {
  uid: string;
  tableAccess: boolean;
  subjectAccess: boolean;
  viewerPreference: boolean;
  tableEligible: boolean;
};

export function canPresentDice(scope: DiceRollScope, viewer: Viewer) {
  if (!viewer.tableAccess || !viewer.subjectAccess || !viewer.viewerPreference || !viewer.tableEligible) return false;
  if (viewer.uid === scope.rollerId) return true;
  return scope.audience === "eligible-table" && (scope.rollerRole === "player" || scope.gmSharingAtRoll);
}
