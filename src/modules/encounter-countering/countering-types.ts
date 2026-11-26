export interface CounteringEffectRef {
  participantId: string;
  powerId: string;
  effectId: string;
}

export interface CounteringInput {
  id: string;
  counter: CounteringEffectRef;
  source: CounteringEffectRef;
  subjectId: string;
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
