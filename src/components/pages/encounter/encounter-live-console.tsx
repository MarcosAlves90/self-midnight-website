"use client";

import type { EncounterEvent } from "@/modules/encounter-state";
import type {
  EncounterAfflictionAttackSummary,
  EncounterDamageAttackSummary,
  EncounterWeakenAttackSummary,
} from "@/modules/encounter-session-state";
import type {
  EncounterAfflictionAttackOptions,
  EncounterDamageAttackOptions,
  EncounterDocument,
  ExecuteEncounterAfflictionAttackInput,
  ExecuteEncounterDamageAttackInput,
  EncounterWeakenAttackOptions,
  ExecuteEncounterWeakenAttackInput,
} from "@/services/repository/encounter-repo";
import { EncounterTurnView, type SpendableAction } from "./encounter-console";
import { EncounterDamageAction } from "./encounter-damage-action";
import { EncounterAfflictionAction } from "./encounter-affliction-action";
import { EncounterWeakenAction } from "./encounter-weaken-action";

export interface EncounterLiveConsoleProps {
  currentUserId: string;
  encounter: EncounterDocument;
  error?: string | null;
  isAdministrator: boolean;
  isApplying?: boolean;
  onApplyEvent: (event: EncounterEvent) => Promise<void>;
  onLoadDamageAttackOptions: () => Promise<EncounterDamageAttackOptions>;
  onExecuteDamageAttack: (
    input: ExecuteEncounterDamageAttackInput,
  ) => Promise<EncounterDamageAttackSummary>;
  onLoadAfflictionAttackOptions: () => Promise<EncounterAfflictionAttackOptions>;
  onExecuteAfflictionAttack: (
    input: ExecuteEncounterAfflictionAttackInput,
  ) => Promise<EncounterAfflictionAttackSummary>;
  onLoadWeakenAttackOptions: () => Promise<EncounterWeakenAttackOptions>;
  onExecuteWeakenAttack: (
    input: ExecuteEncounterWeakenAttackInput,
  ) => Promise<EncounterWeakenAttackSummary>;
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
  onLoadAfflictionAttackOptions,
  onExecuteAfflictionAttack,
  onLoadWeakenAttackOptions,
  onExecuteWeakenAttack,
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
      <EncounterDamageAction
        encounter={encounter}
        currentUserId={currentUserId}
        isExecuting={isApplying}
        onLoadOptions={onLoadDamageAttackOptions}
        onExecute={onExecuteDamageAttack}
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
