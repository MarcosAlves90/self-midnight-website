import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { Shield } from "lucide-react";
import { isLocalMode } from "@/lib/runtime-mode";
import { resolveTabletopGmActiveSheet } from "@/lib/tabletop-account-client";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterCureOptions, EncounterDamageAttackOptions, EncounterDocument, ExecuteEncounterCureInput, ExecuteEncounterDamageInput } from "@/services/repository/encounter-repo";
import type { EncounterCureSummary, EncounterDamageSummary } from "@/modules/encounter-session-state";
import { EncounterLinkedOffense } from "./encounter-linked-offense";
import { EncounterObjectPowers } from "./encounter-object-powers";
import { EncounterDrawWeaponAction } from "./encounter-draw-weapon-action";
import { EncounterExtraAction } from "./encounter-extra-action";
import { canUseEncounterExtraAction } from "@/modules/encounter-session-state/application/resolve-encounter-extra-action";
import { EncounterAimAction } from "./encounter-aim-action";
import { EncounterDefendAction } from "./encounter-defend-action";
import { EncounterPersonalPowers } from "./encounter-personal-powers";
import { EncounterDamageAction } from "./encounter-damage-action";
import { EncounterCureAction } from "./encounter-cure-action";
import { EncounterAfflictionAction } from "./encounter-affliction-action";
import { EncounterWeakenAction } from "./encounter-weaken-action";
import { EncounterNullifySimultaneousAction } from "./encounter-nullify-simultaneous-action";
import { EncounterNullifyAreaAction } from "./encounter-nullify-area-action";
import { EncounterTeamDamageAction } from "./encounter-team-damage-action";
import { EncounterTeamAfflictionAction } from "./encounter-team-affliction-action";
import { EncounterTeamWeakenAction } from "./encounter-team-weaken-action";
import { EncounterFeintAction } from "./encounter-feint-action";
import { EncounterGrabAction } from "./encounter-grab-action";
import { EncounterReadyAction } from "./encounter-ready-action";
import { EncounterNullifyAction } from "./encounter-nullify-action";
import { EncounterConcentrationControls } from "./encounter-concentration-controls";
import { DynamicArrayPanel, type DynamicArrayPanelHandlers } from "./dynamic-array-panel";
import { EncounterDisarmAction } from "./encounter-disarm-action";
import { EncounterAidAction } from "./encounter-aid-action";
import { EncounterTripAction } from "./encounter-trip-action";
import { EncounterSceneObjectAction } from "./encounter-scene-object-action";
import { EncounterDemoralizeAction } from "./encounter-demoralize-action";
import { EncounterVehicleMoveAction } from "./encounter-vehicle-move-action";
import { EncounterVehiclePassengerAction } from "./encounter-vehicle-passenger-action";
import { EncounterVehiclePursuitAction } from "./encounter-vehicle-pursuit-action";
import { EncounterConflictManeuvers } from "./encounter-conflict-maneuvers";
import { EncounterMovementEffectControls } from "./encounter-movement-effect-controls";
import { EncounterProtectionControls } from "./encounter-protection-controls";
import { Button } from "@/components/ui/button";
import { canTakeInitiativeTurn } from "@/modules/encounter-state/domain/scene-summon-readiness";
import { canUseOpeningMovement } from "@/modules/encounter-state/domain/surprise-round";
import type { EncounterPersonalPowerOptions } from "@/modules/encounter-session-state/application/personal-power-options";
import { canPlayEncounterParticipant } from "./encounter-ui";

type ScopedOptions<T> = (version: number) => T extends { onLoadOptions: () => infer R } ? R : never;
type ScopedCommand<T> = T extends { onExecute: (input: infer I) => infer R } ? (input: I, version: number) => R : never;

function SheetActionDetails({ title, children }: { title: string; children: () => ReactNode }) {
  const [open, setOpen] = useState(false);
  return <details className="min-w-0 rounded-md border px-3 py-2" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-sm font-medium">{title}</summary>
    {open && children()}
  </details>;
}

/** Options are scoped to the selected active sheet and table version. */
export function EncounterCrossAccountTurnActions({
  table, currentUserId, selectedParticipantId, isGm, disabled, apply, counteringPanel, loadPersonalPowers, loadDamage, executeDamage, loadCure, executeCure,
  loadAffliction, executeAffliction, loadWeaken, executeWeaken, loadNullify, executeNullify,
  loadTeamWeaken, executeTeamWeaken,
  loadTeamAffliction, executeTeamAffliction,
  loadTeamDamage, executeTeamDamage,
  loadNullifySimultaneous, executeNullifySimultaneous, loadNullifyArea, executeNullifyArea, dynamicArrayHandlers, onEncounterUpdate, renderPosture, executeDemoralize,
}: {
  table: EncounterDocument;
  currentUserId: string;
  selectedParticipantId: string | null;
  isGm: boolean;
  disabled: boolean;
  counteringPanel?: ReactNode;
  apply: (action: EncounterEventCommand) => Promise<void>;
  loadPersonalPowers?: (actorId?: string) => Promise<EncounterPersonalPowerOptions>;
  dynamicArrayHandlers?: DynamicArrayPanelHandlers;
  renderPosture?: (participantId: string) => ReactNode;
  executeDemoralize?: ComponentProps<typeof EncounterDemoralizeAction>["onExecute"];
  onEncounterUpdate?: (updated: EncounterDocument) => void;
  loadDamage?: (gmTurnVersion: number) => Promise<EncounterDamageAttackOptions>;
  executeDamage?: (input: ExecuteEncounterDamageInput, gmTurnVersion: number) => Promise<EncounterDamageSummary>;
  loadCure?: (gmTurnVersion: number) => Promise<EncounterCureOptions>;
  executeCure?: (input: ExecuteEncounterCureInput, gmTurnVersion: number) => Promise<EncounterCureSummary>;
  loadNullifySimultaneous?: ScopedOptions<ComponentProps<typeof EncounterNullifySimultaneousAction>>;
  executeNullifySimultaneous?: ScopedCommand<ComponentProps<typeof EncounterNullifySimultaneousAction>>;
  loadNullifyArea?: ScopedOptions<ComponentProps<typeof EncounterNullifyAreaAction>>;
  executeNullifyArea?: ScopedCommand<ComponentProps<typeof EncounterNullifyAreaAction>>;
  loadTeamDamage?: ScopedOptions<ComponentProps<typeof EncounterTeamDamageAction>>;
  executeTeamDamage?: ScopedCommand<ComponentProps<typeof EncounterTeamDamageAction>>;
  loadTeamAffliction?: ScopedOptions<ComponentProps<typeof EncounterTeamAfflictionAction>>;
  executeTeamAffliction?: ScopedCommand<ComponentProps<typeof EncounterTeamAfflictionAction>>;
  loadTeamWeaken?: ScopedOptions<ComponentProps<typeof EncounterTeamWeakenAction>>;
  executeTeamWeaken?: ScopedCommand<ComponentProps<typeof EncounterTeamWeakenAction>>;
  loadNullify?: ScopedOptions<ComponentProps<typeof EncounterNullifyAction>>;
  executeNullify?: ScopedCommand<ComponentProps<typeof EncounterNullifyAction>>;
  loadWeaken?: ScopedOptions<ComponentProps<typeof EncounterWeakenAction>>;
  executeWeaken?: ScopedCommand<ComponentProps<typeof EncounterWeakenAction>>;
  loadAffliction?: ScopedOptions<ComponentProps<typeof EncounterAfflictionAction>>;
  executeAffliction?: ScopedCommand<ComponentProps<typeof EncounterAfflictionAction>>;
}) {
  const { id, version, state } = table;
  const active = state.activeParticipantId ? state.participants[state.activeParticipantId] : undefined;
  const eligibleId = !isLocalMode && table.tabletop && table.status === "active" && isGm &&
    currentUserId && state.started && table.session && active?.kind !== "object" &&
    active?.userId && active.characterId && !canPlayEncounterParticipant(active, currentUserId, true)
    ? active.id : null;
  const matchesTurn = eligibleId !== null && selectedParticipantId === eligibleId;
  const scope = matchesTurn
    ? JSON.stringify([id, version, currentUserId, eligibleId, active?.userId, active?.characterId])
    : null;
  const [result, setResult] = useState<{ scope: string; approved: boolean }>();

  useEffect(() => {
    if (!scope || !eligibleId) return;
    const controller = new AbortController();
    void resolveTabletopGmActiveSheet(id, version, controller.signal).then((participantId) => {
      if (!controller.signal.aborted) setResult({ scope, approved: participantId === eligibleId });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ scope, approved: false });
    });
    return () => controller.abort();
  }, [id, version, eligibleId, scope]);

  if (!eligibleId || !active) return null;
  if (!matchesTurn)
    return <p className="mt-3 text-sm text-muted-foreground">Selecione no mapa a peça do turno para consultar as ações disponíveis.</p>;
  if (result?.scope !== scope)
    return <p role="status" className="mt-3 text-sm text-muted-foreground">Verificando ações da ficha…</p>;
  if (!result.approved)
    return <p role="status" className="mt-3 text-sm text-muted-foreground">As ações desta ficha não estão disponíveis.</p>;
  const budget = state.actionsByParticipant[eligibleId];
  const hasVehicles = Object.values(state.participants).some((row) => row.vehicleProfile?.kind === "vehicle");
  const actOnVehicle = async (action: EncounterEventCommand) => {
    if ((action.type === "move-vehicle" || action.type === "vehicle-maneuver") && action.participantId === eligibleId) {
      if (active.remoteCampaignVehicle) return;
      return apply({ ...action, expectedVersion: version });
    }
    if (action.type === "resolve-vehicle-pursuit" && action.pursuerParticipantId === eligibleId)
      return apply({ ...action, expectedVersion: version });
    if ((action.type === "board-vehicle" || action.type === "leave-vehicle") && action.passengerId === eligibleId)
      return apply({ ...action, expectedVersion: version });
  };

  return (
    <section aria-label="Ações da ficha para o mestre" className="mt-3 grid min-w-0 gap-2">
      <p className="flex min-w-0 items-center gap-2 text-sm font-medium">
        <Shield aria-hidden="true" className="size-4 shrink-0" />
        <span className="break-words">Só GM · {active.label}</span>
      </p>
      {renderPosture?.(eligibleId)}
      <EncounterObjectPowers key={`${scope}:maintain-objects`} encounter={table} userId={currentUserId}
        isAdmin={false} scopedParticipantId={eligibleId} isApplying={disabled} onApply={apply} />
      <EncounterDrawWeaponAction encounter={table} currentUserId={currentUserId} isAdministrator={isGm}
        scopedParticipantId={eligibleId} isApplying={disabled} onApply={apply} />
      {canUseEncounterExtraAction(state, table.session, eligibleId) &&
        <EncounterExtraAction key={`${scope}:extra`} participantId={eligibleId} round={state.round}
          expectedVersion={version} disabled={disabled} apply={apply} />}
      {budget && <div className="grid min-w-0 gap-2 sm:grid-cols-3" aria-label="Gasto de ações da ficha">
        {([
          ["standard", "Ação padrão"], ["move", "Ação de movimento"], ["free", "Ação livre"],
        ] as const).map(([actionType, label]) => <Button key={actionType} type="button" variant="outline"
          className="min-h-11 whitespace-normal" disabled={disabled || (actionType !== "free" && budget[actionType] < 1)}
          onClick={() => void apply({ type: "spend-action", participantId: eligibleId, actionType, expectedVersion: version })}>
          {label}
        </Button>)}
      </div>}
      <EncounterDefendAction encounter={table} currentUserId={currentUserId}
        isAdministrator scopedGmTurn disabled={disabled} apply={apply} />
      <EncounterAimAction encounter={table} currentUserId={currentUserId}
        isAdministrator scopedGmTurn isApplying={disabled} onApply={apply} />
      {state.surpriseRound && canUseOpeningMovement(state, table.session, eligibleId) && (budget?.standard ?? 0) > 0 && (
        <Button variant="outline" disabled={disabled} onClick={() => void apply({ type: "convert-action",
          participantId: eligibleId, from: "standard", to: "move", expectedVersion: version })}>
          Trocar por movimento
        </Button>
      )}
      {!state.surpriseRound && budget?.standard === 1 && budget.move === 1 &&
        state.initiativeOrder.filter((id) => canTakeInitiativeTurn(state, id)).length > 1 && (
        <Button variant="outline" disabled={disabled} onClick={() => void apply({
          type: "delay-turn", participantId: eligibleId, expectedVersion: version,
        })}>Adiar turno da ficha</Button>
      )}
      {loadPersonalPowers && <EncounterPersonalPowers key={scope} encounter={table} userId={currentUserId}
        isAdmin={false} scopedParticipantId={eligibleId} isApplying={disabled}
        onLoad={loadPersonalPowers} onApply={apply} />}
      <EncounterConcentrationControls encounter={table} userId={currentUserId} isAdministrator={false}
        scopedParticipantId={eligibleId} isApplying={disabled} onApply={apply} />
      <SheetActionDetails key={`${scope}:feint`} title="Fintar com a ficha">
        {() => <EncounterFeintAction encounter={table} currentUserId={currentUserId} scopedParticipantId={eligibleId}
          isAdministrator isApplying={disabled} onApply={apply} />}
      </SheetActionDetails>
      <SheetActionDetails key={`${scope}:grab`} title="Agarrar com a ficha">
        {() => <EncounterGrabAction encounter={table} currentUserId={currentUserId} scopedParticipantId={eligibleId}
          isAdministrator isApplying={disabled} onApply={apply} onLoadPowers={loadPersonalPowers} />}
      </SheetActionDetails>
      <SheetActionDetails key={`${scope}:ready`} title="Preparar com a ficha">
        {() => <EncounterReadyAction encounter={table} currentUserId={currentUserId} scopedParticipantId={eligibleId}
          isAdministrator={false} isApplying={disabled} onApply={apply} />}
      </SheetActionDetails>
      <EncounterDisarmAction key={`${scope}:disarm`} encounter={table} isApplying={disabled}
        canPlayParticipant={(id) => id === eligibleId} onApplyEvent={apply} />
      <EncounterAidAction key={`${scope}:aid`} encounter={table} isApplying={disabled} onApply={apply} />
      <EncounterTripAction key={`${scope}:trip`} encounter={table} isApplying={disabled} onApply={apply} refereeOptions={false} />
      <EncounterSceneObjectAction key={`${scope}:scene`} encounter={table} isApplying={disabled} onApply={apply} refereeOptions={false} />
      {executeDemoralize && <EncounterDemoralizeAction key={`${scope}:demoralize`}
        encounter={table} isApplying={disabled} onExecute={executeDemoralize} refereeOptions={false} />}
      {hasVehicles && <SheetActionDetails key={`${scope}:vehicles`} title="Veículos da ficha">
        {() => <>
          {active.vehicleProfile?.kind === "vehicle" && !active.remoteCampaignVehicle &&
            <EncounterVehicleMoveAction encounter={table} currentUserId={currentUserId} participantId={eligibleId}
              isExecuting={disabled} onApplyEvent={actOnVehicle} />}
          <EncounterVehiclePassengerAction encounter={table} currentUserId={currentUserId} isAdministrator
            isExecuting={disabled} onApplyEvent={actOnVehicle} />
          {active.vehicleProfile?.kind === "vehicle" && !active.remoteCampaignVehicle &&
            <EncounterVehiclePursuitAction encounter={table} currentUserId={currentUserId} isAdministrator
              isExecuting={disabled} onApplyEvent={actOnVehicle} />}
        </>}
      </SheetActionDetails>}
      <EncounterConflictManeuvers encounter={table} userId={currentUserId} isAdministrator={false}
        scopedParticipantId={eligibleId} disabled={disabled} apply={apply} />
      <EncounterMovementEffectControls encounter={table} userId={currentUserId} isAdmin={false}
        scopedParticipantId={eligibleId} isApplying={disabled} onApply={apply} />
      <EncounterProtectionControls encounter={table} userId={currentUserId} isAdmin={false}
        scopedParticipantId={eligibleId} isApplying={disabled} onApply={apply} />
      {dynamicArrayHandlers && <DynamicArrayPanel key={`${scope}:arrays`} version={version} actorId={eligibleId} handlers={{
        load: () => dynamicArrayHandlers.load(version),
        save: (input) => dynamicArrayHandlers.save(input, version),
      }} />}
      {loadDamage && executeDamage && <SheetActionDetails key={`${scope}:damage`} title="Ataques da ficha">
        {() => <EncounterDamageAction encounter={table} currentUserId={currentUserId}
          scopedParticipantId={eligibleId} isExecuting={disabled}
          onLoadOptions={() => loadDamage(version)} onExecute={(input) => executeDamage(input, version)} />}
      </SheetActionDetails>}
      {loadCure && executeCure && <SheetActionDetails key={`${scope}:cure`} title="Cura da ficha">
        {() => <EncounterCureAction encounter={table} currentUserId={currentUserId}
          scopedParticipantId={eligibleId} isExecuting={disabled}
          onLoadOptions={() => loadCure(version)} onExecute={(input) => executeCure(input, version)} />}
      </SheetActionDetails>}
      {loadAffliction && executeAffliction && <SheetActionDetails key={`${scope}:affliction`} title="Aflição da ficha">
        {() => <EncounterAfflictionAction encounter={table} currentUserId={currentUserId}
          scopedParticipantId={eligibleId} isExecuting={disabled}
          onLoadOptions={() => loadAffliction(version)} onExecute={(input) => executeAffliction(input, version)} />}
      </SheetActionDetails>}
      {loadWeaken && executeWeaken && <SheetActionDetails key={`${scope}:weaken`} title="Enfraquecer com a ficha">
        {() => <EncounterWeakenAction encounter={table} currentUserId={currentUserId}
          scopedParticipantId={eligibleId} isExecuting={disabled}
          onLoadOptions={() => loadWeaken(version)} onExecute={(input) => executeWeaken(input, version)} />}
      </SheetActionDetails>}
      {onEncounterUpdate && <EncounterLinkedOffense key={`${scope}:linked`} encounterId={id}
        version={version} scopedGmTurn onUpdate={onEncounterUpdate} />}
      {loadNullifySimultaneous && executeNullifySimultaneous && (budget?.standard ?? 0) > 0 &&
        <SheetActionDetails key={`${scope}:nullify-simultaneous`} title="Nulificar simultâneo com a ficha">
          {() => <EncounterNullifySimultaneousAction encounter={table} currentUserId={currentUserId}
            scopedParticipantId={eligibleId} isExecuting={disabled}
            onLoadOptions={() => loadNullifySimultaneous(version)}
            onExecute={(input) => executeNullifySimultaneous(input, version)} />}
        </SheetActionDetails>}
      {loadNullifyArea && executeNullifyArea && (budget?.standard ?? 0) > 0 &&
        <SheetActionDetails key={`${scope}:nullify-area`} title="Nulificar em área com a ficha">
          {() => <EncounterNullifyAreaAction encounter={table} currentUserId={currentUserId}
            scopedParticipantId={eligibleId} isExecuting={disabled}
            onLoadOptions={() => loadNullifyArea(version)}
            onExecute={(input) => executeNullifyArea(input, version)} />}
        </SheetActionDetails>}
      {loadTeamDamage && executeTeamDamage && (budget?.standard ?? 0) > 0 &&
        <SheetActionDetails key={`${scope}:team-damage`} title="Ataque em equipe: dano">
          {() => <EncounterTeamDamageAction encounter={table} currentUserId={currentUserId} scopedParticipantId={eligibleId}
            isExecuting={disabled} onLoadOptions={() => loadTeamDamage(version)}
            onExecute={(input) => executeTeamDamage(input, version)} />}
        </SheetActionDetails>}
      {loadTeamAffliction && executeTeamAffliction && (budget?.standard ?? 0) > 0 &&
        <SheetActionDetails key={`${scope}:team-affliction`} title="Ataque em equipe: aflição">
          {() => <EncounterTeamAfflictionAction encounter={table} currentUserId={currentUserId} scopedParticipantId={eligibleId}
            isExecuting={disabled} onLoadOptions={() => loadTeamAffliction(version)}
            onExecute={(input) => executeTeamAffliction(input, version)} />}
        </SheetActionDetails>}
      {loadTeamWeaken && executeTeamWeaken && (budget?.standard ?? 0) > 0 &&
        <SheetActionDetails key={`${scope}:team-weaken`} title="Ataque em equipe: enfraquecer">
          {() => <EncounterTeamWeakenAction encounter={table} currentUserId={currentUserId} scopedParticipantId={eligibleId}
            isExecuting={disabled} onLoadOptions={() => loadTeamWeaken(version)}
            onExecute={(input) => executeTeamWeaken(input, version)} />}
        </SheetActionDetails>}
      {counteringPanel}
      {loadNullify && executeNullify && <SheetActionDetails key={`${scope}:nullify`} title="Nulificar com a ficha">
        {() => <EncounterNullifyAction encounter={table} currentUserId={currentUserId}
          scopedParticipantId={eligibleId} isExecuting={disabled}
          onLoadOptions={() => loadNullify(version)} onExecute={(input) => executeNullify(input, version)} />}
      </SheetActionDetails>}
    </section>
  );
}
