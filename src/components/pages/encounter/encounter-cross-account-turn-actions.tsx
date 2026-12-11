import { useEffect, useState } from "react";
import { Shield } from "lucide-react";
import { isLocalMode } from "@/lib/runtime-mode";
import { resolveTabletopGmActiveSheet } from "@/lib/tabletop-account-client";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterAimAction } from "./encounter-aim-action";
import { EncounterDefendAction } from "./encounter-defend-action";
import { canPlayEncounterParticipant } from "./encounter-ui";

/** Explicitly limited to session maneuvers. Do not reuse this as a generic sheet-control grant. */
export function EncounterCrossAccountTurnActions({
  table, currentUserId, selectedParticipantId, isGm, disabled, apply,
}: {
  table: EncounterDocument;
  currentUserId: string;
  selectedParticipantId: string | null;
  isGm: boolean;
  disabled: boolean;
  apply: (action: EncounterEventCommand) => Promise<void>;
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
    </section>
  );
}
