import type { FavoredEnvironmentStance } from "./favored-environment-stance";
import type { MaintainedMovement } from "@/modules/power-uses/domain/maintained-movement";
import type { CounteringDeclaration } from "@/modules/encounter-countering/countering-declaration";
import type { CounteringInterruptDecision } from "@/modules/encounter-countering/resolve-countering-interrupt";
import type { DeferredResistanceFatigue } from "@/modules/extra-effort-uses/domain/deferred-resistance-fatigue";
import type { DemoralizeOccurrence } from "./demoralize";
import type { ContextualSkillUseId } from "../../skill-resolution/domain/contextual-skill-uses";
import type { CounteringRecord } from "@/modules/encounter-countering/countering-types";
import type {
  MaintainedProtection,
  ProtectionRoundReceipts,
} from "@/modules/power-uses/domain/maintained-protection";
import type {
  CheckKind,
  CheckModifier,
} from "../../check-resolution/domain/types";
import type {
  AbilityId,
  BaseAbilityRankSnapshot,
} from "./ability-rank-snapshot";
import type { CharacterAsset } from "../../character-assets";
import type {
  SessionEquipmentMode,
  SessionEquipmentState,
} from "../../character-assets/domain/session-equipment";
import type {
  EquipmentRepairCheck,
  EquipmentLifecycleEvent,
  EquipmentLifecycleState,
} from "../../equipment-lifecycle";

export type ConditionDuration =
  | { kind: "rounds"; remaining: number }
  | {
      kind: "turns";
      remaining: number;
      /** Defaults to the affected participant; can instead track the source's completed turns. */
      anchorParticipantId?: string;
    }
  | { kind: "scene" }
  | { kind: "until-recovery" }
  | { kind: "permanent" };

export type SessionParticipantKind = "character" | "object";

export type InanimateObjectMaterial =
  | "paper"
  | "soil"
  | "glass"
  | "ice"
  | "rope"
  | "wood"
  | "stone"
  | "iron"
  | "reinforced-concrete"
  | "steel"
  | "titanium"
  | "super-alloy";

export interface InanimateObjectProfile {
  material: InanimateObjectMaterial;
  /** Canonical material rank at approximately one inch of thickness. */
  baseToughness: number;
  /** Rank adjustment from the one-inch reference: +1 per doubling, -1 per halving. */
  thicknessRankAdjustment: number;
}

export type InanimateObjectStructuralState = "intact" | "broken" | "destroyed";

export interface InanimateObjectDamageState {
  structuralState: InanimateObjectStructuralState;
}

export type InanimateObjectDamageIntent = "damage" | "bend-break-destroy";

export interface RegenerationProfile {
  powerId: string;
  effectId: string;
  rank: number;
  persistent?: boolean;
  source?: string;
}

export interface RegenerationState extends RegenerationProfile {
  penaltyProgress: number;
  conditionProgress: number;
  sourceAvailable?: boolean;
}

export interface ControlAfflictionResistance {
  groupId: string;
  actorId: string;
  effectId: string;
  save: "fortitude" | "vontade";
  difficulty: number;
  descriptors: readonly string[];
}

export interface ConditionInstance {
  id: string;
  participantId: string;
  conditionId: string;
  label: string;
  components: readonly string[];
  source?: string;
  effectSource?: string;
  incurable?: boolean;
  duration?: ConditionDuration;
  controlAfflictionResistance?: ControlAfflictionResistance;
  stage?: number;
  failureDegrees?: number;
  /** Original Awareness check result, used only on a typed Meditative Trance condition. */
  tranceAwarenessDc?: number;
}

export interface ParticipantSessionState {
  variableConfiguredAt?: Readonly<Record<string, number>>;
  recoverDefenseGuard?: true;
  activeSensoryDefense?: import("../../power-uses/domain/sensory-defense-window").SensoryDefenseWindow;
  proneFighting?: true;
  favoredEnvironmentStance?: FavoredEnvironmentStance;
  moveByAction?: true;
  attackTradeoffStance?: import("../../advantages/domain/attack-tradeoff").AttackTradeoffChoice;
  deviceLifecycle?: import("@/modules/asset-uses/domain/device-lifecycle").SessionDeviceLifecycle;
  protectionEffects?: readonly MaintainedProtection[];
  movementEffects?: readonly MaintainedMovement[];
  activeEnhancedTraits?: readonly import("../../power-uses/domain/enhanced-trait-session").ActiveEnhancedTraitSource[];
  luckBestowReceipt?: import("../../power-uses/domain/luck-control-profile").LuckBestowReceipt;
  activeDeflect?: import("../../power-uses/domain/deflect-profile").ActiveDeflect;
  activePersonalForm?: import("../../power-uses/domain/personal-form-session").ActivePersonalForm;
  lastInsubstantialSwitchRound?: number;
  activePersonalSize?: import("../../power-uses/domain/maintained-personal-size").PersonalSizeSnapshot;
  protectionReceipts?: ProtectionRoundReceipts;
  kind?: SessionParticipantKind;
  /** Constructs are characters without Stamina and therefore do not recover naturally from damage. */
  noStamina?: boolean;
  constructBasePair?: import("@/modules/constructs/domain/types").ConstructAbsentAbilities;
  objectProfile?: InanimateObjectProfile;
  objectDamageState?: InanimateObjectDamageState;
  baseAbilityRanks?: BaseAbilityRankSnapshot;
  absentAbilities?: readonly AbilityId[];
  regeneration?: RegenerationState;
  /** Frozen common Equipment catalog for this participant; Devices are excluded. */
  equipmentAssets?: readonly CharacterAsset[];
  /** Derived with the asset snapshot, never supplied by a player command. */
  equipmentBudgetVerified?: true;
  /** Group IDs certified against the complete sheet at enrollment. */
  verifiedAlternateEquipmentGroupIds?: readonly string[];
  conditions: readonly ConditionInstance[];
  damage: number;
  fatigue: number;
  heroPoints: number;
  onHandAssetIds?: readonly string[];
  sessionEquipment?: SessionEquipmentState;
  extraEffort: ExtraEffortState;
  temporaryModifiers: readonly TemporaryModifier[];
  weakenedTraits?: readonly WeakenedTrait[];
  heroPointGrants?: readonly HeroPointGrantOccurrence[];
}

export type HeroPointPurpose =
  | "luck-control"
  | "reroll"
  | "inspiration"
  | "leadership"
  | "beginners-luck"
  | "ultimate-effort"
  | "edit-scene"
  | "heroic-feat"
  | "instant-counter"
  | "negate-effect"
  | "recovery"
  | "equipment-on-hand"
  | "invention"
  | "connected-favor"
  | "seize-initiative";

export type ExtraEffortBenefit =
  | "action"
  | "bonus"
  | "power"
  | "power-stunt"
  | "save"
  | "reroll"
  | "cure-retry"
  | "nullify-retry"
  | "nullify-reactivation"
  | "mind-reading-retry"
  | "speed"
  | "strength";

export interface ExtraEffortState {
  usedTurnKey: string | null;
  pendingFatigue: number;
  useHeroPointForFatigue?: true;
  deferredResistance?: readonly DeferredResistanceFatigue[];
}

export interface TemporaryModifier {
  id: string;
  participantId: string;
  label: string;
  value: number;
  appliesTo?: readonly CheckKind[];
  appliesToDescriptors?: readonly string[];
  consumption?: "next-applicable-check";
  source?: string;
  effectSource?: string;
  incurable?: boolean;
  duration?: ConditionDuration;
}

export type WeakenedTraitRecoveryPolicy = "automatic" | "manual";

export function isWeakenedTraitRecoveryPolicy(
  value: unknown,
): value is WeakenedTraitRecoveryPolicy {
  return value === "automatic" || value === "manual";
}

export interface WeakenedTrait {
  id: string;
  participantId: string;
  traitId: string;
  /** Raw lost power points, never pre-converted trait ranks. */
  points: number;
  /** Source budget in PP (numerically set by the effective Weaken rank). */
  maximum: number;
  source?: string;
  descriptors?: readonly string[];
  incurable?: boolean;
  progressive?: boolean;
  concentration?: boolean;
  recoveryPolicy?: WeakenedTraitRecoveryPolicy;
}

export interface SessionCheckModifierConsumption {
  state: SessionState;
  modifiers: readonly CheckModifier[];
  events: readonly SessionEvent[];
}

export interface ComplicationOccurrence {
  id: string;
  sceneId: string;
  participantId: string;
  complicationId: string;
  complicationName: string;
  complicationDescription: string;
  description: string;
  heroPointAwarded: boolean;
  heroPointAwardReason?: string;
}

export type HeroPointGrantSource =
  | "complication"
  | "act-of-heroism"
  | "roleplaying";

export interface HeroPointGrantOccurrence {
  id: string;
  participantId: string;
  source: HeroPointGrantSource;
  reason: string;
}

export interface GmSkillAdjudication {
  type: "gm-adjudicate-skill-check";
  participantId: string;
  skillId: string;
  contextualUseId?: ContextualSkillUseId;
  specialization?: string;
  taskContext: string;
  gmApproved?: boolean;
  resultSummary: string;
  gmDecision: string;
}

export type AdjudicatedHeroPointUse = Extract<
  HeroPointPurpose,
  "edit-scene" | "inspiration" | "heroic-feat" | "instant-counter"
>;

export interface HeroPointAdjudicationDecision {
  approved: boolean;
  outcome: string;
  decidedBy: string;
  decidedAt: string;
  feat?: { advantageId: string; name: string; rank: 1; turnsRemaining: number };
  counter?: {
    counterRank: number;
    incomingRank: number;
    counterD20: number;
    incomingD20: number;
    counterTotal: number;
    incomingTotal: number;
    succeeded: boolean;
    tieBreakD20?: number;
  };
}

export interface HeroPointAdjudication {
  id: string;
  participantId: string;
  requestedBy: string;
  requestedAt: string;
  turnKey: string;
  use: AdjudicatedHeroPointUse;
  description: string;
  advantageId?: string;
  decision?: HeroPointAdjudicationDecision;
}

export interface ConstructDamageMilestone {
  participantId: string;
  kind: "damage" | "repair" | "regeneration";
  historicalDamage: number;
  conditions: readonly string[];
  toughnessPenalty: number;
}

export interface SessionState {
  /** GM-approved and scene-bound; never a character-sheet asset or PP change. */
  deviceProtectionLoans?: readonly import("@/modules/asset-uses/domain/device-protection-loan").DeviceProtectionLoan[];
  fortuneScene?: import("./fortune-scene").FortuneScene;
  demoralizeHistory?: readonly DemoralizeOccurrence[];
  counteringRecords?: readonly CounteringRecord[];
  counteringInterrupts?: readonly CounteringInterruptDecision[];
  counteringDeclarations?: readonly CounteringDeclaration[];
  /** Latest server-derived damage/repair transitions for Constructs. */
  constructDamageHistory?: readonly ConstructDamageMilestone[];
  participants: Readonly<Record<string, ParticipantSessionState>>;
  /** Equipment lifecycle is keyed by participant because asset ids are ficha-local. */
  equipmentLifecycle?: Readonly<Record<string, EquipmentLifecycleState>>;
  complicationOccurrences?: readonly ComplicationOccurrence[];
  gmSkillAdjudications?: readonly GmSkillAdjudication[];
  heroPointAdjudications?: readonly HeroPointAdjudication[];
}

export interface SessionRestRecoveryRequest {
  participantId: string;
  hours: number;
  comfortable: boolean;
}

export type SessionEvent =
  | {
      type: "register-participant";
      participantId: string;
      kind: SessionParticipantKind;
      noStamina?: boolean;
      constructBasePair?: import("@/modules/constructs/domain/types").ConstructAbsentAbilities;
      objectProfile?: InanimateObjectProfile;
      baseAbilityRanks?: BaseAbilityRankSnapshot;
      absentAbilities?: readonly AbilityId[];
      regeneration?: RegenerationProfile;
      equipmentAssets?: readonly CharacterAsset[];
      equipmentBudgetVerified?: true;
      verifiedAlternateEquipmentGroupIds?: readonly string[];
      proneFighting?: true;
      moveByAction?: true;
      protectionEffects?: readonly MaintainedProtection[];
      movementEffects?: readonly MaintainedMovement[];
    }
  | {
      type: "set-regeneration-source";
      participantId: string;
      available: boolean;
    }
  | {
      type: "repair-construct";
      participantId: string;
      check: EquipmentRepairCheck;
      source: "technology-check";
      expectedVersion?: number;
    }
  | {
      type: "adjudicate-object-damage";
      participantId: string;
      intent: InanimateObjectDamageIntent;
      failureDegrees: number;
      source: "toughness-check";
    }
  | {
      type: "repair-object";
      participantId: string;
      check: EquipmentRepairCheck;
      source: "technology-check";
    }
  | { type: "apply-condition"; condition: ConditionInstance }
  | {
      type: "break-entrancement-threat";
      participantId: string;
      conditionInstanceId: string;
    }
  | {
      type: "remove-condition";
      participantId: string;
      conditionInstanceId: string;
    }
  | {
      type: "record-damage";
      participantId: string;
      amount: number;
      source?: string;
    }
  | { type: "recover-natural-damage"; participantId: string }
  | {
      type: "record-fatigue";
      participantId: string;
      amount: number;
      source?: string;
    }
  | {
      type: "record-complication";
      occurrenceId: string;
      sceneId: string;
      participantId: string;
      complicationId: string;
      complicationName: string;
      complicationDescription: string;
      description: string;
      source: "gm-complication";
    }
  | {
      type: "grant-hero-point";
      participantId: string;
      occurrenceId: string;
      reason: string;
      source: HeroPointGrantSource;
    }
  | {
      type: "spend-hero-point";
      participantId: string;
      purpose: HeroPointPurpose;
    }
  | {
      type: "grant-equipment-on-hand";
      participantId: string;
      assetId: string;
    }
  | {
      type: "use-extra-effort";
      participantId: string;
      turnKey: string;
      benefit: ExtraEffortBenefit;
      deferResistanceFatigueBySource?: string;
    }
  | {
      /** Internal command emitted only once by an authorized paired-benefit executor. */
      type: "use-extraordinary-effort";
      participantId: string;
      turnKey: string;
      benefits: readonly [ExtraEffortBenefit, ExtraEffortBenefit];
    }
  | { type: "set-extra-effort-fatigue-recovery"; participantId: string; enabled: boolean }
  | { type: "cancel-extra-effort-fatigue"; participantId: string }
  | { type: "apply-extra-effort-fatigue"; participantId: string }
  | { type: "apply-temporary-modifier"; modifier: TemporaryModifier }
  | { type: "apply-weakened-trait"; weakenedTrait: WeakenedTrait }
  | {
      type: "remove-weakened-trait";
      participantId: string;
      weakenedTraitId: string;
    }
  | {
      type: "remove-temporary-modifier";
      participantId: string;
      modifierId: string;
    }
  | GmSkillAdjudication
  | {
      type: "adjudicate-session-equipment";
      participantId: string;
      assetId: string;
      mode: SessionEquipmentMode;
      expectedVersion?: number;
      /** Internal adjudication field, set only by the action resolver. */
      equipmentSwitchTurnKey?: string;
    }
  | {
      type: "adjudicate-equipment-on-hand";
      participantId: string;
      assetId: string;
      decision: "approved" | "denied";
      expectedVersion: number;
    }
  | { type: "expire-scene-equipment"; expectedVersion: number }
  | EquipmentLifecycleEvent;
