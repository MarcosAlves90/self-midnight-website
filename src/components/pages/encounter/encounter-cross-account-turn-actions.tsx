import { useEffect, useState } from "react";
import { Shield } from "lucide-react";
import { isLocalMode } from "@/lib/runtime-mode";
import { resolveTabletopGmActiveSheet } from "@/lib/tabletop-account-client";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterCureOptions, EncounterDamageAttackOptions, EncounterDocument, ExecuteEncounterCureInput, ExecuteEncounterDamageInput } from "@/services/repository/encounter-repo";
import type { EncounterCureSummary, EncounterDamageSummary } from "@/modules/encounter-session-state";
import { EncounterAimAction } from "./encounter-aim-action";
import { EncounterDefendAction } from "./encounter-defend-action";
import { EncounterPersonalPowers } from "./encounter-personal-powers";
import { EncounterDamageAction } from "./encounter-damage-action";
import { EncounterCureAction } from "./encounter-cure-action";
import type { EncounterPersonalPowerOptions } from "@/modules/encounter-session-state/application/personal-power-options";
import { canPlayEncounterParticipant } from "./encounter-ui";

/** Options are scoped to the selected active sheet and table version. */
export function EncounterCrossAccountTurnActions({
  table, currentUserId, selectedParticipantId, isGm, disabled, apply, loadPersonalPowers, loadDamage, executeDamage, loadCure, executeCure,
}: {
  table: EncounterDocument;
  currentUserId: string;
  selectedParticipantId: string | null;
  isGm: boolean;
  disabled: boolean;
  apply: (action: EncounterEventCommand) => Promise<void>;
  loadPersonalPowers?: (actorId?: string) => Promise<EncounterPersonalPowerOptions>;
  loadDamage?: (gmTurnVersion: number) => Promise<EncounterDamageAttackOptions>;
  executeDamage?: (input: ExecuteEncounterDamageInput, gmTurnVersion: number) => Promise<EncounterDamageSummary>;
  loadCure?: (gmTurnVersion: number) => Promise<EncounterCureOptions>;
  executeCure?: (input: ExecuteEncounterCureInput, gmTurnVersion: number) => Promise<EncounterCureSummary>;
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
  const [damageScope, setDamageScope] = useState<string | null>(null);
  const [cureScope, setCureScope] = useState<string | null>(null);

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

  return (
    <section aria-label="Ações da ficha para o mestre" className="mt-3 grid min-w-0 gap-2">
      <p className="flex min-w-0 items-center gap-2 text-sm font-medium">
        <Shield aria-hidden="true" className="size-4 shrink-0" />
        <span className="break-words">Só GM · {active.label}</span>
      </p>
      <EncounterDefendAction encounter={table} currentUserId={currentUserId}
        isAdministrator scopedGmTurn disabled={disabled} apply={apply} />
      <EncounterAimAction encounter={table} currentUserId={currentUserId}
        isAdministrator scopedGmTurn isApplying={disabled} onApply={apply} />
      {loadPersonalPowers && <EncounterPersonalPowers key={scope} encounter={table} userId={currentUserId}
        isAdmin={false} scopedParticipantId={eligibleId} isApplying={disabled}
        onLoad={loadPersonalPowers} onApply={apply} />}
      {loadDamage && executeDamage && <details key={scope} className="min-w-0 rounded-md border px-3 py-2"
        onToggle={(event) => setDamageScope(event.currentTarget.open ? scope : null)}>
        <summary className="cursor-pointer text-sm font-medium">Ataques da ficha</summary>
        {damageScope === scope && <EncounterDamageAction encounter={table} currentUserId={currentUserId}
          scopedParticipantId={eligibleId} isExecuting={disabled}
          onLoadOptions={() => loadDamage(version)} onExecute={(input) => executeDamage(input, version)} />}
      </details>}
      {loadCure && executeCure && <details key={`${scope}:cure`} className="min-w-0 rounded-md border px-3 py-2"
        onToggle={(event) => setCureScope(event.currentTarget.open ? scope : null)}>
        <summary className="cursor-pointer text-sm font-medium">Cura da ficha</summary>
        {cureScope === scope && <EncounterCureAction encounter={table} currentUserId={currentUserId}
          scopedParticipantId={eligibleId} isExecuting={disabled}
          onLoadOptions={() => loadCure(version)} onExecute={(input) => executeCure(input, version)} />}
      </details>}
    </section>
  );
}
