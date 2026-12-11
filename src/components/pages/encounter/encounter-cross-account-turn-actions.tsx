import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Shield } from "lucide-react";
import { toast } from "@/lib/toast";
import { isLocalMode } from "@/lib/runtime-mode";
import { resolveTabletopGmActiveSheet } from "@/lib/tabletop-account-client";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDamageSummary } from "@/modules/encounter-session-state";
import type { EncounterDocument, ExecuteEncounterDamageInput } from "@/services/repository/encounter-repo";
import { EncounterAimAction } from "./encounter-aim-action";
import { EncounterDefendAction } from "./encounter-defend-action";
import { canPlayEncounterParticipant } from "./encounter-ui";

/** Explicitly limited to session maneuvers. Do not reuse this as a generic sheet-control grant. */
export function EncounterCrossAccountTurnActions({
  table, currentUserId, selectedParticipantId, isGm, disabled, apply, attack,
}: {
  table: EncounterDocument;
  currentUserId: string;
  selectedParticipantId: string | null;
  isGm: boolean;
  disabled: boolean;
  apply: (action: EncounterEventCommand) => Promise<void>;
  attack?: (input: ExecuteEncounterDamageInput) => Promise<EncounterDamageSummary>;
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
      {attack && <CrossAccountUnarmed key={scope} table={table} actorId={active.id}
        disabled={disabled} attack={attack} />}
    </section>
  );
}


function CrossAccountUnarmed({ table, actorId, disabled, attack }: {
  table: EncounterDocument;
  actorId: string;
  disabled: boolean;
  attack: NonNullable<Parameters<typeof EncounterCrossAccountTurnActions>[0]["attack"]>;
}) {
  const selectId = useId();
  const [targetId, setTargetId] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const { state } = table;
  const targets = state.initiativeOrder.flatMap((id) => {
    const target = state.participants[id];
    return id !== actorId && target?.kind !== "object" && target?.characterId &&
      target.userId && !target.npcCampaignId && table.session?.participants[id]
      ? [target] : [];
  });
  if (!targets.length) return null;
  const validTarget = targets.some(({ id }) => id === targetId);
  const canAttack = !disabled && !pending && validTarget && !state.interposeWindow &&
    (state.actionsByParticipant[actorId]?.standard ?? 0) > 0;
  return (
    <section aria-label="Ataque desarmado" className="min-w-0 space-y-2 rounded-lg border p-3">
      <p className="text-sm font-medium">Ataque desarmado</p>
      <Label htmlFor={selectId}>Alvo no mapa</Label>
      <NativeSelect id={selectId} value={targetId} className="h-11 w-full max-w-full"
        onChange={(event) => { setTargetId(event.currentTarget.value); setError(false); }}>
        <NativeSelectOption value="">Selecione o alvo</NativeSelectOption>
        {targets.map(({ id, label }) => <NativeSelectOption key={id} value={id}>{label}</NativeSelectOption>)}
      </NativeSelect>
      <Button type="button" variant="outline" disabled={!canAttack} className="min-h-11 w-full"
        onClick={() => {
          setPending(true);
          setError(false);
          void attack({ powerId: "scene-ordinary-unarmed", effectId: "dano", targetId,
            gmActiveSheetVersion: table.version }).then((summary) => {
              const outcome = "outcome" in summary ? summary.outcome : undefined;
              toast.success(outcome === "hit" ? "Ataque desarmado acertou." :
                outcome === "miss" ? "Ataque desarmado errou." : "Ataque desarmado resolvido.");
            }).catch(() => setError(true)).finally(() => setPending(false));
        }}>
        {pending ? "Atacando…" : "Atacar sem arma"}
      </Button>
      {error && <p role="alert" className="text-sm text-destructive">Não foi possível executar este ataque.</p>}
    </section>
  );
}
