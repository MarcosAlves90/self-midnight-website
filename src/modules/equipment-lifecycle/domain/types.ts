export type EquipmentLifecycleCondition =
  | "intact"
  | "damaged"
  | "lost"
  | "destroyed";

export type EquipmentLifecycleDegradedCondition = Exclude<
  EquipmentLifecycleCondition,
  "intact"
>;

export type EquipmentDamageMode = "feature-loss" | "circumstance-penalty";

export type EquipmentDamageSource = "damage-resolution" | "gm-adjudication";

export interface EquipmentDamageState {
  lostFeatureCount: number;
  circumstancePenalty: number;
}

export interface EquipmentRepairCheck {
  skillId: "TECNOLOGIA";
  outcome: "success";
}

export interface EquipmentJuryRigState {
  mode: EquipmentDamageMode;
  status: "active" | "expired";
  expires: "scene";
}

export type EquipmentLifecycleEvent =
  | {
      type: "damage-equipment";
      participantId: string;
      assetId: string;
      mode: EquipmentDamageMode;
      source: EquipmentDamageSource;
    }
  | {
      type: "repair-equipment";
      participantId: string;
      assetId: string;
      check: EquipmentRepairCheck;
      source: "technology-check";
    }
  | {
      type: "jury-rig-equipment";
      participantId: string;
      assetId: string;
      mode: EquipmentDamageMode;
      check: EquipmentRepairCheck;
      source: "technology-check";
    }
  | {
      type: "expire-jury-rigged-equipment";
      participantId: string;
      assetId: string;
      source: "scene-end";
    }
  | {
      type: "set-equipment-condition";
      participantId: string;
      assetId: string;
      condition: EquipmentLifecycleDegradedCondition;
      source: "gm-complication" | "gm-adjudication";
    }
  | {
      type: "restore-equipment";
      participantId: string;
      assetId: string;
      source: "time-and-resources" | "hero-point-on-hand";
    };

export interface EquipmentLifecycleEntry {
  participantId: string;
  assetId: string;
  condition: EquipmentLifecycleDegradedCondition;
  damage?: EquipmentDamageState;
  juryRigged?: EquipmentJuryRigState;
}

export interface EquipmentLifecycleState {
  entries: readonly EquipmentLifecycleEntry[];
}

export interface EquipmentLifecycleApplyResult {
  state: EquipmentLifecycleState;
  changed: boolean;
}
