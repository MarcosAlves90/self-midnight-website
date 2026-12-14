"use client";

import { TabletopTextEditingSurface } from "./tabletop-text-editing-surface";
import { isLocalMode } from "@/lib/runtime-mode";

import { isCounteringDeclarationCurrent } from "@/modules/encounter-countering/countering-declaration";
import { getTabletopReactionWindowActors } from "@/modules/encounter-state/application/tabletop-reaction-scope";
import { resolveTabletopGmReactionSheets } from "@/lib/tabletop-account-client";
import styles from "./encounter-tabletop.module.css";
import { TabletopDiceOptions, useTabletopDice } from "./tabletop-dice-presentation";
import { EncounterDockPanel } from "./encounter-dock-panel";
import { TabletopMobileCommandBar, tabletopMobilePanelId, type TabletopMobilePanel } from "./tabletop-mobile-command-bar";
import { TabletopApplicationNavigation } from "./tabletop-application-navigation";

import type { TabletopCombatMembershipCommand } from "@/services/repository/encounter-repo";
import { EndTabletopCombat } from "./end-tabletop-combat";
import { combatRoundNumber } from "@/modules/encounter-state/domain/combat-round";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { getImposedActionConditions } from "@/modules/session-state/domain/session-agency";
import { EncounterImmortalityPanel } from "./encounter-immortality-panel";
import { EncounterAgencyPanel } from "./encounter-agency-panel";
import { EncounterMapFinishing } from "./encounter-map-finishing";
import { EncounterConflictManeuvers } from "./encounter-conflict-maneuvers";
import { EncounterPersonalPowers } from "./encounter-personal-powers";
import type { EncounterPersonalPowerOptions } from "@/modules/encounter-session-state/application/personal-power-options";
import { EncounterObjectPowers } from "./encounter-object-powers";
import type { EncounterObjectPowerOptions } from "@/modules/encounter-session-state/application/object-power-profile";
import { EncounterWakeSleeper } from "./encounter-wake-sleeper";
import { EncounterGmBadge } from "./encounter-gm-badge";
import { EncounterCloudAdvanceReview } from "./encounter-cloud-advance-review";
import { listElevatedCloudReviews } from "@/modules/encounter-session-state/application/elevated-cloud-review";
import { applyEncounterEvent as previewEncounterEvent } from "@/modules/encounter-state";
import type { CloudAreaSchedule } from "@/modules/power-uses/domain/cloud-area-schedule";

import { EncounterInterposePanel, getInterposePanelAccess } from "./encounter-interpose-panel";
import type { InterposeCommand } from "@/modules/encounter-session-state/application/interpose-damage";
import {
  DynamicArrayPanel,
  type DynamicArrayPanelHandlers,
} from "./dynamic-array-panel";
import { EncounterConcentrationControls } from "./encounter-concentration-controls";

import { getDropProneBlockReason } from "@/modules/encounter-session-state/application/execute-drop-prone";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type Ref } from "react";
import { defaultMapArtBrush, type MapArtBrush } from "@/lib/tabletop-map-art";
import { TabletopPersonalPreferencesPanel } from "./tabletop-personal-preferences";
import { useTabletopPersonalPreferences } from "./use-tabletop-personal-preferences";
import { TabletopMapArtControls, type MapArtTool } from "./tabletop-map-art-controls";
import { canRecoverFromOrdinaryCure } from "@/modules/power-uses/domain/execute-power-cure";
import { type Skill } from "@/lib/types/character";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import {
  findContextualSkillUse,
  listAdjudicationSkillUses,
} from "@/modules/skill-resolution/domain/contextual-skill-uses";
import {
  getEncounterParticipantUserId,
  type EncounterEventCommand,
} from "@/modules/encounter-state";
import type {
  EncounterAfflictionAttackSummary,
  EncounterAfflictionAreaSummary,
  EncounterAfflictionMultiattackSummary,
  EncounterAfflictionSplitSummary,
  EncounterCureSummary,
  EncounterDamageSummary,
  EncounterNullifySummary,
  EncounterNullifyAreaSummary,
  EncounterNullifySimultaneousSummary,
  EncounterTeamAfflictionSummary,
  EncounterTeamDamageSummary,
  EncounterTeamWeakenSummary,
  EncounterWeakenAttackSummary,
  EncounterWeakenMultiattackSummary,
  EncounterWeakenSplitSummary,
  StandUpCheckSummary,
} from "@/modules/encounter-session-state";
import { isProneCondition } from "@/modules/session-state";
import type {
  EncounterAfflictionAttackOptions,
  EncounterCureOptions,
  EncounterDamageAttackOptions,
  EncounterDocument,
  EncounterNaturalDamageRecoveryOptions,
  EncounterNaturalDamageRecoverySummary,
  EncounterComplicationExecution,
  EncounterComplicationOptions,
  EncounterHeroPointGrantExecution,
  EncounterNullifyAttackOptions,
  EncounterNullifyAreaOptions,
  EncounterNullifySimultaneousOptions,
  ExecuteEncounterAfflictionInput,
  ExecuteEncounterCureInput,
  ExecuteEncounterDamageInput,
  ExecuteEncounterNaturalDamageRecoveryInput,
  ExecuteEncounterComplicationInput,
  ExecuteEncounterHeroPointGrantInput,
  ExecuteEncounterNullifyInput,
  ExecuteEncounterNullifyAreaInput,
  ExecuteEncounterNullifySimultaneousInput,
  EncounterTeamAfflictionAttackOptions,
  ExecuteEncounterTeamAfflictionInput,
  ExecuteEncounterTeamDamageInput,
  EncounterWeakenAttackOptions,
  ExecuteEncounterWeakenInput,
  EncounterTeamDamageAttackOptions,
  EncounterTeamWeakenAttackOptions,
  ExecuteEncounterTeamWeakenInput,
} from "@/services/repository/encounter-repo";
import { Button } from "@/components/ui/button";
import { Bell, Car, ChevronDown, CircleDot, Ellipsis, Flag, Layers, LoaderCircle, Map, Package, PanelLeftClose, PanelLeftOpen, Shapes, SlidersHorizontal, Users, Wrench } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { EncounterTurnSidebar } from "./encounter-console";
import { EncounterExtraEffortRecovery } from "./encounter-extra-effort-recovery";
import { EncounterExtraEffortResistance, getVisibleExtraEffortResistanceOptions } from "./encounter-extra-effort-resistance";
import { EncounterDemoralizeAction } from "./encounter-demoralize-action";
import type { DemoralizeInput } from "@/modules/encounter-session-state";
import { AttackTradeoffStatus } from "./encounter-attack-tradeoff-controls";
import { getAttackTradeoffStance } from "@/modules/session-state/domain/attack-tradeoff-stance";
import { EncounterDamageAction } from "./encounter-damage-action";
import { EncounterCureAction } from "./encounter-cure-action";
import { EncounterMapCureAction } from "./encounter-map-cure-action";
import { getEncounterActorParticipantId } from "./encounter-ui";
import { EncounterNaturalDamageRecoveryAction } from "./encounter-natural-damage-recovery-action";
import type { MapConditionAttackOptions } from "./encounter-token-attack-choices";
import { EncounterHeroPointRecoveryAction } from "./encounter-hero-point-recovery-action";
import { EncounterEquipmentLifecycle } from "./encounter-equipment-lifecycle";
import { EncounterConstructLifecycle } from "./encounter-construct-lifecycle";
import { EncounterInanimateObjectLifecycle } from "./encounter-inanimate-object-lifecycle";
import { EncounterConnectedFavor } from "./encounter-connected-favor";
import { EncounterFascinate } from "./encounter-fascinate";
import { EncounterHideInPlainSight } from "./encounter-hide-in-plain-sight";
import { EncounterFavoredEnvironment } from "./encounter-favored-environment";
import { EncounterSocialInteraction } from "./encounter-social-interaction";
import { EncounterAdjudicateBenefit } from "./encounter-adjudicate-benefit";
import { EncounterMeditativeTrance } from "./encounter-meditative-trance";
import { EncounterDazeAction } from "./encounter-daze-action";
import { EncounterTreatmentRevive } from "./encounter-treatment-revive";
import { EncounterDisarmAction } from "./encounter-disarm-action";
import {
  EncounterComplicationAction,
  EncounterHeroPointGrantAction,
} from "./encounter-complication-action";
import { EncounterNullifyAction } from "./encounter-nullify-action";
import { EncounterExtraAction } from "./encounter-extra-action";
import { EncounterDirectAttackVisibility } from "./encounter-direct-attack-visibility";
import { EncounterDefendAction } from "./encounter-defend-action";
import { EncounterAimAction } from "./encounter-aim-action";
import { EncounterReadyAction } from "./encounter-ready-action";
import { EncounterGrabAction } from "./encounter-grab-action";
import { EncounterDrawWeaponAction } from "./encounter-draw-weapon-action";
import { EncounterAidAction, EncounterAidReceipt } from "./encounter-aid-action";
import { EncounterTripAction } from "./encounter-trip-action";
import { EncounterSceneObjectAction } from "./encounter-scene-object-action";
import { getDefendedWeaponWindow } from "@/modules/encounter-state/domain/defended-weapon-window";
import { EncounterDefendedWeaponAction } from "./encounter-defended-weapon-action";
import { EncounterMoveByAction } from "./encounter-move-by-action";
import { EncounterFeintAction } from "./encounter-feint-action";
import { EncounterRedirectAction } from "./encounter-redirect-action";
import { EncounterMinionClassification, EncounterTakedownAction } from "./encounter-takedown-action";
import { canUseEncounterExtraAction } from "@/modules/encounter-session-state/application/resolve-encounter-extra-action";
import { EncounterNullifyAreaAction } from "./encounter-nullify-area-action";
import { EncounterNullifySimultaneousAction } from "./encounter-nullify-simultaneous-action";
import { EncounterMapConditionAttack } from "./encounter-map-condition-attack";
import { EncounterAfflictionAction } from "./encounter-affliction-action";
import { EncounterTeamDamageAction } from "./encounter-team-damage-action";
import { EncounterTeamAfflictionAction } from "./encounter-team-affliction-action";
import { EncounterTeamWeakenAction } from "./encounter-team-weaken-action";
import { EncounterWeakenAction } from "./encounter-weaken-action";
import { EncounterVehicleMoveAction } from "./encounter-vehicle-move-action";
import { EncounterVehiclePassengerAction } from "./encounter-vehicle-passenger-action";
import { EncounterVehiclePursuitAction } from "./encounter-vehicle-pursuit-action";
import { isEntrancedCondition } from "@/modules/session-state/domain/condition-implications";
import { canUseOpeningMovement } from "@/modules/encounter-state/domain/surprise-round";
import { EMPTY_INITIATIVE_DRAFT, EncounterInitiativeSetup } from "./encounter-initiative-setup";
import {
  EncounterVehicleDeployment,
  getEncounterAlternateVehicleDeploymentCandidates,
} from "./encounter-vehicle-deployment";
import {
  ENCOUNTER_ACTION_PANEL_LABELS,
  EncounterSpatialPosition,
  type EncounterActionPanel,
} from "./encounter-spatial-position";

import { EncounterCrossAccountTurnActions } from "./encounter-cross-account-turn-actions";
import { focusTabletopControl, TabletopWorkspaceLayout, useTabletopWorkspaceLayout } from "./tabletop-workspace-layout";
import { canPlayEncounterParticipant } from "./encounter-ui";

export interface EncounterLiveConsoleProps {
  currentUserId: string;
  encounter: EncounterDocument;
  openConstructLifecycle?: boolean;
  gmPrepPanel?: import("react").ReactNode;
  sessionManagement?: React.ReactNode;
  tabletopRoster?: React.ReactNode;
  tabletopDiceToken?: () => Promise<string>;
  tabletopSceneControls?: React.ReactNode;
  onRemoveTabletopPiece?: (participantId: string, expectedVersion: number) => Promise<void>;
  tabletopPieces?: import("./table-piece-tray").TablePieceSource;
  tabletopInventory?: React.ReactNode;
  onEndTabletopCombat?: (expectedVersion: number) => Promise<void>;
  onScopedEncounterUpdate?: (updated: EncounterDocument) => void;
  onChangeTabletopCombatMembership?: (command: TabletopCombatMembershipCommand) => Promise<void>;
  movementAndProtection?: React.ReactNode;
  heroPointHistory?: React.ReactNode;
  luckPanel?: import("react").ReactNode | ((present: (faces: readonly number[]) => void) => import("react").ReactNode);
  fortunePanel?: import("react").ReactNode;
  sensoryPanel?: import("react").ReactNode;
  counteringPanel?: import("react").ReactNode;
  scopedCounteringPanel?: import("react").ReactNode;
  renderScopedCounteringReaction?: (offer: { participantId: string; declarationId: string }) => import("react").ReactNode;
  error?: string | null;
  isAdministrator: boolean;
  isApplying?: boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
  onApplyEventWithResult: (
    event: EncounterEventCommand,
  ) => Promise<EncounterDocument | undefined>;
  onInterpose?: (command: InterposeCommand) => Promise<void>;
  dynamicArrayHandlers?: DynamicArrayPanelHandlers;
  onLoadPersonalPowerOptions?: (actorId?: string) => Promise<EncounterPersonalPowerOptions>;
  onLoadObjectPowerOptions?: () => Promise<EncounterObjectPowerOptions>;
  onLoadDamageAttackOptions: (gmTurnVersion?: number) => Promise<EncounterDamageAttackOptions>;
  onExecuteDamageAttack: (
    input: ExecuteEncounterDamageInput,
    gmTurnVersion?: number,
  ) => Promise<EncounterDamageSummary>;
  onLoadCureOptions: (gmTurnVersion?: number) => Promise<EncounterCureOptions>;
  onExecuteCure: (
    input: ExecuteEncounterCureInput,
    gmTurnVersion?: number,
  ) => Promise<EncounterCureSummary>;
  onLoadNaturalDamageRecoveryOptions?: () => Promise<EncounterNaturalDamageRecoveryOptions>;
  onExecuteNaturalDamageRecovery?: (
    input: ExecuteEncounterNaturalDamageRecoveryInput,
  ) => Promise<EncounterNaturalDamageRecoverySummary>;
  onExecuteDemoralize?: (input: DemoralizeInput) => Promise<void>;
  assessmentPanel?: React.ReactNode;
  informationPanel?: React.ReactNode;
  linkedOffensePanel?: React.ReactNode;
  inventionPanel?: React.ReactNode | ((present: (faces: readonly number[]) => void) => React.ReactNode);
  complicationProposals?: React.ReactNode;
  onLoadComplicationOptions: () => Promise<EncounterComplicationOptions>;
  onExecuteComplication: (
    input: ExecuteEncounterComplicationInput,
  ) => Promise<EncounterComplicationExecution>;
  onExecuteHeroPointGrant: (
    input: ExecuteEncounterHeroPointGrantInput,
  ) => Promise<EncounterHeroPointGrantExecution>;
  onLoadNullifyAttackOptions: (gmTurnVersion?: number) => Promise<EncounterNullifyAttackOptions>;
  onExecuteNullifyAttack: (
    input: ExecuteEncounterNullifyInput,
    gmTurnVersion?: number,
  ) => Promise<EncounterNullifySummary>;
  onLoadNullifyAreaOptions: (gmTurnVersion?: number) => Promise<EncounterNullifyAreaOptions>;
  onExecuteNullifyArea: (
    input: ExecuteEncounterNullifyAreaInput,
    gmTurnVersion?: number,
  ) => Promise<EncounterNullifyAreaSummary>;
  onLoadNullifySimultaneousOptions: (gmTurnVersion?: number) => Promise<EncounterNullifySimultaneousOptions>;
  onExecuteNullifySimultaneous: (
    input: ExecuteEncounterNullifySimultaneousInput,
    gmTurnVersion?: number,
  ) => Promise<EncounterNullifySimultaneousSummary>;
  onLoadAfflictionAttackOptions: (gmTurnVersion?: number) => Promise<EncounterAfflictionAttackOptions>;
  onExecuteAfflictionAttack: (
    input: ExecuteEncounterAfflictionInput,
    gmTurnVersion?: number,
  ) => Promise<
    | EncounterAfflictionAttackSummary
    | EncounterAfflictionAreaSummary
    | EncounterAfflictionMultiattackSummary
    | EncounterAfflictionSplitSummary
  >;
  onLoadWeakenAttackOptions: (gmTurnVersion?: number) => Promise<EncounterWeakenAttackOptions>;
  onExecuteWeakenAttack: (
    input: ExecuteEncounterWeakenInput,
    gmTurnVersion?: number,
  ) => Promise<
    | EncounterWeakenAttackSummary
    | EncounterWeakenMultiattackSummary
    | EncounterWeakenSplitSummary
  >;
  onLoadTeamDamageAttackOptions: (gmTurnVersion?: number) => Promise<EncounterTeamDamageAttackOptions>;
  onExecuteTeamDamageAttack: (
    input: ExecuteEncounterTeamDamageInput,
    gmTurnVersion?: number,
  ) => Promise<EncounterTeamDamageSummary>;
  onLoadTeamAfflictionAttackOptions: (gmTurnVersion?: number) => Promise<EncounterTeamAfflictionAttackOptions>;
  onExecuteTeamAfflictionAttack: (
    input: ExecuteEncounterTeamAfflictionInput,
    gmTurnVersion?: number,
  ) => Promise<EncounterTeamAfflictionSummary>;
  onLoadTeamWeakenAttackOptions: (gmTurnVersion?: number) => Promise<EncounterTeamWeakenAttackOptions>;
  onExecuteTeamWeakenAttack: (
    input: ExecuteEncounterTeamWeakenInput,
    gmTurnVersion?: number,
  ) => Promise<EncounterTeamWeakenSummary>;
  mapsButtonRef?: Ref<HTMLButtonElement>;
  onViewTableList?: () => void;
}

interface EncounterStandUpActionProps {
  encounter: EncounterDocument;
  scopedParticipantId?: string;
  currentUserId: string;
  isAdministrator: boolean;
  isApplying: boolean;
  onApplyEvent: EncounterLiveConsoleProps["onApplyEventWithResult"];
}

function EncounterStandUpAction({
  encounter,
  scopedParticipantId,
  currentUserId,
  isAdministrator,
  isApplying,
  onApplyEvent,
}: EncounterStandUpActionProps) {
  const [checkResult, setCheckResult] = useState<{
    check: StandUpCheckSummary;
    version: number;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const participantId = encounter.state.activeParticipantId;
  const participant = participantId
    ? encounter.state.participants[participantId]
    : undefined;
  const conditions = participantId
    ? (encounter.session?.participants[participantId]?.conditions ?? [])
    : [];
  const isProne = conditions.some((condition) =>
    isProneCondition(condition.conditionId),
  );
  const scoped = scopedParticipantId !== undefined && scopedParticipantId === participantId && encounter.tabletop && isAdministrator;
  const scopeVersion = scoped ? { expectedVersion: encounter.version } : {};
  const canControlParticipant = scoped || (scopedParticipantId === undefined && canPlayEncounterParticipant(
    participant,
    currentUserId,
    isAdministrator && (encounter.tabletop === true || encounter.adminId === currentUserId),
  ));
  const moveActions = participantId
    ? (encounter.state.actionsByParticipant[participantId]?.move ?? 0)
    : 0;

  if (
    !encounter.state.started ||
    !participantId ||
    !participant ||
    participant.kind === "object" ||
    !encounter.session ||
    !canControlParticipant
  ) {
    return null;
  }

  if (!isProne) {
    const controlsDrop = scoped ||
      getEncounterParticipantUserId(participant) === currentUserId ||
      (isAdministrator && (encounter.tabletop === true || encounter.adminId === currentUserId));
    if (
      !controlsDrop ||
      getDropProneBlockReason(encounter.state, encounter.session, participantId)
    ) {
      return null;
    }
    return (
      <div className="min-w-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isApplying || isSubmitting}
          onClick={async () => {
            setCheckResult(null);
            setIsSubmitting(true);
            try {
              await onApplyEvent({ type: "drop-prone", participantId, ...scopeVersion });
            } finally {
              setIsSubmitting(false);
            }
          }}
        >
          Deitar-se (ação livre)
        </Button>
      </div>
    );
  }

  const stand = async (method: "move" | "acrobatics" | "instant-up") => {
    if (isApplying || isSubmitting) return;
    setCheckResult(null);
    setIsSubmitting(true);
    try {
      const updated = await onApplyEvent({
        type: "stand-up",
        participantId,
        method,
        ...scopeVersion,
      });
      if (updated?.standUpCheck) {
        setCheckResult({
          check: updated.standUpCheck,
          version: updated.version,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };
  const isBusy = isApplying || isSubmitting;

  return (
    <section
      aria-label="Levantar-se de Caído"
      className="min-w-0 rounded-lg border bg-background p-3 text-foreground"
    >
      <h2 className="text-sm font-semibold">Levantar-se</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        {participant.label} está Caído. Escolha uma opção:
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isBusy || moveActions < 1}
          onClick={() => void stand("move")}
        >
          Ação de movimento
        </Button>
        {participant.standUpProfile && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => void stand("acrobatics")}
          >
            Acrobacia (ação livre, CD 20)
          </Button>
        )}
        {participant.canStandUpInstantly === true && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => void stand("instant-up")}
          >
            Instant Up (ação livre)
          </Button>
        )}
      </div>
      {moveActions < 1 && (
        <p className="mt-2 text-xs text-muted-foreground" role="status">
          Sem ação de movimento disponível neste turno.
        </p>
      )}
      {checkResult?.version === encounter.version && (
        <p
          className="mt-2 text-xs text-foreground"
          role="status"
          aria-live="polite"
        >
          Acrobacia:{" "}
          {checkResult.check.outcome === "success" ? "sucesso" : "falha"}.{" "}
          {checkResult.check.explanation}
          {checkResult.check.total === undefined
            ? ""
            : ` Resultado ${checkResult.check.d20} + ${checkResult.check.modifierTotal} = ${checkResult.check.total} contra CD ${checkResult.check.difficultyClass}.`}
        </p>
      )}
    </section>
  );
}

export interface EncounterGmAdjudicationActionProps {
  encounter: EncounterDocument;
  selectedParticipantId?: string | null;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void> | void;
  lockTarget?: boolean;
}

function GmAdjudicationSkillFields() {
  const [selectedSkill, setSelectedSkill] = useState("");
  const [selectedContextId, setSelectedContextId] = useState("");
  const contexts = listAdjudicationSkillUses(selectedSkill);
  const selectedContext = findContextualSkillUse(
    selectedSkill,
    selectedContextId,
  );

  return (
    <>
      <div className="space-y-2">
        <Label
          htmlFor="gm-adjudication-skill"
          className="text-sm font-medium text-slate-100"
        >
          Perícia
        </Label>
        <NativeSelect
          id="gm-adjudication-skill"
          required
          className="w-full"
          value={selectedSkill}
          onChange={(event) => {
            setSelectedSkill(event.target.value);
            setSelectedContextId("");
          }}
        >
          <option value="">Escolha uma perícia</option>
          {INITIAL_SKILLS.map((skill) => (
            <option key={skill.id} value={skill.id}>
              {skill.name}
            </option>
          ))}
        </NativeSelect>
      </div>

      {contexts.length > 0 && (
        <div className="space-y-2">
          <Label htmlFor="gm-adjudication-use">Uso contextual (opcional)</Label>
          <NativeSelect
            id="gm-adjudication-use"
            className="w-full"
            value={selectedContextId}
            onChange={(event) => setSelectedContextId(event.target.value)}
          >
            <option value="">Sem classificação</option>
            {contexts.map((context) => (
              <option key={context.id} value={context.id}>
                {context.label}
              </option>
            ))}
          </NativeSelect>
          {selectedContext && (
            <p className="text-xs text-slate-300">{selectedContext.guidance}</p>
          )}
        </div>
      )}
    </>
  );
}

const GM_APPROVAL_FIELD = "gm-adjudication-gm-approved";

export function EncounterGmAdjudicationAction({
  encounter,
  selectedParticipantId,
  lockTarget,
  onApplyEvent,
}: EncounterGmAdjudicationActionProps) {
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const participantId =
      (lockTarget ? selectedParticipantId : null) ??
      (
        form.elements.namedItem(
          "gm-adjudication-participant",
        ) as HTMLInputElement | null
      )?.value ?? null;
    const skillId =
      (
        form.elements.namedItem(
          "gm-adjudication-skill",
        ) as HTMLInputElement | null
      )?.value ?? null;
    const specializationRaw = (
      form.elements.namedItem(
        "gm-adjudication-specialization",
      ) as HTMLInputElement | null
    )?.value;
    // Omit key when empty so parser's requiredString branch is never hit on a blank value.
    const specialization =
      specializationRaw !== undefined && specializationRaw.trim() !== ""
        ? specializationRaw.trim()
        : undefined;
    const taskContext =
      (
        form.elements.namedItem(
          "gm-adjudication-task-context",
        ) as HTMLInputElement | null
      )?.value ?? "";
    const gmApproved = new FormData(form).has(GM_APPROVAL_FIELD);
    const resultSummary =
      (
        form.elements.namedItem(
          "gm-adjudication-result-summary",
        ) as HTMLInputElement | null
      )?.value ?? "";
    const gmDecision =
      (
        form.elements.namedItem(
          "gm-adjudication-gm-decision",
        ) as HTMLInputElement | null
      )?.value ?? "";

    const contextualUseId = (
      form.elements.namedItem("gm-adjudication-use") as HTMLSelectElement | null
    )?.value;
    const selectedContext =
      contextualUseId && skillId
        ? findContextualSkillUse(skillId, contextualUseId)
        : undefined;

    if (lockTarget && (!participantId || !encounter.state.participants[participantId])) return;
    void onApplyEvent({
      type: "gm-adjudicate-skill-check",
      participantId: participantId ?? "",
      skillId: skillId ?? "",
      ...(selectedContext === undefined
        ? {}
        : { contextualUseId: selectedContext.id }),
      specialization,
      taskContext,
      gmApproved,
      resultSummary,
      gmDecision,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label
          htmlFor="gm-adjudication-participant"
          className="text-sm font-medium text-slate-100"
        >
          Participante
        </Label>
        <NativeSelect
          id="gm-adjudication-participant"
          required
          className="w-full"
          defaultValue={selectedParticipantId ?? ""}
          disabled={lockTarget}
        >
          <option value="">Escolha um participante</option>
          {Object.values(encounter.state.participants).map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </NativeSelect>
      </div>

      <GmAdjudicationSkillFields />

      <div className="space-y-2">
        <Label
          htmlFor="gm-adjudication-specialization"
          className="text-sm font-medium text-slate-100"
        >
          Especialização
        </Label>
        <Input id="gm-adjudication-specialization" className="w-full" />
      </div>

      <div className="space-y-2">
        <Label
          htmlFor="gm-adjudication-task-context"
          className="text-sm font-medium text-slate-100"
        >
          Contexto da tarefa
        </Label>
        <Input id="gm-adjudication-task-context" required className="w-full" />
      </div>

      <div className="space-y-2">
        <Label
          htmlFor={GM_APPROVAL_FIELD}
          className="text-sm font-medium text-slate-100"
        >
          Aprovado pelo GM
        </Label>
        <div className="flex items-center space-x-2">
          <Checkbox
            id={GM_APPROVAL_FIELD}
            name={GM_APPROVAL_FIELD}
            className="h-4 w-4"
          />
          <span className="text-xs text-slate-300">Sim</span>
        </div>
      </div>

      <div className="space-y-2">
        <Label
          htmlFor="gm-adjudication-result-summary"
          className="text-sm font-medium text-slate-100"
        >
          Resumo do resultado
        </Label>
        <Input
          id="gm-adjudication-result-summary"
          required
          className="w-full"
        />
      </div>

      <div className="space-y-2">
        <Label
          htmlFor="gm-adjudication-gm-decision"
          className="text-sm font-medium text-slate-100"
        >
          Decisão do GM
        </Label>
        <Input id="gm-adjudication-gm-decision" required className="w-full" />
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" variant="default">
          Aplicar
        </Button>
      </div>
    </form>
  );
}

function getRegenerationStatuses(encounter: EncounterDocument) {
  return Object.entries(encounter.session?.participants ?? {}).flatMap(
    ([participantId, participant]) => {
      const regeneration = participant.regeneration;
      if (regeneration === undefined) return [];
      return [
        {
          participantId,
          label:
            encounter.state.participants[participantId]?.label ?? participantId,
          rank: regeneration.rank,
          persistent: regeneration.persistent === true,
          source: regeneration.source,
          sourceAvailable:
            regeneration.source === undefined ||
            regeneration.sourceAvailable === true,
          penaltyProgress: regeneration.penaltyProgress,
          conditionProgress: regeneration.conditionProgress,
        },
      ];
    },
  );
}

function EncounterToolGroup({
  title, children, restrictedTo,
}: Readonly<{ title: string; children: React.ReactNode; restrictedTo?: "Mestre" | "Admin" }>) {
  return (
    <details className="min-w-0 rounded-lg border bg-card">
      <summary className="min-h-11 cursor-pointer rounded-lg px-3 py-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <span>{title}</span>
          {restrictedTo && <EncounterGmBadge role={restrictedTo} />}
        </span>
      </summary>
      <div className="peer space-y-3 border-t p-3 empty:hidden">{children}</div>
      <p className="hidden border-t px-3 py-2 text-sm text-muted-foreground peer-empty:block">
        Nada disponível neste momento.
      </p>
    </details>
  );
}

function EncounterActionError({ message }: Readonly<{ message: string }>) {
  return (
    <p
      role="alert"
      className="break-words rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
    >
      {message}
    </p>
  );
}

export function EncounterLiveConsole({
  currentUserId,
  encounter,
  openConstructLifecycle = false,
  gmPrepPanel,
  sessionManagement,
  tabletopRoster,
  tabletopSceneControls,
  onRemoveTabletopPiece,
  tabletopPieces,
  tabletopInventory,
  tabletopDiceToken,
  onEndTabletopCombat,
  onChangeTabletopCombatMembership,
  onScopedEncounterUpdate,
  movementAndProtection,
  heroPointHistory,
  luckPanel,
  fortunePanel,
  sensoryPanel,
  counteringPanel,
  scopedCounteringPanel,
  renderScopedCounteringReaction,
  error,
  isAdministrator,
  isApplying = false,
  onApplyEvent,
  onApplyEventWithResult,
  onInterpose,
  dynamicArrayHandlers,
  onLoadPersonalPowerOptions,
  onLoadObjectPowerOptions,
  onLoadDamageAttackOptions,
  onExecuteDamageAttack,
  onLoadCureOptions,
  onExecuteCure,
  onLoadNaturalDamageRecoveryOptions,
  onExecuteNaturalDamageRecovery,
  onExecuteDemoralize,
  assessmentPanel,
  inventionPanel,
  informationPanel,
  linkedOffensePanel,
  complicationProposals,
  onLoadComplicationOptions,
  onExecuteComplication,
  onExecuteHeroPointGrant,
  onLoadNullifyAttackOptions,
  onExecuteNullifyAttack,
  onLoadNullifyAreaOptions,
  onExecuteNullifyArea,
  onLoadNullifySimultaneousOptions,
  onExecuteNullifySimultaneous,
  onLoadAfflictionAttackOptions,
  onExecuteAfflictionAttack,
  onLoadWeakenAttackOptions,
  onExecuteWeakenAttack,
  onLoadTeamDamageAttackOptions,
  onExecuteTeamDamageAttack,
  onLoadTeamAfflictionAttackOptions,
  onExecuteTeamAfflictionAttack,
  onLoadTeamWeakenAttackOptions,
  onExecuteTeamWeakenAttack,
  mapsButtonRef,
  onViewTableList,
}: EncounterLiveConsoleProps) {
  const [dockPanel, setDockPanel] = useState<"roster" | "activity" | "inventory" | "session" | "tools" | "map" | "layers" | "preferences" | null>(openConstructLifecycle ? "session" : null);
  const personalPreferences = useTabletopPersonalPreferences(encounter.tabletop ? currentUserId : undefined);
  const dice = useTabletopDice({ tableId: encounter.id, version: encounter.version, getToken: tabletopDiceToken,
    settingsOpen: dockPanel === "session", mayManage: isAdministrator });
  const applyWithDice = async (event: EncounterEventCommand) => {
    const updated = await onApplyEventWithResult(event);
    const face = updated?.standUpCheck?.d20;
    if (event.type === "stand-up" && typeof face === "number") dice.presentAuthorizedOwnRoll([face]);
    return updated;
  };
  const [playRailCollapsed, setPlayRailCollapsed] = useState(true);
  const playRailFocusHintRef = useRef<HTMLSpanElement>(null);
  const playControlsId = useId();
  const playRailToggleRef = useRef<HTMLButtonElement>(null);
  const preparationButtonRef = useRef<HTMLButtonElement>(null);
  const [playPanelDock, setPlayPanelDock] = useState<HTMLDivElement | null>(null);
  const sessionOpen = dockPanel === "session";
  const directConstructFocus = useRef(openConstructLifecycle);
  const constructLifecycleRef = useRef<HTMLElement>(null);
  const activityTriggerRef = useRef<HTMLButtonElement>(null);
  const sceneMenuRef = useRef<HTMLButtonElement>(null);
  const mobilePreferencesRef = useRef<HTMLButtonElement>(null);
  const extrasMenuRef = useRef<HTMLButtonElement>(null);
  const rosterButtonRef = useRef<HTMLButtonElement>(null);
  const mapArtControlsRef = useRef<HTMLDivElement>(null);
  const layersButtonRef = useRef<HTMLButtonElement>(null);
  const [layersTableId, setLayersTableId] = useState<string>();
  const layersOpen = dockPanel === "layers" && layersTableId === encounter.id;
  const [brushSettings, setBrushSettings] = useState<{ tableId: string; brush: MapArtBrush }>();
  const mapArtBrush = brushSettings?.tableId === encounter.id ? brushSettings.brush : defaultMapArtBrush;
  const setMapArtBrush = (brush: MapArtBrush) => setBrushSettings({ tableId: encounter.id, brush });
  const [mapArtMode, setMapArtMode] = useState<{ tableId: string; tool: MapArtTool }>();
  const mapArtTool = mapArtMode?.tableId === encounter.id ? mapArtMode.tool : null;
  const setMapArtTool = (tool: MapArtTool) => setMapArtMode({ tableId: encounter.id, tool });
  const workspaceRef = useRef<HTMLElement>(null);
  const workspaceLayout = useTabletopWorkspaceLayout(workspaceRef);
  const mobileScope = useId();
  const [mobileCursorDock, setMobileCursorDock] = useState<HTMLDivElement | null>(null);
  const [mobileAdvanceDock, setMobileAdvanceDock] = useState<HTMLDivElement | null>(null);
  const [mobileSelection, setMobileSelection] = useState<{ tableId: string; panel: TabletopMobilePanel }>();
  const mobile = encounter.tabletop === true && workspaceLayout.mobile;
  const [mobileTextDock, setMobileTextDock] = useState<HTMLDivElement | null>(null);
  const [textEditorOwner, setTextEditorOwner] = useState<{ tableId: string; editor: string }>();
  const setActiveTextEditor = useCallback((editor: string, active: boolean) => {
    setTextEditorOwner((current) => active
      ? current?.tableId === encounter.id && current.editor === editor ? current : { tableId: encounter.id, editor }
      : current?.tableId === encounter.id && current.editor === editor ? undefined : current);
  }, [encounter.id]);
  const textEditing = textEditorOwner?.tableId === encounter.id;
  const textSurface = useMemo(() => ({ mobile, dock: mobileTextDock, setActive: setActiveTextEditor }),
    [mobile, mobileTextDock, setActiveTextEditor]);
  // A nested surface owns its destination, including when the workspace
  // crosses a breakpoint while that surface is already open.
  const nestedMobileOwner: TabletopMobilePanel | null = !dockPanel ? null : dockPanel === "map" ? "camera"
    : dockPanel === "layers" ? "tools"
    : dockPanel === "inventory" || dockPanel === "preferences" ? "scene" : "play";
  const mobilePanel = mobile && !textEditing ? nestedMobileOwner ?? (mobileSelection?.tableId === encounter.id ? mobileSelection.panel : null) : null;
  const selectMobilePanel = (panel: TabletopMobilePanel | null) => {
    if (panel !== mobilePanel) setDockPanel(null);
    setMobileSelection(panel ? { tableId: encounter.id, panel } : undefined);
  };
  const closeMobilePanel = (panel: TabletopMobilePanel, restoreFocus = true) => {
    setMobileSelection((selection) => selection?.panel === panel ? undefined : selection);
    setDockPanel(null);
    if (restoreFocus) workspaceRef.current?.querySelector<HTMLElement>(`[data-tabletop-mobile-command="${panel}"]`)?.focus({ preventScroll: true });
  };
  const mobilePanelProps = (panel: TabletopMobilePanel) => mobile ? {
    id: tabletopMobilePanelId(mobileScope, panel),
    "data-mobile-panel-layout": panel,
    hidden: mobilePanel !== panel,
    inert: mobilePanel !== panel,
  } : {};

  const openDockPanel = (panel: typeof dockPanel) => {
    if (panel && mapArtTool) setMapArtTool(null);
    setDockPanel(panel);
  };
  const mapButtonRef = useRef<HTMLButtonElement>(null);
  const menuHandoff = useRef<(() => void) | null>(null);
  const playExtrasOutside = useRef(false);
  const [panelDock, setPanelDock] = useState<HTMLDivElement | null>(null);
  const handoffMenu = (openPanel: () => void) => {
    menuHandoff.current = openPanel;
  };
  const onMenuClose = (event: Event) => {
    const openPanel = menuHandoff.current;
    if (!openPanel) return;
    menuHandoff.current = null;
    event.preventDefault();
    // The menu releases its keyboard/dismissal scope before the new panel takes focus.
    openPanel();
  };
  const closeDockPanel = () => {
    setDockPanel(null);
    const trigger = (dockPanel === "map" ? mapButtonRef : extrasMenuRef).current;
    const restoreFocus = () => {
      const mobileReturn = mobile && nestedMobileOwner && workspaceRef.current?.querySelector<HTMLElement>(
        `[data-tabletop-mobile-command="${nestedMobileOwner}"]`);
      focusTabletopControl(workspaceRef.current, mobileReturn || trigger || playRailToggleRef.current);
    };
    // The inline map control never unmounts; extras must wait for the dock to release focus.
    if (dockPanel === "map") restoreFocus();
    else requestAnimationFrame(restoreFocus);
  };
  const restoreToolbarFocus = (event: Event, trigger: HTMLButtonElement | null) => {
    event.preventDefault();
    focusTabletopControl(workspaceRef.current, trigger ?? playRailToggleRef.current);
  };
  const [preparationOpen, setPreparationOpen] = useState(false);
  const [initiativeDraft, setInitiativeDraft] = useState(EMPTY_INITIATIVE_DRAFT);
  const [cloudReview, setCloudReview] = useState<{ version: number; schedules: readonly CloudAreaSchedule[] } | null>(null);
  const [openAction, setOpenAction] = useState<EncounterActionPanel | null>(
    null,
  );
  const [actionTargetId, setActionTargetId] = useState<string>();
  const [actionPowerKey, setActionPowerKey] = useState<string>();
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [actionTurn, setActionTurn] = useState<{ actorId: string; round: number; mapId: string; userId: string }>();
  const actionMatchesTurn = !actionTurn || (actionTurn.mapId === encounter.id &&
    actionTurn.userId === currentUserId && actionTurn.round === encounter.state.round &&
    actionTurn.actorId === encounter.state.activeParticipantId);
  if (!actionMatchesTurn && actionTurn) {
    setOpenAction(null);
    setActionTargetId(undefined);
    setActionTurn(undefined);
  }
  const mapSectionRef = useRef<HTMLElement>(null);
  const actionReturnRef = useRef<HTMLElement | null>(null);
  const [sheetPerspective, setSheetPerspective] = useState<{ table: string; user: string; version: number; id: string | null }>();
  const onSheetPerspectiveChange = useCallback((id: string | null | undefined) =>
    setSheetPerspective(id === undefined ? undefined : { table: encounter.id, user: currentUserId, version: encounter.version, id }),
  [encounter.id, currentUserId, encounter.version]);
  const actionPerspective = sheetPerspective?.table === encounter.id && sheetPerspective.user === currentUserId
    ? sheetPerspective.version === encounter.version ? sheetPerspective.id : null
    : undefined;
  const visualScope = JSON.stringify([encounter.id, currentUserId, isAdministrator, encounter.status]);
  const [actionSelection, setActionSelection] = useState<{ scope: string; id: string }>();
  const onSelectParticipant = useCallback((id: string | null) =>
    setActionSelection(id ? { scope: visualScope, id } : undefined), [visualScope]);
  const selectedParticipantId = actionSelection?.scope === visualScope &&
    Object.hasOwn(encounter.state.participants, actionSelection.id) ? actionSelection.id : null;
  const apply = (event: EncounterEventCommand) => {
    if (isApplying) return;
    void onApplyEvent(event);
  };
  const advance = () => {
    if (isApplying) return;
    const pending = encounter.state.cloudAreaSchedule?.pending ?? [];
    if (pending.some((entry) => entry.elevation !== undefined) && encounter.session) {
      try {
        const next = previewEncounterEvent(encounter.state, { type: "advance-turn" }).state;
        const nextKey = String(next.round) + ":" + next.activeParticipantId;
        const schedules = listElevatedCloudReviews(next, pending.filter((entry) =>
          entry.dueTurnKey === nextKey && encounter.session?.participants[entry.target.targetId] !== undefined,
        ));
        if (schedules.length > 0) {
          setCloudReview({ version: encounter.version, schedules });
          return;
        }
      } catch {
        // The authoritative command below reports normal turn restrictions.
      }
    }
    apply({ type: "advance-turn", expectedVersion: encounter.version });
  };
  const activeParticipantId = encounter.state.activeParticipantId;
  const cureActor = getEncounterActorParticipantId(encounter.state, currentUserId);
  const cureSession = encounter.session;
  const canPreviewCure = encounter.status === "active" && !!cureActor &&
    (encounter.state.actionsByParticipant[cureActor]?.standard ?? 0) > 0 &&
    !!cureSession && Object.keys(cureSession.participants).some((id) =>
      canRecoverFromOrdinaryCure(cureSession, id));
  const cureKey = JSON.stringify([encounter.id, encounter.version, currentUserId, cureActor]);
  const [curePreview, setCurePreview] = useState<{ key: string; options: EncounterCureOptions }>();
  useEffect(() => {
    if (!canPreviewCure) return;
    let cancelled = false;
    // Coalesce bursts of live map movement; an older response must never
    // enable an action against a more recent map state.
    const timer = setTimeout(() => {
      void onLoadCureOptions().then((options) => {
        if (!cancelled && options.actorId === cureActor) setCurePreview({ key: cureKey, options });
      }).catch(() => {
        if (!cancelled) setCurePreview(undefined);
      });
    }, 120);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [canPreviewCure, cureActor, cureKey, onLoadCureOptions]);
  const contextualCureOptions = canPreviewCure && curePreview?.key === cureKey ? curePreview.options : undefined;
  const [conditionPreview, setConditionPreview] = useState<{ key: string; options: MapConditionAttackOptions }>();
  const canPreviewCondition = encounter.status === "active" && encounter.state.started && !!cureActor &&
    (encounter.state.actionsByParticipant[cureActor]?.standard ?? 0) > 0;
  useEffect(() => {
    if (!canPreviewCondition) return;
    let cancelled = false;
    const timer = setTimeout(() => void Promise.allSettled([
      onLoadAfflictionAttackOptions(), onLoadWeakenAttackOptions(),
    ]).then(([affliction, weaken]) => {
      if (cancelled) return;
      setConditionPreview({ key: cureKey, options: {
        affliction: affliction.status === "fulfilled" ? affliction.value : undefined,
        weaken: weaken.status === "fulfilled" ? weaken.value : undefined,
      } });
    }), 120);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [canPreviewCondition, cureKey, onLoadAfflictionAttackOptions, onLoadWeakenAttackOptions]);
  const conditionAttackOptions = canPreviewCondition && conditionPreview?.key === cureKey
    ? conditionPreview.options : undefined;
  const trances = Object.entries(encounter.session?.participants ?? {}).flatMap(
    ([participantId, participant]) =>
      encounter.state.participants[participantId]
        ? participant.conditions
            .filter(({ conditionId }) => isEntrancedCondition(conditionId))
            .map(({ id }) => ({
              id,
              participantId,
              label: encounter.state.participants[participantId].label,
            }))
        : [],
  );
  const hasEncounterVehicleParticipants = Object.values(
    encounter.state.participants,
  ).some(
    (participant) =>
      participant.vehicleAssetId !== undefined &&
      participant.vehicleProfile?.kind === "vehicle",
  );
  const regenerationStatuses = getRegenerationStatuses(encounter);
  const automaticFirstParticipant = encounter.state.initiativeOrder
    .map((participantId) => encounter.state.participants[participantId])
    .find((participant) => participant?.initiativeCheckSkipped === true);
  const renderActionPanel = () => {
    if (!openAction) return null;

    switch (openAction) {
      case "grab-target":
        return encounter.tabletop && actionTargetId && actionTurn && canPlayParticipant(actionTurn.actorId) ? (
          <EncounterGrabAction
            key={JSON.stringify([encounter.id, actionTurn.round, actionTurn.actorId, actionTargetId])}
            encounter={encounter} locked={{ actorId: actionTurn.actorId, targetId: actionTargetId }}
            currentUserId={currentUserId} isAdministrator={isEncounterGm} isApplying={isApplying}
            onApply={onApplyEvent} onLoadPowers={onLoadPersonalPowerOptions}
          />
        ) : null;
      case "feint-target":
      case "demoralize-target": {
        if (!encounter.tabletop || !actionTargetId || !actionTurn || !canPlayParticipant(actionTurn.actorId)) return null;
        const locked = { actorId: actionTurn.actorId, targetId: actionTargetId };
        const key = JSON.stringify([encounter.id, actionTurn.round, locked.actorId, locked.targetId]);
        return openAction === "feint-target" ? (
          <EncounterFeintAction key={key} encounter={encounter} locked={locked}
            currentUserId={currentUserId} isAdministrator={isEncounterGm} isApplying={isApplying} onApply={onApplyEvent} />
        ) : onExecuteDemoralize ? (
          <EncounterDemoralizeAction key={key} encounter={encounter} locked={locked}
            refereeOptions={isEncounterGm} isApplying={isApplying} onExecute={onExecuteDemoralize} />
        ) : null;
      }
      case "scene-object-close":
        return encounter.tabletop && actionTargetId && actionTurn && canPlayParticipant(actionTurn.actorId) ? (
          <EncounterSceneObjectAction
            key={JSON.stringify([encounter.id, actionTurn.round, actionTurn.actorId, actionTargetId])}
            encounter={encounter} locked={{ actorId: actionTurn.actorId, targetId: actionTargetId }}
            refereeOptions={isEncounterGm} isApplying={isApplying} onApply={onApplyEvent}
          />
        ) : null;
      case "aid":
        return encounter.tabletop && actionTargetId && actionTurn && canPlayParticipant(actionTurn.actorId) ? (
          <EncounterAidAction
            key={JSON.stringify([encounter.id, actionTurn.round, actionTurn.actorId, actionTargetId])}
            encounter={encounter} locked={{ actorId: actionTurn.actorId, targetId: actionTargetId }}
            isApplying={isApplying} onApply={onApplyEvent}
          />
        ) : null;
      case "trip":
        return encounter.tabletop && actionTargetId && actionTurn && canPlayParticipant(actionTurn.actorId) ? (
          <EncounterTripAction
            key={JSON.stringify([encounter.id, actionTurn.round, actionTurn.actorId, actionTargetId])}
            encounter={encounter} locked={{ actorId: actionTurn.actorId, targetId: actionTargetId }}
            refereeOptions={isEncounterGm} isApplying={isApplying} onApply={onApplyEvent}
          />
        ) : null;
      case "finishing":
        return actionTargetId && actionTurn ? <EncounterMapFinishing
          key={JSON.stringify([encounter.id, actionTurn.round, actionTurn.actorId, actionTargetId])}
          encounter={encounter} actorId={actionTurn.actorId} targetId={actionTargetId}
          isReferee={isAdministrator && (encounter.tabletop || encounter.adminId === currentUserId)}
          disabled={isApplying} apply={onApplyEventWithResult}
        /> : null;
      case "wake-hearing":
        return actionTargetId && isAdministrator && (encounter.tabletop || currentUserId === encounter.adminId) ? (
          <EncounterWakeSleeper key={actionTargetId} encounter={encounter}
            targetId={actionTargetId} disabled={isApplying} onConfirm={apply} />
        ) : null;
      case "damage":
        return (
          <EncounterDamageAction
            key={`${encounter.id}:${encounter.state.round}:${encounter.state.activeParticipantId}:${actionTargetId ?? ""}`}
            encounter={encounter}
            currentUserId={currentUserId}
            isExecuting={isApplying}
            preferredTargetId={actionTargetId}
            onLoadOptions={onLoadDamageAttackOptions}
            onExecute={onExecuteDamageAttack}
          />
        );
      case "cure":
        if (actionTargetId && actionTurn) {
          return <EncounterMapCureAction
            key={JSON.stringify([encounter.id, actionTurn.round, actionTurn.actorId, actionTargetId])}
            actorName={encounter.state.participants[actionTurn.actorId]?.label ?? "Ficha ativa"}
            targetName={encounter.state.participants[actionTargetId]?.label ?? "Alvo"}
            actorId={actionTurn.actorId}
            targetId={actionTargetId}
            version={encounter.version}
            options={contextualCureOptions}
            isExecuting={isApplying}
            execute={onExecuteCure}
          />;
        }
        return (
          <EncounterCureAction
            encounter={encounter}
            currentUserId={currentUserId}
            isExecuting={isApplying}
            onLoadOptions={onLoadCureOptions}
            onExecute={onExecuteCure}
          />
        );
      case "hero-point-recovery": {
        const targetParticipantId =
          actionTargetId ?? selectedParticipantId ?? activeParticipantId;
        if (!targetParticipantId) return null;
        return (
          <EncounterHeroPointRecoveryAction
            key={targetParticipantId}
            encounter={encounter}
            currentUserId={currentUserId}
            participantId={targetParticipantId}
            scoped={encounter.tabletop && isEncounterGm && !canPlayParticipant(targetParticipantId)}
            isExecuting={isApplying}
            onApplyEvent={onApplyEvent}
          />
        );
      }
      case "complication":
        if (!isEncounterGm) return null;
        return (
          <EncounterComplicationAction
            key={actionTargetId}
            targetParticipantId={actionTargetId}
            encounter={encounter}
            isExecuting={isApplying}
            onLoadOptions={onLoadComplicationOptions}
            onExecute={onExecuteComplication}
          />
        );
      case "hero-point-grant":
        if (!isEncounterGm) return null;
        return (
          <EncounterHeroPointGrantAction
            key={actionTargetId}
            targetParticipantId={actionTargetId}
            encounter={encounter}
            isExecuting={isApplying}
            onExecute={onExecuteHeroPointGrant}
          />
        );
      case "nullify":
        return (
          <EncounterNullifyAction
            encounter={encounter}
            currentUserId={currentUserId}
            isExecuting={isApplying}
            onLoadOptions={onLoadNullifyAttackOptions}
            onExecute={onExecuteNullifyAttack}
          />
        );
      case "nullify-area":
        return (
          <EncounterNullifyAreaAction
            encounter={encounter}
            currentUserId={currentUserId}
            isExecuting={isApplying}
            onLoadOptions={onLoadNullifyAreaOptions}
            onExecute={onExecuteNullifyArea}
          />
        );
      case "nullify-simultaneous":
        return (
          <EncounterNullifySimultaneousAction
            encounter={encounter}
            currentUserId={currentUserId}
            isExecuting={isApplying}
            onLoadOptions={onLoadNullifySimultaneousOptions}
            onExecute={onExecuteNullifySimultaneous}
          />
        );
      case "team-damage":
        return (
          <EncounterTeamDamageAction
            encounter={encounter}
            currentUserId={currentUserId}
            isExecuting={isApplying}
            onLoadOptions={onLoadTeamDamageAttackOptions}
            onExecute={onExecuteTeamDamageAttack}
          />
        );
      case "team-affliction":
        return (
          <EncounterTeamAfflictionAction
            encounter={encounter}
            currentUserId={currentUserId}
            isExecuting={isApplying}
            onLoadOptions={onLoadTeamAfflictionAttackOptions}
            onExecute={onExecuteTeamAfflictionAttack}
          />
        );
      case "team-weaken":
        return (
          <EncounterTeamWeakenAction
            encounter={encounter}
            currentUserId={currentUserId}
            isExecuting={isApplying}
            onLoadOptions={onLoadTeamWeakenAttackOptions}
            onExecute={onExecuteTeamWeakenAttack}
          />
        );
      case "affliction":
      case "weaken":
        if (actionTargetId && actionTurn) {
          const isAffliction = openAction === "affliction";
          return <EncounterMapConditionAttack
            key={JSON.stringify([openAction, encounter.id, actionTurn.round, actionTurn.actorId, actionTargetId, actionPowerKey])}
            label={ENCOUNTER_ACTION_PANEL_LABELS[openAction]}
            actorId={actionTurn.actorId}
            actorName={encounter.state.participants[actionTurn.actorId]?.label ?? "Ficha ativa"}
            targetId={actionTargetId}
            targetName={encounter.state.participants[actionTargetId]?.label}
            version={encounter.version}
            isExecuting={isApplying}
            powerKey={actionPowerKey}
            load={isAffliction ? onLoadAfflictionAttackOptions : onLoadWeakenAttackOptions}
            execute={isAffliction ? onExecuteAfflictionAttack : onExecuteWeakenAttack}
          />;
        }
        return openAction === "affliction" ? (
          <EncounterAfflictionAction
            key={`${encounter.state.round}:${encounter.state.activeParticipantId}`}
            encounter={encounter}
            currentUserId={currentUserId}
            isExecuting={isApplying}
            onLoadOptions={onLoadAfflictionAttackOptions}
            onExecute={onExecuteAfflictionAttack}
          />
        ) : (
          <EncounterWeakenAction
            key={`${encounter.state.round}:${encounter.state.activeParticipantId}`}
            encounter={encounter}
            currentUserId={currentUserId}
            isExecuting={isApplying}
            onLoadOptions={onLoadWeakenAttackOptions}
            onExecute={onExecuteWeakenAttack}
          />
        );
      case "gm-adjudication":
        if (!isEncounterGm) return null;
        return (
          <EncounterGmAdjudicationAction
            encounter={encounter}
            key={actionTargetId}
            selectedParticipantId={actionTargetId ?? selectedParticipantId}
            lockTarget={Boolean(actionTargetId)}
            onApplyEvent={onApplyEvent}
          />
        );
      case "vehicle-move": {
        const pilotId = actionTurn?.actorId;
        const active = pilotId ? encounter.state.participants[pilotId] : undefined;
        if (!pilotId || pilotId !== actionTargetId || pilotId !== activeParticipantId ||
            !active || !canPlayParticipant(pilotId) || !encounter.state.started ||
            (encounter.state.actionsByParticipant[pilotId]?.move ?? 0) <= 0 ||
            active.vehicleProfile?.kind !== "vehicle") return null;
        return <div className="space-y-3">
          <p className="text-sm"><strong>{active.label}</strong> · {active.vehicleLabel ?? "Veículo"}</p>
          <EncounterVehicleMoveAction
            key={pilotId}
            encounter={encounter}
            currentUserId={currentUserId}
            participantId={pilotId}
            isExecuting={isApplying}
            onApplyEvent={onApplyEvent}
          />
        </div>;
      }
      case "move-created-object": {
        const target = actionTargetId ? encounter.state.participants[actionTargetId] : undefined;
        if (!target || !encounter.state.sustainedObjectEffects?.some((effect) =>
            effect.kind === "created" && effect.objectId === target.id)) return null;
        return <EncounterObjectPowers key={target.id} fixedTargetId={target.id}
          encounter={encounter} userId={currentUserId} isAdmin={isAdministrator} isApplying={isApplying}
          onLoad={onLoadObjectPowerOptions} onApply={onApplyEvent} />;
      }
      case "vehicle-tools": {
        const active = activeParticipantId ? encounter.state.participants[activeParticipantId] : undefined;
        const canPilot = canPlayParticipant(activeParticipantId ?? undefined);
        return (
          <div className="space-y-5">
            <EncounterVehiclePassengerAction
              encounter={encounter}
              currentUserId={currentUserId}
              isAdministrator={isAdministrator && canPilot}
              isExecuting={isApplying}
              onApplyEvent={onApplyEvent}
            />
            <EncounterVehicleDeployment
              encounter={encounter}
              currentUserId={currentUserId}
              isAdministrator={isAdministrator}
              preferredParticipantId={selectedParticipantId ?? activeParticipantId}
              isExecuting={isApplying}
              onApplyEvent={onApplyEvent}
            />
            {scopedVehicleDeploymentId && (
              <EncounterVehicleDeployment key={scopedVehicleDeploymentId} encounter={encounter}
                currentUserId={currentUserId} isAdministrator scopedParticipantId={scopedVehicleDeploymentId}
                isExecuting={isApplying} onApplyEvent={onApplyEvent} />
            )}
            {canPilot && active?.vehicleProfile?.kind === "vehicle" && encounter.state.started && (
              <p className="text-sm text-muted-foreground">Para pilotar, abra as ações da ficha ativa ou do veículo remoto no mapa.</p>
            )}
            <EncounterVehiclePursuitAction
              encounter={encounter}
              currentUserId={currentUserId}
              isAdministrator={isAdministrator && canPilot}
              isExecuting={isApplying}
              onApplyEvent={onApplyEvent}
            />
          </div>
        );
      }
    }
  };

  const actor = activeParticipantId
    ? encounter.state.participants[activeParticipantId]
    : undefined;

  const combatStarted = encounter.state.started;
  const canPrepareCombat = !encounter.tabletop || Object.values(encounter.state.participants)
    .some((participant) => participant.kind !== "object");
  const isEncounterGm = isAdministrator && (encounter.tabletop === true || encounter.adminId === currentUserId);
  const canPlayParticipant = (id: string | undefined) =>
    !!id && canPlayEncounterParticipant(encounter.state.participants[id], currentUserId, isEncounterGm);
  const scopedVehicleDeploymentId = encounter.tabletop && isEncounterGm && selectedParticipantId &&
    !canPlayParticipant(selectedParticipantId) ? selectedParticipantId : undefined;
  const hasAlternateVehicleDeployments = Boolean(scopedVehicleDeploymentId) ||
    getEncounterAlternateVehicleDeploymentCandidates(
      encounter,
      currentUserId,
      isAdministrator,
    ).length > 0;
  const { takedownWindow, redirectAttackWindow } = encounter.state;
  const scopedOfferKey = JSON.stringify([encounter.id, encounter.version, selectedParticipantId]);
  const canRequestReactionScope = encounter.tabletop && isEncounterGm && selectedParticipantId &&
    !canPlayParticipant(selectedParticipantId) &&
    Object.values(getTabletopReactionWindowActors(encounter.state, encounter.version)).includes(selectedParticipantId);
  const [reactionOffer, setReactionOffer] = useState<{ key: string; actors: Awaited<ReturnType<typeof resolveTabletopGmReactionSheets>> }>();
  useEffect(() => {
    if (!canRequestReactionScope) return;
    const abort = new AbortController();
    void resolveTabletopGmReactionSheets(encounter.id, encounter.version, abort.signal).then(
      (actors) => { if (!abort.signal.aborted) setReactionOffer({ key: scopedOfferKey, actors }); },
      () => { if (!abort.signal.aborted) setReactionOffer(undefined); },
    );
    return () => abort.abort();
  }, [canRequestReactionScope, encounter.id, encounter.version, scopedOfferKey]);
  const scopedReaction = (kind: keyof NonNullable<typeof reactionOffer>["actors"]) =>
    canRequestReactionScope && reactionOffer?.key === scopedOfferKey && reactionOffer.actors[kind] === selectedParticipantId
      ? reactionOffer.actors[kind] : undefined;
  const interpose = getInterposePanelAccess(encounter, currentUserId, isAdministrator);
  const hasInterposeReaction = Boolean(onInterpose && interpose.eligible.length > 0);
  const needsInterposeRuling = Boolean(onInterpose && interpose.pending && interpose.gm);
  const weaponDefenderId = encounter.state.defendedWeaponWindow?.defenderId;
  const hasWeaponReaction = encounter.tabletop && weaponDefenderId && canPlayParticipant(weaponDefenderId) &&
    getDefendedWeaponWindow(encounter.state, weaponDefenderId, encounter.version);
  const scopedCounteringOffer = encounter.tabletop && isEncounterGm && selectedParticipantId && !canPlayParticipant(selectedParticipantId)
    ? encounter.session?.counteringDeclarations?.find((row) => row.subjectId === selectedParticipantId &&
      isCounteringDeclarationCurrent(encounter.state, row)) : undefined;
  const hasReactionWindow = encounter.status === "active" && Boolean(
    scopedReaction("takedown-attack") || scopedReaction("redirect-attack") || scopedReaction("weapon-defense-reaction") ||
    scopedReaction("counter-disarm") ||
    hasInterposeReaction || hasWeaponReaction || (takedownWindow && canPlayParticipant(takedownWindow.actorId)) ||
    (redirectAttackWindow && canPlayParticipant(redirectAttackWindow.tricksterId))
  );
  const disarmReactionAvailable = encounter.tabletop && !isEncounterGm &&
    encounter.state.pendingDisarmCounter?.allowedVersion === encounter.version &&
    encounter.state.pendingDisarmCounter.round === encounter.state.round &&
    canPlayParticipant(encounter.state.pendingDisarmCounter.defenderId);
  const attentionLabels = [
    getVisibleExtraEffortResistanceOptions(encounter, currentUserId).length > 0 && "Resistência disponível",
    (hasReactionWindow || disarmReactionAvailable) && "Reação disponível",
    needsInterposeRuling && !hasInterposeReaction && "Interposição pendente",
    isEncounterGm && activeParticipantId && encounter.session &&
      getImposedActionConditions(encounter.session, activeParticipantId).length > 0 && "Decisão do mestre",
  ].filter(Boolean);
  const activityLabel = attentionLabels.length > 1 ? "Respostas pendentes" : attentionLabels[0] || "Atividade";
  const phaseLabel = encounter.state.started
    ? encounter.state.surpriseRound ? "Rodada de surpresa" : `Rodada ${combatRoundNumber(encounter.state)}`
    : "Cena livre";
  const turnLabel = encounter.state.started && actor ? `Vez de ${actor.label}` : undefined;
  const turnIsYours = encounter.state.started && canPlayParticipant(activeParticipantId ?? undefined);
  const togglePlayRail = () => {
    if (playRailFocusHintRef.current) playRailFocusHintRef.current.textContent = "";
    setPlayRailCollapsed((collapsed) => !collapsed);
    playRailToggleRef.current?.focus();
  };
  const viewport = () => mapSectionRef.current?.querySelector<HTMLElement>("[data-map-viewport]");
  const immersive = encounter.tabletop === true && !!onViewTableList;
  const openSceneInventory = () => openDockPanel("inventory");
  const openSceneVehicles = (trigger: HTMLButtonElement | null) => {
    actionReturnRef.current = trigger;
    setActionTargetId(undefined);
    setActionTurn(undefined);
    setOpenAction("vehicle-tools");
  };


  return (
    <TabletopWorkspaceLayout.Provider value={workspaceLayout.controls}>
    <TabletopTextEditingSurface.Provider value={textSurface}>
    <section
      ref={workspaceRef}
      data-tabletop-tray-priority={workspaceLayout.trayPriority || undefined}
      style={{
        "--tabletop-mobile-combat-height": workspaceLayout.mobileCombatHeight ? workspaceLayout.mobileCombatHeight + "px" : undefined,
        "--tabletop-mobile-feedback-height": workspaceLayout.mobileFeedbackHeight ? workspaceLayout.mobileFeedbackHeight + "px" : undefined,
        "--tabletop-visual-top-inset": workspaceLayout.visualTopInset ? workspaceLayout.visualTopInset + "px" : undefined,
        "--tabletop-keyboard-inset": workspaceLayout.keyboardInset ? workspaceLayout.keyboardInset + "px" : undefined,
        "--tabletop-command-height": workspaceLayout.commandHeight ? workspaceLayout.commandHeight + "px" : undefined,
        "--tabletop-camera-height": workspaceLayout.cameraHeight ? workspaceLayout.cameraHeight + "px" : undefined,
        "--tabletop-app-navigation-width": workspaceLayout.appNavigationWidth ? workspaceLayout.appNavigationWidth + "px" : undefined,
        "--tabletop-app-navigation-height": workspaceLayout.appNavigationHeight ? workspaceLayout.appNavigationHeight + "px" : undefined,
        "--tabletop-tray-clearance": workspaceLayout.trayClearance ? workspaceLayout.trayClearance + "px" : undefined,
        "--tabletop-group-x": workspaceLayout.group ? workspaceLayout.group.x + "px" : undefined,
        "--tabletop-group-y": workspaceLayout.group ? workspaceLayout.group.y + "px" : undefined,
        "--tabletop-group-translate": workspaceLayout.group ? "0px" : undefined,
      } as CSSProperties}
      data-encounter-workspace="true"
      data-tabletop-mobile={mobile || undefined}
      data-tabletop-text-editing={textEditing || undefined}
      onKeyDown={(event) => {
        if (!mobilePanel || event.key !== "Escape" || !(event.target instanceof Element)) return;
        if (event.defaultPrevented && !event.target.closest("[data-tabletop-mobile-command]")) return;
        if (event.target.closest('[role="dialog"],[role="menu"],input,textarea,[contenteditable]')) return;
        if (!event.target.closest("[data-mobile-panel-layout],[data-tabletop-mobile-command]")) return;
        event.preventDefault();
        closeMobilePanel(mobilePanel);
      }}
      data-immersive-tabletop={immersive || undefined}
      data-compact-play-rail={playRailCollapsed || undefined}
      className={styles.workspace + " relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"}
      aria-labelledby="encounter-title-heading"
    >
      <div className={styles.floatingDock} data-encounter-controls="true">
        {immersive && onViewTableList && <TabletopApplicationNavigation workspace={workspaceRef}
          onReturn={onViewTableList} busy={isApplying} mapsButtonRef={mapsButtonRef} />}
        {mobile && !textEditing && <TabletopMobileCommandBar scope={mobileScope} active={mobilePanel}
          toolLabel={layersOpen ? "Camadas" : mapArtTool === "draw" ? "Lápis" : mapArtTool === "text" ? "Texto"
            : mapArtTool === "pointer" ? "Ponteiro" : undefined}
          onChange={selectMobilePanel} />}
        {mobile && (isApplying || (error && !sessionOpen && !(preparationOpen && !combatStarted))) &&
          <div className={styles.mobileFeedback} data-map-control="true" data-tabletop-zone="mobile-feedback">
            {error && !sessionOpen && !(preparationOpen && !combatStarted)
              ? <EncounterActionError message={error} />
              : <p role="status">Salvando alterações.</p>}
          </div>}
        {mobile && combatStarted && <div className={styles.mobileCombat} data-map-control="true"
          data-tabletop-zone="mobile-combat" role="group" aria-label="Combate em andamento">
          <span role="status" title={turnLabel}>{turnIsYours ? "Sua vez" : turnLabel || phaseLabel}</span>
          <div ref={setMobileAdvanceDock} inert={textEditing} hidden={textEditing} />
        </div>}
        <div className={styles.topbar} role="group" aria-label="Navegação da mesa" {...mobilePanelProps("scene")}>
          <div className={styles.sceneControls} role="group" aria-label="Ferramentas da cena" data-tabletop-zone="navigation">
            {onViewTableList && !immersive && <div className={styles.controlGroup}>
              <Button ref={mapsButtonRef} type="button" variant="ghost" className={styles.dockButton}
                onClick={onViewTableList} aria-label="Voltar à lista de mesas" title="Voltar à lista de mesas">
                <Layers aria-hidden="true" /><span className={styles.controlLabel}>Mesas</span>
              </Button>
            </div>}
          {!mobile && (tabletopInventory || hasAlternateVehicleDeployments || hasEncounterVehicleParticipants) && (
            <div className={styles.controlGroup}>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button ref={sceneMenuRef} type="button" variant="ghost" className={styles.dockButton} aria-label="Cena" title="Cena">
                    <Shapes aria-hidden="true" /> <span className={styles.controlLabel}>Cena</span> <ChevronDown aria-hidden="true" className="size-3" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" sideOffset={8} collisionPadding={12} onCloseAutoFocus={onMenuClose}
                  className="data-[state=closed]:animate-none">
                  {tabletopInventory && <DropdownMenuItem className="min-h-11" onSelect={() => handoffMenu(openSceneInventory)}>
                    <Package aria-hidden="true" /> Itens da mesa
                  </DropdownMenuItem>}
                  {(hasAlternateVehicleDeployments || hasEncounterVehicleParticipants) && (
                    <DropdownMenuItem className="min-h-11" disabled={isApplying} onSelect={() => handoffMenu(() => openSceneVehicles(sceneMenuRef.current))}>
                      <Car aria-hidden="true" /> Veículos
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
          {mobile && <>
            {tabletopInventory && <Button ref={sceneMenuRef} type="button" variant="ghost" className={styles.dockButton}
              onClick={openSceneInventory}><Package aria-hidden="true" />Itens da mesa</Button>}
            {(hasAlternateVehicleDeployments || hasEncounterVehicleParticipants) &&
              <Button type="button" variant="ghost" className={styles.dockButton} disabled={isApplying}
                onClick={(event) => openSceneVehicles(event.currentTarget)}><Car aria-hidden="true" />Veículos</Button>}
            <Button ref={mobilePreferencesRef} type="button" variant="ghost" className={styles.dockButton}
              aria-label="Minhas preferências da mesa" onClick={() => openDockPanel("preferences")}>
              <SlidersHorizontal aria-hidden="true" />Preferências
            </Button>
          </>}
          </div>
        </div>
        {tabletopRoster && <Sheet open={dockPanel === "roster"} onOpenChange={(open) => setDockPanel(open ? "roster" : null)}>
          <SheetContent side="left" closeLabel="Fechar participantes" className="w-full overflow-y-auto sm:max-w-lg"
            onCloseAutoFocus={(event) => restoreToolbarFocus(event, rosterButtonRef.current)}>
            <SheetHeader>
              <SheetTitle>Participantes</SheetTitle>
              <SheetDescription>Veja quem tem acesso à mesa.</SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-6">{tabletopRoster}</div>
          </SheetContent>
        </Sheet>}
        {tabletopInventory && <Sheet open={dockPanel === "inventory"} onOpenChange={(open) => setDockPanel(open ? "inventory" : null)}>
          <SheetContent side="right" closeLabel="Fechar itens" className="w-full overflow-y-auto sm:max-w-lg"
            onCloseAutoFocus={(event) => restoreToolbarFocus(event, sceneMenuRef.current)}>
            <SheetHeader>
              <SheetTitle>Itens da mesa</SheetTitle>
              <SheetDescription>Ofereça ou receba itens da história.</SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-6">{tabletopInventory}</div>
          </SheetContent>
        </Sheet>}
        {encounter.tabletop && <Sheet open={dockPanel === "preferences"} onOpenChange={(open) => setDockPanel(open ? "preferences" : null)}>
          <SheetContent side="right" closeLabel="Fechar preferências pessoais" className="w-full overflow-y-auto sm:max-w-lg"
            onCloseAutoFocus={(event) => restoreToolbarFocus(event, mobile ? mobilePreferencesRef.current ?? extrasMenuRef.current : extrasMenuRef.current)}>
            <SheetHeader className="pr-14">
              <SheetTitle>Minhas preferências da mesa</SheetTitle>
              <SheetDescription>Estas escolhas acompanham sua conta em todas as mesas. Elas não alteram o que outras pessoas veem.</SheetDescription>
            </SheetHeader>
            <TabletopPersonalPreferencesPanel model={personalPreferences} />
          </SheetContent>
        </Sheet>}
        <Sheet open={sessionOpen} onOpenChange={(open) => setDockPanel(open ? "session" : null)}>
              <SheetContent
                side="left"
                closeLabel="Fechar sessão da mesa"
                onOpenAutoFocus={(event) => {
                  if (!directConstructFocus.current) return;
                  directConstructFocus.current = false;
                  const target = constructLifecycleRef.current;
                  if (!target) return;
                  const group = target.closest("details");
                  if (group) group.open = true;
                  event.preventDefault();
                  // The browser reveals a details body on layout; avoid focusing it while hidden.
                  requestAnimationFrame(() => {
                    if (target.isConnected) target.focus();
                  });
                }}
                onCloseAutoFocus={(event) => restoreToolbarFocus(event, extrasMenuRef.current)}
                className="w-full max-w-full overflow-y-auto sm:max-w-lg"
              >
                <SheetHeader className="pr-14">
                  <SheetTitle>Sessão da mesa</SheetTitle>
                  <SheetDescription>
                    Consulte as regras e os ajustes da sessão.
                  </SheetDescription>
                </SheetHeader>
                {error && (
                  <div className="sticky top-0 z-10 shrink-0 bg-background px-4 py-2">
                    <EncounterActionError message={error} />
                  </div>
                )}
                <div className="space-y-4 px-4 pb-6">
                  {tabletopDiceToken && <TabletopDiceOptions {...dice} />}
                  {tabletopSceneControls}
                  {sessionManagement && (
                    <EncounterToolGroup title="Histórico e dispositivos" restrictedTo="Admin">
                      {sessionManagement}
                    </EncounterToolGroup>
                  )}
                  <EncounterToolGroup title="Regras e ajustes da sessão">
                      {typeof luckPanel === "function" ? luckPanel(dice.presentAuthorizedOwnRoll) : luckPanel}
                      {fortunePanel}
                      {counteringPanel}
                      <EncounterConcentrationControls
                        encounter={encounter}
                        userId={currentUserId}
                        isAdministrator={isAdministrator}
                        isApplying={isApplying}
                        onApply={onApplyEvent}
                      />
                      {onInterpose && !encounter.state.interposeWindow && (
                        <EncounterInterposePanel
                          encounter={encounter}
                          uid={currentUserId}
                          isAdministrator={isAdministrator}
                          apply={onInterpose}
                        />
                      )}
                      <EncounterConstructLifecycle
                        panelRef={constructLifecycleRef}
                        encounter={encounter}
                        currentUserId={currentUserId}
                        isAdministrator={isAdministrator}
                        isApplying={isApplying}
                        onApplyEvent={onApplyEvent}
                      />
                  </EncounterToolGroup>
                  {isEncounterGm && (
                    <EncounterToolGroup title="Ajustes da sessão" restrictedTo="Mestre">
                      {gmPrepPanel}
                      {!encounter.tabletop && onExecuteDemoralize && canPlayParticipant(activeParticipantId ?? undefined) && (
                        <EncounterDemoralizeAction
                          key={encounter.id}
                          encounter={encounter}
                          isApplying={isApplying}
                          onExecute={onExecuteDemoralize}
                        />
                      )}
                      <EncounterEquipmentLifecycle
                        encounter={encounter}
                        isApplying={isApplying}
                        onApplyEvent={onApplyEvent}
                        onRepairAttempt={onApplyEventWithResult}
                      />
                      <EncounterMinionClassification
                        encounter={encounter} disabled={isApplying} onApply={onApplyEvent}
                      />
                      {!encounter.tabletop && <EncounterDefendedWeaponAction
                        key={`${encounter.id}:${encounter.state.defendedWeaponWindow?.allowedVersion ?? "-"}:defended-weapon`}
                        encounter={encounter}
                        isApplying={isApplying}
                        onApply={onApplyEvent}
                      />}
                      {canPlayParticipant(activeParticipantId ?? undefined) && (
                        <>
                          <EncounterSceneObjectAction
                            key={`${encounter.id}:${activeParticipantId}:scene-object`}
                            encounter={encounter}
                            isApplying={isApplying}
                            onApply={onApplyEvent}
                            rangedOnly={!!encounter.tabletop}
                          />
                          {!encounter.tabletop && <EncounterTripAction
                            key={`${encounter.id}:${activeParticipantId}:trip`}
                            encounter={encounter}
                            isApplying={isApplying}
                            onApply={onApplyEvent}
                          />}
                        </>
                      )}
                      <EncounterDisarmAction
                        canPlayParticipant={canPlayParticipant}
                        encounter={encounter}
                        isApplying={isApplying}
                        onApplyEvent={onApplyEvent}
                      />
                      <EncounterFavoredEnvironment
                        key={`${encounter.id}:${activeParticipantId}:${encounter.state.round}:environment`}
                        encounter={encounter} isApplying={isApplying} onApply={onApplyEvent}
                      />
                      <EncounterConnectedFavor
                        key={`${encounter.id}:connected-favor`}
                        encounter={encounter} isApplying={isApplying} onApply={onApplyEvent}
                      />
                      {canPlayParticipant(activeParticipantId ?? undefined) && (
                        <EncounterFascinate
                          key={`${encounter.id}:${activeParticipantId}:${encounter.state.round}:fascinate`}
                          encounter={encounter} isApplying={isApplying} onApply={onApplyEvent}
                        />
                      )}
                      <EncounterHideInPlainSight
                        key={`${encounter.id}:hide-in-plain-sight`}
                        encounter={encounter} isApplying={isApplying} onApply={onApplyEvent}
                      />
                      <EncounterSocialInteraction
                        key={`${encounter.id}:social-interaction`}
                        encounter={encounter} isApplying={isApplying} onApply={onApplyEvent}
                      />
                      <EncounterAdjudicateBenefit
                        key={`${encounter.id}:adjudicate-benefit`}
                        encounter={encounter} isApplying={isApplying} onApply={onApplyEvent}
                      />
                      <EncounterMeditativeTrance
                        key={`${encounter.id}:meditative-trance`}
                        encounter={encounter} isApplying={isApplying} onApply={onApplyEvent}
                      />
                      {canPlayParticipant(activeParticipantId ?? undefined) && (
                        <EncounterDazeAction
                          key={`${encounter.id}:${activeParticipantId}:daze`}
                          encounter={encounter} isApplying={isApplying} onApplyEvent={onApplyEvent}
                        />
                      )}
                      <EncounterTreatmentRevive
                        key={`${encounter.id}:${encounter.state.activeParticipantId ?? "-"}:revive`}
                        encounter={encounter}
                        isApplying={isApplying}
                        onApplyEvent={onApplyEvent}
                      />
                      <EncounterInanimateObjectLifecycle
                        encounter={encounter}
                        isApplying={isApplying}
                        onApplyEvent={onApplyEvent}
                      />
                    </EncounterToolGroup>
                  )}
                </div>
              </SheetContent>
            </Sheet>
            <EncounterDockPanel placement={{ slot: playPanelDock, open: dockPanel === "tools", close: closeDockPanel }}
              title="Ferramentas do encontro" closeLabel="Fechar ferramentas" role="dialog">
              <p className="px-3 py-2 text-sm text-muted-foreground">
                Consulte regras, recursos e registros sem sair do mapa.
              </p>
              <div className="space-y-3 px-3 pb-3">
                  <EncounterToolGroup title="Condições e recursos">
                    {movementAndProtection}
                    {isEncounterGm && onLoadNaturalDamageRecoveryOptions && onExecuteNaturalDamageRecovery && (
                      <details className="rounded-lg border p-3" open={recoveryOpen} onToggle={(event) => setRecoveryOpen(event.currentTarget.open)}>
                        <summary className="cursor-pointer text-sm font-medium">
                          Recuperação natural de Dano <EncounterGmBadge />
                        </summary>
                        {recoveryOpen && <div className="mt-2">
                          <EncounterNaturalDamageRecoveryAction
                            encounter={encounter}
                            isExecuting={isApplying}
                            onLoadOptions={onLoadNaturalDamageRecoveryOptions}
                            onExecute={onExecuteNaturalDamageRecovery}
                          />
                        </div>}
                      </details>
                    )}
                    {encounter.state.initiativeOrder.flatMap((participantId) => {
                      const stance = getAttackTradeoffStance(encounter.session, participantId);
                      return stance ? [
                        <div key={participantId} className="min-w-0 break-words rounded-lg border px-3 py-2">
                          <p className="text-xs text-muted-foreground">{encounter.state.participants[participantId]?.label}</p>
                          <AttackTradeoffStatus stance={stance} />
                        </div>,
                      ] : [];
                    })}
                    {regenerationStatuses.length > 0 && (
                      <section
                        aria-label="Regeneração automática"
                        className="rounded-lg border bg-card p-4 text-foreground"
                      >
                        <p className="text-sm font-semibold">Regeneração automática</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Aplica-se no fim de cada rodada de ação; 10 rodadas de ação
                          representam 1 minuto.
                        </p>
                        <ul className="mt-3 space-y-2">
                          {regenerationStatuses.map((status) => (
                            <li
                              key={status.participantId}
                              className="rounded-lg border px-2.5 py-2"
                            >
                              <span className="block truncate text-sm font-medium">
                                {status.label}
                              </span>
                              <span className="mt-1 block text-xs text-muted-foreground">
                                Graduação {status.rank} · progresso de penalidade{" "}
                                {status.penaltyProgress}/10 · progresso de condição{" "}
                                {status.conditionProgress}/10
                                {status.persistent ? " · Persistente: inclui Incurável" : ""}
                              </span>
                              {status.source !== undefined && (
                                <span className="mt-1 block text-xs text-muted-foreground">
                                  Fonte: {status.source} ·{" "}
                                  {status.sourceAvailable
                                    ? "acesso disponível"
                                    : "acesso indisponível"}
                                </span>
                              )}
                              {status.source !== undefined && isEncounterGm && (
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                  <EncounterGmBadge />
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    type="button"
                                    className="min-h-10"
                                    disabled={isApplying}
                                    aria-pressed={status.sourceAvailable}
                                    onClick={() =>
                                      apply({
                                        type: "set-regeneration-source",
                                        participantId: status.participantId,
                                        available: !status.sourceAvailable,
                                      })
                                    }
                                  >
                                    {status.sourceAvailable
                                      ? "Bloquear fonte"
                                      : "Liberar fonte"}
                                  </Button>
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}

                    {encounter.state.started && (
                      <>
                        <EncounterExtraEffortRecovery
                          key={encounter.id}
                          encounter={encounter}
                          currentUserId={currentUserId}
                          isApplying={isApplying}
                          onApplyEvent={onApplyEventWithResult}
                        />
                        {encounter.tabletop && isEncounterGm && selectedParticipantId && !canPlayParticipant(selectedParticipantId) && (
                          <EncounterExtraEffortRecovery key={`${encounter.id}:${selectedParticipantId}:fatigue`}
                            encounter={encounter} currentUserId={currentUserId} isApplying={isApplying}
                            scopedParticipantId={selectedParticipantId} onApplyEvent={onApplyEventWithResult} />
                        )}
                        {encounter.tabletop && isEncounterGm && selectedParticipantId && !canPlayParticipant(selectedParticipantId) && (
                          <EncounterHeroPointRecoveryAction key={`${encounter.id}:${selectedParticipantId}:hero-recovery`}
                            encounter={encounter} currentUserId={currentUserId} isExecuting={isApplying}
                            participantId={selectedParticipantId} scoped onApplyEvent={onApplyEvent} />
                        )}
                      </>
                    )}
                  </EncounterToolGroup>
                  {isEncounterGm && (encounter.state.started || informationPanel) && (
                    <EncounterToolGroup title="Decisões da mesa" restrictedTo="Mestre">
                      {informationPanel}
                      <EncounterPersonalPowers
                        key={`${encounter.id}:power-adjudications`}
                        encounter={encounter}
                        userId={currentUserId}
                        isAdmin={isEncounterGm}
                        isApplying={isApplying}
                        onLoad={onLoadPersonalPowerOptions}
                        onApply={onApplyEvent}
                        adjudicationOnly
                      />
                      {encounter.state.started && (
                        <>
                          <EncounterDirectAttackVisibility
                            key={`visibility:${encounter.id}`}
                            encounter={encounter}
                            disabled={isApplying}
                            apply={onApplyEvent}
                          />
                          {trances.length > 0 && (
                            <section aria-label="Personagens em transe" className="space-y-2 rounded-md border p-3">
                              <p className="text-sm">Uma ameaça óbvia encerra o transe, sem rolagem.</p>
                              {trances.map(({ id, participantId, label }) => (
                                <Button
                                  key={`${participantId}:${id}`}
                                  type="button"
                                  variant="outline"
                                  className="h-auto min-h-11 whitespace-normal text-left"
                                  disabled={isApplying}
                                  onClick={() =>
                                    apply({
                                      type: "break-entrancement-threat",
                                      participantId,
                                      conditionInstanceId: id,
                                    })
                                  }
                                >
                                  Confirmar ameaça óbvia a {label}
                                </Button>
                              ))}
                            </section>
                          )}
                        </>
                      )}
                    </EncounterToolGroup>
                  )}
                  {(assessmentPanel || linkedOffensePanel || inventionPanel || complicationProposals) && (
                    <EncounterToolGroup title="Planos e complicações">
                      {assessmentPanel}
                      {typeof inventionPanel === "function" ? inventionPanel(dice.presentAuthorizedOwnRoll) : inventionPanel}
                      {linkedOffensePanel}
                      {complicationProposals}
                    </EncounterToolGroup>
                  )}
                  {heroPointHistory && (
                    <EncounterToolGroup title="Pontos Heroicos">
                      {heroPointHistory}
                    </EncounterToolGroup>
                  )}
              </div>
            </EncounterDockPanel>
        <aside className={styles.playRail} aria-label="Jogo da mesa" data-tabletop-zone="play" inert={workspaceLayout.trayPriority} {...mobilePanelProps("play")}
          data-collapsed={!mobile && playRailCollapsed ? "true" : undefined}
          onFocus={(event) => {
            const target = event.target;
            const hint = playRailFocusHintRef.current;
            if (hint && target instanceof HTMLButtonElement &&
                event.currentTarget.contains(target) && target.matches(":focus-visible")) {
              hint.textContent = target.title || target.getAttribute("aria-label") || "";
            }
          }}
          onBlur={() => {
            if (playRailFocusHintRef.current) playRailFocusHintRef.current.textContent = "";
          }}
        >
          <div className={styles.playStatus} data-tabletop-zone="scene">
            <Button ref={playRailToggleRef} type="button" variant="ghost" className={styles.playToggle}
              aria-expanded={!playRailCollapsed} aria-controls={playControlsId}
              aria-label={playRailCollapsed ? "Expandir barra da mesa" : "Recolher barra da mesa"}
              title={playRailCollapsed ? "Expandir barra da mesa" : "Recolher barra da mesa"}
              onClick={togglePlayRail}>
              {playRailCollapsed ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
              <span className={styles.playDestinationLabel} aria-hidden="true">Recolher</span>
            </Button>
            <div className={styles.playSummary}>
              <div className={styles.playPhase} role="status">
                <span className={styles.playPhaseIcon} data-own-turn={turnIsYours || undefined}
                  title={[phaseLabel, turnIsYours ? "Sua vez" : turnLabel].filter(Boolean).join(" · ")} aria-hidden="true">
                  {encounter.state.started ? <CircleDot /> : <Map />}
                </span>
                <span className={styles.playStatusText} data-play-phase>{phaseLabel}</span>
                {turnLabel && <span className={styles.playStatusText + " " + styles.playTurnLabel} data-play-active-turn title={turnLabel}>
                  {turnIsYours ? `Sua vez · ${turnLabel}` : turnLabel}
                </span>}
              </div>
              <h1 id="encounter-title-heading" className={styles.playTitle + " " + styles.playStatusText} title={encounter.title}>
                {encounter.title}
              </h1>
              {attentionLabels.length > 0 && <p data-play-reply-cue="true"
                className={styles.playStatusText + " break-words text-xs font-medium text-primary"}>
                {activityLabel}
              </p>}
              {!mobile && <div role="status" className={styles.saveStatus} data-saving={isApplying || undefined}>
                {isApplying && <><LoaderCircle aria-hidden="true" className="size-3 shrink-0 motion-safe:animate-spin" />
                  <span className={styles.playStatusText}>Salvando alterações.</span></>}
              </div>}
            </div>
            <div ref={setPlayPanelDock} className={styles.playPanelDock} />
          </div>
          {!mobile && error && !sessionOpen && !(preparationOpen && !combatStarted) && (
            <div className={styles.dockError}><EncounterActionError message={error} /></div>
          )}
          <div className={styles.playRailControls} id={playControlsId}>
          <div className={styles.roomControls + " " + styles.controlGroup} role="group" aria-label="Pessoas e atividade" data-tabletop-zone="room">
            {tabletopRoster && (
                <Button ref={rosterButtonRef} type="button" variant="ghost" className={styles.dockButton}
                  aria-label="Participantes" title="Participantes" aria-haspopup="dialog" aria-expanded={dockPanel === "roster"}
                  onClick={() => openDockPanel("roster")}>
                  <Users aria-hidden="true" /><span className={styles.playDestinationLabel}>Participantes</span>
                </Button>
            )}
            <Button ref={activityTriggerRef} type="button" variant="ghost" className={styles.dockButton}
              onClick={() => openDockPanel("activity")} title={String(activityLabel)}
              aria-label={String(activityLabel)} aria-haspopup="dialog" aria-expanded={dockPanel === "activity"}>
              <Bell aria-hidden="true" />
              {attentionLabels.length > 0 && <span aria-hidden="true" className={styles.activityCount}>{attentionLabels.length}</span>}
              <span className={styles.playDestinationLabel} aria-hidden="true">Atividade</span>
            </Button>
            <Sheet open={dockPanel === "activity"} onOpenChange={(open) => !open && setDockPanel(null)}>
              <SheetContent side="left" closeLabel="Fechar atividade" className={styles.railSheet + " w-full overflow-y-auto sm:max-w-md"}
                onCloseAutoFocus={(event) => restoreToolbarFocus(event, activityTriggerRef.current)}>
                <SheetHeader className="pr-14">
                  <SheetTitle>Atividade</SheetTitle>
                  <SheetDescription>Reações, resistências e decisões do mestre.</SheetDescription>
                </SheetHeader>
                {dockPanel === "activity" && <section className="grid min-w-0 gap-3 px-4 pb-6" aria-label="Atualizações da mesa">
              {encounter.state.started && (
                <EncounterExtraEffortResistance
                  key={`resistance:${encounter.id}:${encounter.state.round}:${activeParticipantId}`}
                  encounter={encounter}
                  currentUserId={currentUserId}
                  isApplying={isApplying}
                  onApplyEvent={onApplyEventWithResult}
                />
              )}
              {(disarmReactionAvailable || scopedReaction("counter-disarm")) && (
                <EncounterDisarmAction
                  encounter={encounter}
                  isApplying={isApplying}
                  onApplyEvent={onApplyEvent}
                  canPlayParticipant={(id) => canPlayParticipant(id) || scopedReaction("counter-disarm") === id}
                  reactionOnly
                />
              )}
              {encounter.tabletop && (
                <EncounterDefendedWeaponAction
                  key={`${encounter.id}:${encounter.state.defendedWeaponWindow?.allowedVersion ?? "-"}:defended-weapon`}
                  encounter={encounter}
                  isApplying={isApplying}
                  onApply={onApplyEvent}
                  canPlayParticipant={(id) => canPlayParticipant(id) || scopedReaction("weapon-defense-reaction") === id}
                />
              )}
              {scopedCounteringOffer && renderScopedCounteringReaction?.({
                participantId: scopedCounteringOffer.subjectId, declarationId: scopedCounteringOffer.id,
              })}
              <EncounterAidReceipt encounter={encounter} />
              {sensoryPanel}
              {onInterpose && (hasInterposeReaction || needsInterposeRuling) && (
                <EncounterInterposePanel
                  encounter={encounter}
                  uid={currentUserId}
                  isAdministrator={isAdministrator}
                  apply={onInterpose}
                />
              )}
              <EncounterTakedownAction
                key={`${encounter.id}:${encounter.state.takedownWindow?.allowedVersion ?? "-"}:takedown`}
                encounter={encounter} currentUserId={currentUserId}
                isAdministrator={isEncounterGm && canPlayParticipant(takedownWindow?.actorId)} isApplying={isApplying} onApply={onApplyEvent}
                scopedParticipantId={scopedReaction("takedown-attack")}
              />
              <EncounterRedirectAction
                key={`${encounter.id}:${encounter.state.redirectAttackWindow?.allowedVersion ?? "-"}:redirect`}
                encounter={encounter}
                currentUserId={currentUserId}
                isAdministrator={isEncounterGm && canPlayParticipant(redirectAttackWindow?.tricksterId)}
                scopedParticipantId={scopedReaction("redirect-attack")}
                isApplying={isApplying}
                onApply={onApplyEvent}
              />
              <EncounterImmortalityPanel key={`${encounter.id}:immortality`} encounter={encounter}
                userId={currentUserId} disabled={isApplying} apply={onApplyEvent} />
              <EncounterAgencyPanel key={encounter.id} encounter={encounter} userId={currentUserId}
                isAdministrator={isAdministrator} disabled={isApplying} apply={onApplyEvent} />
                </section>}
              </SheetContent>
            </Sheet>
          </div>
        <div className={styles.turnControls}>
              <Sheet open={preparationOpen && !combatStarted} onOpenChange={(open) => {
                if (open) setDockPanel(null);
                setPreparationOpen(open);
              }}>
              {!combatStarted && canPrepareCombat && (
                <SheetTrigger asChild>
                  <Button ref={preparationButtonRef} type="button" data-primary-turn-control={isAdministrator || undefined}
                    className={styles.dockButton + " pointer-events-auto"} variant={isAdministrator ? "default" : "ghost"}
                    aria-label={isAdministrator ? "Preparar combate" : "Ver iniciativa"}
                    title={isAdministrator ? "Preparar combate · Mestre" : "Ver iniciativa"}>
                    <Flag aria-hidden="true" />
                    <span className={styles.playDestinationLabel}>{isAdministrator ? "Preparar combate" : "Ver iniciativa"}</span>
                  </Button>
                </SheetTrigger>
              )}
              <SheetContent
                side="left"
                closeLabel="Fechar preparação"
                className={styles.railSheet + " w-full overflow-y-auto sm:max-w-lg"}
                onCloseAutoFocus={(event) => {
                  if (!combatStarted) {
                    restoreToolbarFocus(event, preparationButtonRef.current);
                    return;
                  }
                  event.preventDefault();
                  setPreparationOpen(false);
                  setInitiativeDraft(EMPTY_INITIATIVE_DRAFT);
                  viewport()?.focus();
                }}
              >
                <SheetHeader className="pr-14">
                  <SheetTitle>Antes do primeiro turno</SheetTitle>
                  <div><EncounterGmBadge /></div>
                  <SheetDescription>
                    A iniciativa define quem age primeiro.
                    {isAdministrator ? " Confira a ordem e inicie quando o grupo estiver pronto." : " O mestre inicia o combate."}
                  </SheetDescription>
                </SheetHeader>
                <div className="px-4 pb-6">
                  {error && <EncounterActionError message={error} />}
                  <EncounterInitiativeSetup
                    draft={initiativeDraft}
                    setDraft={setInitiativeDraft}
                    encounter={encounter}
                    currentUserId={currentUserId}
                    isAdministrator={isAdministrator}
                    isApplying={isApplying}
                    onApplyEvent={onApplyEvent}
                  />
                </div>
              </SheetContent>
            </Sheet>
      {encounter.state.started && (
        <EncounterTurnSidebar
          advanceDock={mobile ? mobileAdvanceDock : undefined}
          floating
          rail
          onPanelOpen={() => setDockPanel(null)}
          onFocusFallback={() => focusTabletopControl(workspaceRef.current, playRailToggleRef.current)}
          initiativeTools={isEncounterGm && onEndTabletopCombat && (
            <EndTabletopCombat
              started={encounter.state.started}
              version={encounter.version}
              disabled={isApplying}
              onEnd={onEndTabletopCombat}
              onFocusScene={() => viewport()?.focus()}
            />
          )}
          initiativeNote={combatRoundNumber(encounter.state) === 1 && automaticFirstParticipant
            ? `${automaticFirstParticipant.label} age primeiro por Tomar a Iniciativa, sem rolagem.`
            : undefined}
          encounter={encounter.state}
          currentUserId={currentUserId}
          isAdministrator={isAdministrator}
          actionsRequireReferee={!!(activeParticipantId && encounter.session &&
            getImposedActionConditions(encounter.session, activeParticipantId).length)}
          canRefereeDirectedTurns={isEncounterGm}
          scopedGmActions={encounter.tabletop && isEncounterGm && actor?.characterId &&
            !canPlayParticipant(activeParticipantId ?? undefined) ? (
            <EncounterCrossAccountTurnActions
              table={encounter}
              currentUserId={currentUserId}
              selectedParticipantId={actionPerspective === undefined ? selectedParticipantId : actionPerspective}
              isGm={isEncounterGm}
              disabled={isApplying}
              apply={onApplyEvent}
              onEncounterUpdate={onScopedEncounterUpdate}
              counteringPanel={scopedCounteringPanel}
              renderPosture={(participantId) => <>
                <EncounterStandUpAction key={participantId}
                  encounter={encounter} currentUserId={currentUserId} isAdministrator={isEncounterGm}
                  scopedParticipantId={participantId} isApplying={isApplying} onApplyEvent={applyWithDice} />
                <EncounterMoveByAction key={`${participantId}:move-by`} encounter={encounter}
                  currentUserId={currentUserId} isAdministrator={isEncounterGm} scopedParticipantId={participantId}
                  isApplying={isApplying} onApply={onApplyEventWithResult} />
              </>}
              loadPersonalPowers={onLoadPersonalPowerOptions}
              executeDemoralize={onExecuteDemoralize}
              dynamicArrayHandlers={dynamicArrayHandlers}
              loadDamage={onLoadDamageAttackOptions}
              executeDamage={onExecuteDamageAttack}
              loadCure={onLoadCureOptions}
              executeCure={onExecuteCure}
              loadNullify={onLoadNullifyAttackOptions}
              executeNullify={onExecuteNullifyAttack}
              loadTeamWeaken={onLoadTeamWeakenAttackOptions}
              executeTeamWeaken={onExecuteTeamWeakenAttack}
              loadTeamAffliction={onLoadTeamAfflictionAttackOptions}
              executeTeamAffliction={onExecuteTeamAfflictionAttack}
              loadTeamDamage={onLoadTeamDamageAttackOptions}
              executeTeamDamage={onExecuteTeamDamageAttack}
              loadNullifyArea={onLoadNullifyAreaOptions}
              executeNullifyArea={onExecuteNullifyArea}
              loadNullifySimultaneous={onLoadNullifySimultaneousOptions}
              executeNullifySimultaneous={onExecuteNullifySimultaneous}
              loadWeaken={onLoadWeakenAttackOptions}
              executeWeaken={onExecuteWeakenAttack}
              loadAffliction={onLoadAfflictionAttackOptions}
              executeAffliction={onExecuteAfflictionAttack}
            />
          ) : undefined}
          surpriseMovementBlocked={Boolean(
            encounter.state.surpriseRound && activeParticipantId &&
            !canUseOpeningMovement(encounter.state, encounter.session, activeParticipantId)
          )}
          onConvertSurpriseMove={() => {
            if (activeParticipantId)
              apply({ type: "convert-action", participantId: activeParticipantId, from: "standard", to: "move", expectedVersion: encounter.version });
          }}
          onAdvance={advance}
          onDelay={() => {
            if (activeParticipantId)
              apply({ type: "delay-turn", participantId: activeParticipantId, expectedVersion: encounter.version });
          }}
          extraActions={
            <>
              {activeParticipantId === cureActor && canPreviewCondition && (
                <EncounterToolGroup title="Ações avançadas">
                  {([
                    "affliction", "weaken", "cure",
                    "nullify", "nullify-area", "nullify-simultaneous",
                    "team-damage", "team-affliction", "team-weaken",
                  ] as const).map((action) => (
                    <Button key={action} type="button" variant="outline" className="min-h-11"
                      disabled={isApplying || !activeParticipantId}
                      onClick={(event) => {
                        actionReturnRef.current = event.currentTarget;
                        setActionTargetId(undefined);
                        setActionPowerKey(undefined);
                        setActionTurn(activeParticipantId ? {
                          actorId: activeParticipantId, round: encounter.state.round,
                          mapId: encounter.id, userId: currentUserId,
                        } : undefined);
                        setOpenAction(action);
                      }}>{ENCOUNTER_ACTION_PANEL_LABELS[action]}</Button>
                  ))}
                </EncounterToolGroup>
              )}
              {activeParticipantId &&
                getEncounterParticipantUserId(
                  encounter.state.participants[activeParticipantId],
                ) === currentUserId &&
                canUseEncounterExtraAction(
                  encounter.state,
                  encounter.session,
                  activeParticipantId,
                ) && (
                  <EncounterExtraAction
                    key={`${encounter.state.round}:${activeParticipantId}`}
                    participantId={activeParticipantId}
                    round={encounter.state.round}
                    disabled={isApplying}
                    apply={onApplyEvent}
                  />
                )}
              {!encounter.tabletop && isEncounterGm && (
                <EncounterAidAction
                  key={encounter.id + ":" + activeParticipantId + ":aid"}
                  encounter={encounter}
                  isApplying={isApplying}
                  onApply={onApplyEvent}
                />
              )}
              {encounter.tabletop && !isEncounterGm && (
                <>
                  <EncounterSceneObjectAction
                    encounter={encounter}
                    isApplying={isApplying}
                    onApply={onApplyEvent}
                    refereeOptions={false}
                    rangedOnly
                  />
                  <EncounterDisarmAction
                    encounter={encounter}
                    isApplying={isApplying}
                    onApplyEvent={onApplyEvent}
                    canPlayParticipant={canPlayParticipant}
                  />
                </>
              )}
              <EncounterDefendAction
                encounter={encounter}
                currentUserId={currentUserId}
                isAdministrator={isAdministrator}
                disabled={isApplying}
                apply={onApplyEvent}
              />
              <EncounterAimAction
                encounter={encounter}
                currentUserId={currentUserId}
                isAdministrator={isAdministrator}
                isApplying={isApplying}
                onApply={onApplyEvent}
              />
              {!encounter.tabletop && <EncounterFeintAction
                key={`${encounter.id}:${activeParticipantId}`}
                encounter={encounter}
                currentUserId={currentUserId}
                isAdministrator={isAdministrator}
                isApplying={isApplying}
                onApply={onApplyEvent}
              />}
              <EncounterGrabAction
                key={`${encounter.id}:${activeParticipantId}:grab`}
                onLoadPowers={onLoadPersonalPowerOptions}
                encounter={encounter}
                currentUserId={currentUserId}
                isAdministrator={isAdministrator}
                isApplying={isApplying}
                onApply={onApplyEvent}
              />
              {onApplyEventWithResult && (
                <EncounterMoveByAction
                  key={`${encounter.id}:${encounter.state.round}:${activeParticipantId}:move-by`}
                  encounter={encounter}
                  currentUserId={currentUserId}
                  isAdministrator={isAdministrator}
                  isApplying={isApplying}
                  onApply={onApplyEventWithResult}
                />
              )}
              <EncounterDrawWeaponAction
                encounter={encounter}
                currentUserId={currentUserId}
                isAdministrator={isAdministrator}
                isApplying={isApplying}
                onApply={onApplyEvent}
              />
              <EncounterReadyAction
                key={`${encounter.id}:${activeParticipantId}:ready`}
                encounter={encounter}
                currentUserId={currentUserId}
                isAdministrator={isAdministrator}
                isApplying={isApplying}
                onApply={onApplyEvent}
              />
              <EncounterConflictManeuvers key={`${encounter.id}:${activeParticipantId}:conflict-actions`}
                encounter={encounter} userId={currentUserId} isAdministrator={isAdministrator} disabled={isApplying} apply={onApplyEvent} />
              <EncounterPersonalPowers
                key={`${encounter.id}:${activeParticipantId}:personal-powers`}
                encounter={encounter}
                userId={currentUserId}
                isAdmin={isAdministrator}
                isApplying={isApplying}
                onLoad={onLoadPersonalPowerOptions}
                onApply={onApplyEvent}
              />
              <EncounterObjectPowers
                key={`${encounter.id}:${activeParticipantId}:object-powers`}
                encounter={encounter}
                userId={currentUserId}
                isAdmin={isAdministrator}
                isApplying={isApplying}
                onLoad={onLoadObjectPowerOptions}
                onApply={onApplyEvent}
              />
              <EncounterStandUpAction
                encounter={encounter}
                currentUserId={currentUserId}
                isAdministrator={isAdministrator}
                isApplying={isApplying}
                onApplyEvent={applyWithDice}
              />
            </>
          }
          onSpendAction={(actionType) => {
            if (activeParticipantId)
              apply({
                type: "spend-action",
                participantId: activeParticipantId,
                actionType,
              });
          }}
        />
      )}
        </div>
        <div className={styles.extras} data-tabletop-zone="extras">
          <div className={styles.controlGroup}>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button ref={extrasMenuRef} type="button" variant="ghost" className={styles.dockButton} aria-label="Extras da mesa" title="Extras da mesa">
                  <Ellipsis aria-hidden="true" /><span className={styles.playDestinationLabel}>Extras</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="right" sideOffset={8} collisionPadding={12}
                onInteractOutside={() => { playExtrasOutside.current = true; }}
                onCloseAutoFocus={(event) => {
                  const outside = playExtrasOutside.current;
                  playExtrasOutside.current = false;
                  const trigger = extrasMenuRef.current;
                  if (menuHandoff.current) onMenuClose(event);
                  // Keep Radix's non-modal outside focus and regular Escape behavior.
                  // Only provide a fallback when the closing menu has lost its trigger.
                  else if (!outside && (!trigger?.isConnected || trigger.closest("[inert],[hidden]"))) {
                    restoreToolbarFocus(event, trigger);
                  }
                }}
                className="data-[state=closed]:animate-none">
                <DropdownMenuItem className="min-h-11" onSelect={() => handoffMenu(() => openDockPanel("session"))}>
                  <Layers aria-hidden="true" /> Sessão da mesa
                </DropdownMenuItem>
                <DropdownMenuItem className="min-h-11" onSelect={() => handoffMenu(() => openDockPanel("tools"))}>
                  <Wrench aria-hidden="true" /> Recursos da mesa
                </DropdownMenuItem>
                {encounter.tabletop && <DropdownMenuItem className="min-h-11" onSelect={() => handoffMenu(() => openDockPanel("preferences"))}>
                  <SlidersHorizontal aria-hidden="true" /> Minhas preferências da mesa
                </DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
          </div>
          <span ref={playRailFocusHintRef} aria-hidden="true" className={styles.compactFocusHint} />
        </aside>
        {encounter.tabletop && (
          <div ref={mapArtControlsRef} className={styles.toolRail} role="group"
            aria-label={isEncounterGm ? "Ferramentas do mapa" : "Camadas do mapa"} data-tabletop-zone="tools" inert={workspaceLayout.trayPriority} {...mobilePanelProps("tools")}>
            <TabletopMapArtControls key={encounter.id + (isEncounterGm ? ":gm" : ":view")} tableId={encounter.id} tool={mapArtTool} setTool={(tool) => {
                setMapArtTool(tool);
                if (mobile && tool !== "draw") closeMobilePanel("tools");
              }}
              brush={mapArtBrush} setBrush={setMapArtBrush} canEdit={isEncounterGm} mobile={mobile}
              layerBrowser={{ ref: layersButtonRef, open: layersOpen, toggle: () => {
                setLayersTableId(encounter.id);
                openDockPanel(layersOpen ? null : "layers");
              } }} />
            {mobile && !mapArtTool && <div ref={setMobileCursorDock} className={styles.mobileCursorControls} />}
          </div>
        )}
        <div ref={setPanelDock} className={styles.panelDock} data-tabletop-panel-dock="" data-position="camera" />
      </div>
        <section
          ref={mapSectionRef}
          aria-label="Mapa do encontro"
          className={styles.canvas + " relative isolate min-h-0 min-w-0 flex-1 overflow-hidden bg-slate-950 text-slate-100"}
          data-encounter-canvas="true"
        >
          <div aria-hidden="true" className={styles.workspaceSafeFrame} data-tabletop-safe-frame="" />
          {dice.shown && (
            // A different receipt can change the dock dimensions immediately.
            // Do not reveal it at a placement measured for its predecessor.
            <div key={dice.shown.receipt.id} data-tabletop-dice-dock={dice.shown.receipt.id} className={styles.diceDock}
              style={workspaceLayout.dice?.receipt === dice.shown.receipt.id ? { left: workspaceLayout.dice.x, top: workspaceLayout.dice.y,
                transform: `scale(${workspaceLayout.dice.scale})`, opacity: 1 } : undefined}>
              <dice.shown.Stage faces={dice.shown.receipt.faces} onSettled={dice.shown.onSettled} />
            </div>
          )}
          <EncounterSpatialPosition
            tabletopPieces={tabletopPieces}
            showObjectActionButtons={personalPreferences.showObjectActionButtons}
            mapArt={encounter.tabletop ? { tool: isEncounterGm ? mapArtTool : null, brush: mapArtBrush, stopTool: (returnFocus = true) => {
              const label = mapArtTool === "draw" ? "Lápis" : mapArtTool === "pointer" ? "Ponteiro" : mapArtTool === "text" ? "Texto" : "Cursor";
              setMapArtTool(null);
              if (returnFocus) focusTabletopControl(workspaceRef.current,
                mapArtControlsRef.current?.querySelector<HTMLButtonElement>('button[aria-label="' + label + '"]'));
            } } : undefined}
            onRemoveTabletopPiece={onRemoveTabletopPiece}
            onChangeTabletopCombatMembership={onChangeTabletopCombatMembership}
            underFloatingControls
            mobileControls={mobile ? { scope: mobileScope, panel: mobilePanel, closePanel: closeMobilePanel, cursorDock: mobileCursorDock } : undefined}
            mapSettingsControl={{ ref: mapButtonRef, open: dockPanel === "map",
              toggle: () => openDockPanel(dockPanel === "map" ? null : "map") }}
            settingsDock={{ slot: panelDock, open: dockPanel === "map", close: closeDockPanel }}
            layersControl={{ trigger: layersButtonRef, open: layersOpen, close: () => setDockPanel(null) }}
            key={encounter.id}
            encounter={encounter}
            currentUserId={currentUserId}
            isAdministrator={isAdministrator}
            isApplying={isApplying}
            onApplyEvent={onApplyEvent}
            onConfirmCanvasPosition={onApplyEventWithResult}
            onSelectParticipant={onSelectParticipant}
            onSheetPerspectiveChange={onSheetPerspectiveChange}
            isLocalMode={isLocalMode}
            allowDemoralize={!!onExecuteDemoralize}
            conditionAttackOptions={conditionAttackOptions}
            ordinaryCureTargetIds={contextualCureOptions?.cures.length
              ? new Set(contextualCureOptions.targets.map(({ participantId }) => participantId))
              : undefined}
            onOpenAction={(action, targetId, trigger, actorId, powerKey) => {
              setActionPowerKey(powerKey);
              actionReturnRef.current = trigger ?? (targetId ?
                Array.from(mapSectionRef.current?.querySelectorAll<HTMLElement>("[data-encounter-participant-id]") ?? [])
                  .find((token) => token.dataset.encounterParticipantId === targetId) ?? null : null);
              setActionTargetId(targetId);
              setActionTurn(actorId ? { actorId, round: encounter.state.round, mapId: encounter.id, userId: currentUserId } : undefined);
              setOpenAction(action);
            }}
          />
      {encounter.state.lastWakeHearing && (
        <p role="status" className={styles.sceneNotice + " pointer-events-none z-10 rounded-md border bg-background/95 px-3 py-2 text-xs shadow-sm"}>
          {encounter.state.participants[encounter.state.lastWakeHearing.participantId]?.label ?? "O personagem"}
          {encounter.state.lastWakeHearing.woke ? " acordou com o som." : " continuou dormindo."}
        </p>
      )}
      <span role="status" className="sr-only">
        {attentionLabels.join(". ")}
      </span>

        </section>

      {cloudReview && (
        <EncounterCloudAdvanceReview
          encounter={encounter} version={cloudReview.version} schedules={cloudReview.schedules}
          isGm={encounter.adminId === currentUserId}
          onClose={() => setCloudReview(null)}
          onConfirm={(review) => {
            setCloudReview(null);
            apply({ type: "advance-turn", cloudReview: review, expectedVersion: review.expectedVersion });
          }}
        />
      )}
      <Sheet
        open={openAction !== null && actionMatchesTurn}
        onOpenChange={(open) => {
          if (!open) {
            setOpenAction(null);
            setActionTargetId(undefined);
            setActionTurn(undefined);
          }
        }}
      >
        <SheetContent
          side="right"
          closeLabel="Fechar ação"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const actionTrigger = actionReturnRef.current;
            const returnTarget = actionTrigger?.isConnected && !actionTrigger.matches(":disabled")
              ? actionTrigger
              : mapSectionRef.current?.querySelector<HTMLElement>(
                  "[data-map-viewport]",
                );
            returnTarget?.focus();
          }}
          className={actionTargetId ? "w-full overflow-y-auto sm:max-w-md" : "w-full overflow-y-auto sm:max-w-2xl"}
        >
          <SheetHeader>
            <SheetTitle>
              {openAction === "damage" && actionTargetId ? "Atacar" : openAction === "cure" && actionTargetId ? "Curar" : openAction
                  ? ENCOUNTER_ACTION_PANEL_LABELS[openAction]
                  : "Ação"}
            </SheetTitle>
            <SheetDescription>
              {actionTargetId && openAction === "damage" ? "Escolha o ataque. A mesa calcula a defesa e resolve o Dano."
                : actionTargetId && openAction === "cure" ? "Você já escolheu quem vai receber a Cura."
                : "Escolha as opções da ação para aplicá-la no encontro."}
            </SheetDescription>
          </SheetHeader>
          {!actionTargetId && dynamicArrayHandlers &&
            encounter.state.activeParticipantId &&
            encounter.state.participants[encounter.state.activeParticipantId]
              ?.userId === currentUserId && (
              <div className="px-4 pb-4">
                <DynamicArrayPanel
                  key={encounter.id + ":" + encounter.state.activeParticipantId}
                  actorId={encounter.state.activeParticipantId}
                  version={encounter.version}
                  handlers={dynamicArrayHandlers}
                />
              </div>
            )}
          <div className="px-4 pb-6">{renderActionPanel()}</div>
        </SheetContent>
      </Sheet>
      {/* Keep the empty host mounted across breakpoints so a focused portal
          can hand off before its controls are removed. */}
      <div ref={setMobileTextDock} className={styles.mobileTextDock} />
    </section>
    </TabletopTextEditingSurface.Provider>
    </TabletopWorkspaceLayout.Provider>
  );
}
