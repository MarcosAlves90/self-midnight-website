"use client";

import { useState, type FormEvent } from "react";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import {
  ENCOUNTER_ACTION_PANEL_LABELS,
  EncounterSpatialPosition,
  type EncounterActionPanel,
} from "./encounter-spatial-position";

export interface EncounterLiveConsoleProps {
  currentUserId: string;
  encounter: EncounterDocument;
  availableMaps?: readonly EncounterDocument[];
  error?: string | null;
  isAdministrator: boolean;
  isApplying?: boolean;
  isDuplicating?: boolean;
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
  onSelectMap?: (mapId: string) => void;
  onDuplicateMap?: (title: string) => Promise<void>;
  onConfigureAnother?: () => void;
}

export function EncounterLiveConsole({
  currentUserId,
  encounter,
  availableMaps,
  error,
  isAdministrator,
  isApplying = false,
  isDuplicating = false,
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
  onSelectMap,
  onDuplicateMap,
  onConfigureAnother,
}: EncounterLiveConsoleProps) {
  const [openAction, setOpenAction] = useState<EncounterActionPanel | null>(
    null,
  );
  const [duplicateTitle, setDuplicateTitle] = useState("");
  const apply = (event: EncounterEvent) => {
    if (isApplying) return;
    void onApplyEvent(event);
  };
  const activeParticipantId = encounter.state.activeParticipantId;
  const maps =
    availableMaps && availableMaps.length > 0 ? availableMaps : [encounter];
  const submitDuplicate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!onDuplicateMap || isDuplicating) return;
    const title = duplicateTitle.trim() || `${encounter.title} — cópia`;
    void onDuplicateMap(title)
      .then(() => setDuplicateTitle(""))
      .catch(() => undefined);
  };

  const renderActionPanel = () => {
    if (!openAction) return null;

    switch (openAction) {
      case "damage":
        return (
          <EncounterDamageAction
            encounter={encounter}
            currentUserId={currentUserId}
            isExecuting={isApplying}
            onLoadOptions={onLoadDamageAttackOptions}
            onExecute={onExecuteDamageAttack}
          />
        );
      case "cure":
        return (
          <EncounterCureAction
            encounter={encounter}
            currentUserId={currentUserId}
            isExecuting={isApplying}
            onLoadOptions={onLoadCureOptions}
            onExecute={onExecuteCure}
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
        return (
          <EncounterAfflictionAction
            encounter={encounter}
            currentUserId={currentUserId}
            isExecuting={isApplying}
            onLoadOptions={onLoadAfflictionAttackOptions}
            onExecute={onExecuteAfflictionAttack}
          />
        );
      case "weaken":
        return (
          <EncounterWeakenAction
            encounter={encounter}
            currentUserId={currentUserId}
            isExecuting={isApplying}
            onLoadOptions={onLoadWeakenAttackOptions}
            onExecute={onExecuteWeakenAttack}
          />
        );
    }
  };

  return (
    <div
      className="relative -mx-4 -mb-4 flex h-[calc(100svh-4rem)] min-h-[28rem] min-w-0 flex-1 overflow-hidden bg-slate-950/95"
      data-encounter-canvas="true"
    >
      <EncounterSpatialPosition
        key={encounter.id}
        encounter={encounter}
        isAdministrator={isAdministrator}
        isApplying={isApplying}
        onApplyEvent={onApplyEvent}
        onOpenAction={setOpenAction}
      />

      <div className="pointer-events-none absolute inset-0 z-30">
        <header className="pointer-events-auto absolute left-3 right-3 top-3 flex items-start justify-between gap-3 rounded-xl border border-primary/20 bg-slate-950/85 px-3 py-2 shadow-lg backdrop-blur sm:left-4 sm:right-4 sm:px-4 sm:py-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-mono uppercase tracking-[0.2em] text-primary">
              {encounter.title}
            </p>
            <p className="truncate text-xs text-slate-300/80">
              Mapa compartilhado · atualização em tempo real
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            <span className="rounded-full border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-xs text-slate-300">
              {encounter.state.round > 0
                ? "Rodada " + encounter.state.round
                : "Pré-encontro"}
            </span>
            {isApplying && (
              <span className="text-xs text-slate-300" aria-live="polite">
                Sincronizando…
              </span>
            )}
          </div>
        </header>

        <details className="pointer-events-auto absolute left-3 top-20 z-40 w-[min(24rem,calc(100vw-1.5rem))] rounded-xl border border-slate-700 bg-slate-950/90 text-slate-100 shadow-xl backdrop-blur sm:left-4">
          <summary className="cursor-pointer list-none px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:px-4">
            Mapas e sessão
          </summary>
          <div className="max-h-[min(70vh,38rem)] overflow-y-auto border-t border-slate-800 p-3 sm:p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                  Mapas salvos
                </p>
                <p className="mt-1 text-xs text-slate-300/80">
                  Troque de sessão sem reduzir a área útil do canvas.
                </p>
              </div>
              {onConfigureAnother && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onConfigureAnother}
                >
                  Novo mapa
                </Button>
              )}
            </div>
            {onDuplicateMap && (
              <form
                className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
                onSubmit={submitDuplicate}
              >
                <label htmlFor="duplicate-map-title" className="sr-only">
                  Nome do mapa duplicado
                </label>
                <Input
                  id="duplicate-map-title"
                  value={duplicateTitle}
                  onChange={(event) => setDuplicateTitle(event.target.value)}
                  placeholder={`${encounter.title} — cópia`}
                  disabled={isDuplicating}
                  className="border-slate-700 bg-slate-900/80 sm:max-w-sm"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  disabled={isDuplicating}
                >
                  {isDuplicating ? "Duplicando…" : "Duplicar mapa"}
                </Button>
              </form>
            )}
            <div
              className="mt-3 grid gap-2 sm:grid-cols-2"
              role="tablist"
              aria-label="Selecionar mapa salvo"
            >
              {maps.map((map) => {
                const isCurrent = map.id === encounter.id;
                return (
                  <button
                    key={map.id}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    className={
                      "rounded-lg border px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary " +
                      (isCurrent
                        ? "border-primary bg-primary/10"
                        : "border-slate-700 hover:border-primary/50")
                    }
                    onClick={() => onSelectMap?.(map.id)}
                  >
                    <span className="block truncate text-sm font-medium">
                      {map.title}
                    </span>
                    <span className="block text-xs text-slate-300/70">
                      {map.state.initiativeOrder.length} participantes · rodada{" "}
                      {map.state.round}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </details>

        {error && (
          <p
            role="alert"
            className="pointer-events-auto absolute right-3 top-20 max-w-[min(28rem,calc(100vw-1.5rem))] rounded-md border border-destructive/40 bg-destructive/90 px-3 py-2 text-sm text-destructive-foreground shadow-lg sm:right-4"
          >
            {error}
          </p>
        )}

        <details className="pointer-events-auto absolute bottom-3 right-3 z-40 w-[min(26rem,calc(100vw-1.5rem))] rounded-xl border border-slate-700 bg-slate-950/90 text-slate-100 shadow-xl backdrop-blur sm:bottom-4 sm:right-4">
          <summary className="cursor-pointer list-none px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:px-4">
            Turno de {encounter.state.activeParticipantId ?? "—"} · Rodada{" "}
            {encounter.state.round}
          </summary>
          <div className="max-h-[min(70vh,42rem)] overflow-y-auto border-t border-slate-800 p-3 sm:p-4">
            <EncounterTurnView
              encounter={encounter.state}
              currentUserId={currentUserId}
              isAdministrator={isAdministrator}
              onAdvance={() => apply({ type: "advance-turn" })}
              onDelay={() => {
                if (activeParticipantId) {
                  apply({
                    type: "delay-turn",
                    participantId: activeParticipantId,
                  });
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
            <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                Estado da sessão
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-md border border-slate-800 bg-slate-950/60 p-2">
                  <span className="block text-xs text-slate-300/70">
                    Participantes
                  </span>
                  <span className="font-mono">
                    {encounter.state.initiativeOrder.length}
                  </span>
                </div>
                <div className="rounded-md border border-slate-800 bg-slate-950/60 p-2">
                  <span className="block text-xs text-slate-300/70">
                    Versão
                  </span>
                  <span className="font-mono">{encounter.version}</span>
                </div>
              </div>
            </div>
          </div>
        </details>
      </div>

      <Sheet
        open={openAction !== null}
        onOpenChange={(open) => {
          if (!open) setOpenAction(null);
        }}
      >
        <SheetContent
          side="right"
          className="w-full overflow-y-auto sm:max-w-2xl"
        >
          <SheetHeader>
            <SheetTitle>
              {openAction ? ENCOUNTER_ACTION_PANEL_LABELS[openAction] : "Ação"}
            </SheetTitle>
            <SheetDescription>
              Ação aberta a partir do contexto visual do mapa. As regras e
              autorizações permanecem no domínio do encontro.
            </SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">{renderActionPanel()}</div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
