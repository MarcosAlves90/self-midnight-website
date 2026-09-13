"use client";

import type { EncounterEvent } from "@/modules/encounter-state";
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
} from "@/modules/encounter-session-state";
import type {
  EncounterAfflictionAttackOptions,
  EncounterCureOptions,
  EncounterDamageAttackOptions,
  EncounterDocument,
  EncounterNullifyAttackOptions,
  EncounterNullifyAreaOptions,
  EncounterNullifySimultaneousOptions,
  ExecuteEncounterAfflictionInput,
  ExecuteEncounterCureInput,
  ExecuteEncounterDamageInput,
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
import { EncounterTurnView, type SpendableAction } from "./encounter-console";
import { EncounterDamageAction } from "./encounter-damage-action";
import { EncounterCureAction } from "./encounter-cure-action";
import { EncounterNullifyAction } from "./encounter-nullify-action";
import { EncounterNullifyAreaAction } from "./encounter-nullify-area-action";
import { EncounterNullifySimultaneousAction } from "./encounter-nullify-simultaneous-action";
import { EncounterAfflictionAction } from "./encounter-affliction-action";
import { EncounterTeamDamageAction } from "./encounter-team-damage-action";
import { EncounterTeamAfflictionAction } from "./encounter-team-affliction-action";
import { EncounterTeamWeakenAction } from "./encounter-team-weaken-action";
import { EncounterWeakenAction } from "./encounter-weaken-action";
import { EncounterSpatialPosition } from "./encounter-spatial-position";

export interface EncounterLiveConsoleProps {
  currentUserId: string;
  encounter: EncounterDocument;
  error?: string | null;
  isAdministrator: boolean;
  isApplying?: boolean;
  onApplyEvent: (event: EncounterEvent) => Promise<void>;
  onLoadDamageAttackOptions: () => Promise<EncounterDamageAttackOptions>;
  onExecuteDamageAttack: (
    input: ExecuteEncounterDamageInput,
  ) => Promise<EncounterDamageSummary>;
  onLoadCureOptions: () => Promise<EncounterCureOptions>;
  onExecuteCure: (
    input: ExecuteEncounterCureInput,
  ) => Promise<EncounterCureSummary>;
  onLoadNullifyAttackOptions: () => Promise<EncounterNullifyAttackOptions>;
  onExecuteNullifyAttack: (
    input: ExecuteEncounterNullifyInput,
  ) => Promise<EncounterNullifySummary>;
  onLoadNullifyAreaOptions: () => Promise<EncounterNullifyAreaOptions>;
  onExecuteNullifyArea: (
    input: ExecuteEncounterNullifyAreaInput,
  ) => Promise<EncounterNullifyAreaSummary>;
  onLoadNullifySimultaneousOptions: () => Promise<EncounterNullifySimultaneousOptions>;
  onExecuteNullifySimultaneous: (
    input: ExecuteEncounterNullifySimultaneousInput,
  ) => Promise<EncounterNullifySimultaneousSummary>;
  onLoadAfflictionAttackOptions: () => Promise<EncounterAfflictionAttackOptions>;
  onExecuteAfflictionAttack: (
    input: ExecuteEncounterAfflictionInput,
  ) => Promise<
    | EncounterAfflictionAttackSummary
    | EncounterAfflictionAreaSummary
    | EncounterAfflictionMultiattackSummary
    | EncounterAfflictionSplitSummary
  >;
  onLoadWeakenAttackOptions: () => Promise<EncounterWeakenAttackOptions>;
  onExecuteWeakenAttack: (
    input: ExecuteEncounterWeakenInput,
  ) => Promise<
    | EncounterWeakenAttackSummary
    | EncounterWeakenMultiattackSummary
    | EncounterWeakenSplitSummary
  >;
  onLoadTeamDamageAttackOptions: () => Promise<EncounterTeamDamageAttackOptions>;
  onExecuteTeamDamageAttack: (
    input: ExecuteEncounterTeamDamageInput,
  ) => Promise<EncounterTeamDamageSummary>;
  onLoadTeamAfflictionAttackOptions: () => Promise<EncounterTeamAfflictionAttackOptions>;
  onExecuteTeamAfflictionAttack: (
    input: ExecuteEncounterTeamAfflictionInput,
  ) => Promise<EncounterTeamAfflictionSummary>;
  onLoadTeamWeakenAttackOptions: () => Promise<EncounterTeamWeakenAttackOptions>;
  onExecuteTeamWeakenAttack: (
    input: ExecuteEncounterTeamWeakenInput,
  ) => Promise<EncounterTeamWeakenSummary>;
  onConfigureAnother?: () => void;
}

export function EncounterLiveConsole({
  currentUserId,
  encounter,
  error,
  isAdministrator,
  isApplying = false,
  onApplyEvent,
  onLoadDamageAttackOptions,
  onExecuteDamageAttack,
  onLoadCureOptions,
  onExecuteCure,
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
  onConfigureAnother,
}: EncounterLiveConsoleProps) {
  const apply = (event: EncounterEvent) => {
    if (isApplying) return;
    void onApplyEvent(event);
  };
  const activeParticipantId = encounter.state.activeParticipantId;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-primary">
            {encounter.title}
          </p>
          <p className="text-sm text-muted-foreground">
            Sessão compartilhada · atualização em tempo real
          </p>
        </div>
        {isApplying && (
          <span className="text-xs text-muted-foreground">Sincronizando…</span>
        )}
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      <EncounterTurnView
        encounter={encounter.state}
        currentUserId={currentUserId}
        isAdministrator={isAdministrator}
        onAdvance={() => apply({ type: "advance-turn" })}
        onDelay={() => {
          if (activeParticipantId) {
            apply({ type: "delay-turn", participantId: activeParticipantId });
          }
        }}
        onReset={onConfigureAnother}
        onSpendAction={(actionType: SpendableAction) => {
          if (activeParticipantId) {
            apply({
              type: "spend-action",
              participantId: activeParticipantId,
              actionType,
            });
          }
        }}
      />
      <EncounterSpatialPosition
        key={encounter.version}
        encounter={encounter}
        isAdministrator={isAdministrator}
        isApplying={isApplying}
        onApplyEvent={onApplyEvent}
      />
      <EncounterDamageAction
        encounter={encounter}
        currentUserId={currentUserId}
        isExecuting={isApplying}
        onLoadOptions={onLoadDamageAttackOptions}
        onExecute={onExecuteDamageAttack}
      />
      <EncounterCureAction
        encounter={encounter}
        currentUserId={currentUserId}
        isExecuting={isApplying}
        onLoadOptions={onLoadCureOptions}
        onExecute={onExecuteCure}
      />
      <EncounterNullifyAction
        encounter={encounter}
        currentUserId={currentUserId}
        isExecuting={isApplying}
        onLoadOptions={onLoadNullifyAttackOptions}
        onExecute={onExecuteNullifyAttack}
      />
      <EncounterNullifyAreaAction
        encounter={encounter}
        currentUserId={currentUserId}
        isExecuting={isApplying}
        onLoadOptions={onLoadNullifyAreaOptions}
        onExecute={onExecuteNullifyArea}
      />
      <EncounterNullifySimultaneousAction
        encounter={encounter}
        currentUserId={currentUserId}
        isExecuting={isApplying}
        onLoadOptions={onLoadNullifySimultaneousOptions}
        onExecute={onExecuteNullifySimultaneous}
      />
      <EncounterTeamDamageAction
        encounter={encounter}
        currentUserId={currentUserId}
        isExecuting={isApplying}
        onLoadOptions={onLoadTeamDamageAttackOptions}
        onExecute={onExecuteTeamDamageAttack}
      />
      <EncounterTeamAfflictionAction
        encounter={encounter}
        currentUserId={currentUserId}
        isExecuting={isApplying}
        onLoadOptions={onLoadTeamAfflictionAttackOptions}
        onExecute={onExecuteTeamAfflictionAttack}
      />
      <EncounterTeamWeakenAction
        encounter={encounter}
        currentUserId={currentUserId}
        isExecuting={isApplying}
        onLoadOptions={onLoadTeamWeakenAttackOptions}
        onExecute={onExecuteTeamWeakenAttack}
      />
      <EncounterAfflictionAction
        encounter={encounter}
        currentUserId={currentUserId}
        isExecuting={isApplying}
        onLoadOptions={onLoadAfflictionAttackOptions}
        onExecute={onExecuteAfflictionAttack}
      />
      <EncounterWeakenAction
        encounter={encounter}
        currentUserId={currentUserId}
        isExecuting={isApplying}
        onLoadOptions={onLoadWeakenAttackOptions}
        onExecute={onExecuteWeakenAttack}
      />
    </div>
  );
}
