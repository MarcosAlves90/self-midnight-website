export interface CounteringEffectRef {
  participantId: string;
  powerId: string;
  effectId: string;
}

export type PersistentCounteringKind =
  | "secondary"
  | "concentration-affliction"
  | "concentration-weaken";

export interface CounteringOccurrence {
  kind: PersistentCounteringKind;
  occurrenceId: string;
}

export interface CounteringInput {
  id: string;
  counter: CounteringEffectRef;
  source: CounteringEffectRef;
  subjectId: string;
  manifestation?: CounteringOccurrence;
}

export interface CounteringManifestation {
  label: string;
  rank: number;
  descriptors: readonly string[];
  action: "standard" | "move" | "free";
  range: string;
}

export interface CounteringRecord extends CounteringInput {
  submittedBy: string;
  turnKey: string;
  counterEffect: CounteringManifestation;
  sourceEffect: CounteringManifestation;
  conditionIds: readonly string[];
  manifestationBinding?: string;
  status: "pending" | "rejected" | "resolved";
  result?: {
    outcome: "countered" | "failed";
    firstD20: number;
    secondD20: number;
    firstTotal: number;
    secondTotal: number;
    tieBreakD20?: number;
  };
}
