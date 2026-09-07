export type EquipmentLifecycleCondition =
  | "intact"
  | "damaged"
  | "lost"
  | "destroyed";

export type EquipmentLifecycleDegradedCondition = Exclude<
  EquipmentLifecycleCondition,
  "intact"
>;

export type EquipmentLifecycleEvent =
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
}

export interface EquipmentLifecycleState {
  entries: readonly EquipmentLifecycleEntry[];
}

export interface EquipmentLifecycleApplyResult {
  state: EquipmentLifecycleState;
  changed: boolean;
}
