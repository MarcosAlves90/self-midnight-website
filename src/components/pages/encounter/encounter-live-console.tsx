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

const PRIMARY_ACTIONS: readonly EncounterActionPanel[] = [
  "damage",
  "cure",
  "affliction",
  "weaken",
];

const ADVANCED_ACTIONS: readonly EncounterActionPanel[] = [
  "nullify",
  "nullify-area",
  "nullify-simultaneous",
  "team-damage",
  "team-affliction",
  "team-weaken",
];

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
  const [selectedParticipantId, setSelectedParticipantId] = useState<
    string | null
  >(
    encounter.state.activeParticipantId ??
      encounter.state.initiativeOrder[0] ??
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
  const selectedParticipant = selectedParticipantId
    ? encounter.state.participants[selectedParticipantId]
    : undefined;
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
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-primary">
            {encounter.title}
          </p>
          <p className="text-sm text-muted-foreground">
            Mapa compartilhado · atualização em tempo real
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border/70 bg-background/50 px-3 py-1 text-xs text-muted-foreground">
            {encounter.state.round > 0
              ? "Rodada " + encounter.state.round
              : "Pré-encontro"}
          </span>
          {isApplying && (
            <span className="text-xs text-muted-foreground">
              Sincronizando…
            </span>
          )}
        </div>
      </div>

      <nav
        aria-label="Mapas salvos"
        className="rounded-xl border border-border/70 bg-card/60 p-3"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              Mapas salvos
            </p>
            <p className="text-xs text-muted-foreground">
              Cada sessão publicada mantém seu próprio estado e pode ser
              reaberta nesta lista.
            </p>
          </div>
          {onConfigureAnother && (
            <Button
              type="button"
              variant="outline"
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
              className="sm:max-w-sm"
            />
            <Button type="submit" variant="outline" disabled={isDuplicating}>
              {isDuplicating ? "Duplicando…" : "Duplicar mapa"}
            </Button>
          </form>
        )}
        <div
          className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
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
                    : "border-border/70 hover:border-primary/50")
                }
                onClick={() => onSelectMap?.(map.id)}
              >
                <span className="block truncate text-sm font-medium">
                  {map.title}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {map.state.initiativeOrder.length} participantes · rodada{" "}
                  {map.state.round}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)]">
        <main className="min-w-0 space-y-4">
          <EncounterSpatialPosition
            key={encounter.version}
            encounter={encounter}
            isAdministrator={isAdministrator}
            isApplying={isApplying}
            onApplyEvent={onApplyEvent}
            onSelectParticipant={setSelectedParticipantId}
            onOpenAction={setOpenAction}
          />

          <section className="rounded-xl border border-border/70 bg-card/60 p-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold">Ações contextuais</h2>
                <p className="text-xs text-muted-foreground">
                  Abra a ação junto ao token ou escolha uma ação do encontro. O
                  motor continua validando ator, alvo e recursos.
                </p>
              </div>
              {selectedParticipant && (
                <span className="text-xs text-primary">
                  Contexto: {selectedParticipant.label}
                </span>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {PRIMARY_ACTIONS.map((action) => (
                <Button
                  key={action}
                  type="button"
                  variant={openAction === action ? "default" : "outline"}
                  onClick={() => setOpenAction(action)}
                >
                  {ENCOUNTER_ACTION_PANEL_LABELS[action]}
                </Button>
              ))}
              <details className="relative">
                <summary className="flex h-9 cursor-pointer list-none items-center rounded-md border border-border px-3 text-sm font-medium transition hover:bg-muted">
                  Mais ações
                </summary>
                <div className="absolute left-0 top-11 z-30 grid min-w-56 gap-1 rounded-lg border border-border bg-popover p-2 shadow-xl">
                  {ADVANCED_ACTIONS.map((action) => (
                    <button
                      key={action}
                      type="button"
                      className="rounded-md px-3 py-2 text-left text-sm hover:bg-muted"
                      onClick={() => setOpenAction(action)}
                    >
                      {ENCOUNTER_ACTION_PANEL_LABELS[action]}
                    </button>
                  ))}
                </div>
              </details>
            </div>
          </section>
        </main>

        <aside className="space-y-4 xl:sticky xl:top-4">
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
          <div className="rounded-xl border border-border/70 bg-card/60 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              Estado da sessão
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-md border border-border/60 bg-muted/20 p-2">
                <span className="block text-xs text-muted-foreground">
                  Participantes
                </span>
                <span className="font-mono">
                  {encounter.state.initiativeOrder.length}
                </span>
              </div>
              <div className="rounded-md border border-border/60 bg-muted/20 p-2">
                <span className="block text-xs text-muted-foreground">
                  Versão
                </span>
                <span className="font-mono">{encounter.version}</span>
              </div>
            </div>
          </div>
        </aside>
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
