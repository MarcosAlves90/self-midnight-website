export interface DemoralizeInput {
  expectedVersion: number;
  actorId: string;
  targetId: string;
  method: "intimidation" | "taunt";
  interaction: "understands" | "cannot-understand" | "unaware" | "immune";
  leverage: -5 | -2 | 0 | 2 | 5;
}

export type DemoralizeResistance = "insight" | "will" | "deception";

export interface DemoralizeOccurrence extends DemoralizeInput {
  id: string;
  round: number;
  adjudicatorId: string;
  outcome: "blocked" | "failed" | "impaired" | "disabled";
  resistance?: DemoralizeResistance;
  degree?: number;
  checkTotal?: number;
  resistanceTotal?: number;
  conditionInstanceId?: string;
}
