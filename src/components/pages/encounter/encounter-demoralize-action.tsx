"use client";

import { getSessionActionRestriction } from "@/modules/session-state";
import { NativeSelect } from "@/components/ui/native-select";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { DemoralizeInput } from "@/modules/encounter-session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const outcomeLabels = {
  blocked: "Sem efeito: interação impossível ou imunidade",
  failed: "A oposição venceu",
  impaired: "Alvo Prejudicado (−2)",
  disabled: "Alvo Desabilitado (−5)",
};

export function EncounterDemoralizeAction({
  encounter,
  isApplying,
  onExecute,
  refereeOptions = true,
  locked,
}: {
  encounter: EncounterDocument;
  isApplying?: boolean;
  refereeOptions?: boolean;
  locked?: { actorId: string; targetId: string };
  onExecute: (input: DemoralizeInput) => Promise<void>;
}) {
  const [selection, setTargetId] = useState("");
  const [method, setMethod] =
    useState<DemoralizeInput["method"]>("intimidation");
  const [interaction, setInteraction] = useState<
    DemoralizeInput["interaction"] | ""
  >("");
  const [leverage, setLeverage] = useState<DemoralizeInput["leverage"]>(0);
  const [error, setError] = useState("");
  const actorId = encounter.state.activeParticipantId;
  const targetId = locked?.targetId ?? selection;
  const actor = actorId && encounter.state.participants[actorId];
  const targets = Object.values(encounter.state.participants).filter(
    ({ id, kind, characterId }) =>
      id !== actorId &&
      kind !== "object" &&
      characterId &&
      encounter.session?.participants[id],
  );
  const target = targets.find(({ id }) => id === targetId);
  const cannotAct = !!actorId && !!encounter.session && getSessionActionRestriction(encounter.session, actorId) === "stunned";
  const selectedInteraction = refereeOptions ? interaction : "understands";
  const ready =
    encounter.status === "active" &&
    actorId &&
    actor &&
    actor.kind !== "object" &&
    actor.characterId &&
    (encounter.state.actionsByParticipant[actorId]?.standard ?? 0) > 0 &&
    !!target && (!locked || (locked.actorId === actorId && encounter.state.started)) &&
    !cannotAct && selectedInteraction !== "";
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!ready || !actorId || !selectedInteraction || isApplying) return;
    setError("");
    try {
      await onExecute({
        expectedVersion: encounter.version,
        actorId,
        targetId,
        interaction: selectedInteraction,
        method,
        leverage: refereeOptions ? leverage : 0,
      });
      setInteraction("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível desmoralizar.",
      );
    }
  };
  const history = encounter.session?.demoralizeHistory ?? [];
  const latest = history[history.length - 1];
  const last = locked && (latest?.actorId !== locked.actorId || latest.targetId !== targetId ||
    latest.round !== encounter.state.round) ? undefined : latest;
  if (!locked && (!actorId || !targets.length) && !last) return null;
  return (
    <details open={locked ? true : undefined} className="rounded-lg border border-border bg-card p-4">
      <summary className="cursor-pointer font-medium">
        {refereeOptions ? "Desmoralizar (GM)" : "Desmoralizar"}
      </summary>
      <form className="mt-3 space-y-2" onSubmit={(event) => void submit(event)}>
        <p className="text-sm text-muted-foreground">
          Ação padrão de {actor ? actor.label : "quem estiver no turno"}. O sistema rola a oposição.
          {refereeOptions ? " O mestre confirma os ajustes da situação." : " Sem ajustes de circunstância."}
        </p>
        {locked ? <p className="break-words text-sm">{target ? "Alvo: " + target.label : "O alvo saiu da mesa."}</p> : <>
        <Label htmlFor="demoralize-target">Alvo</Label>
        <NativeSelect
          id="demoralize-target"
          className="block rounded border bg-background p-2"
          value={targetId}
          onChange={(event) => setTargetId(event.target.value)}
        >
          <option value="">Selecione outro personagem</option>
          {targets.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </NativeSelect></>}
        <Label htmlFor="demoralize-method">Perícia</Label>
        <NativeSelect
          id="demoralize-method"
          className="block rounded border bg-background p-2"
          value={method}
          onChange={(event) =>
            setMethod(event.target.value === "taunt" ? "taunt" : "intimidation")
          }
        >
          <option value="intimidation">Intimidação</option>
          <option value="taunt">Enganação (requer Provocar)</option>
        </NativeSelect>
        {refereeOptions && <>
          <Label htmlFor="demoralize-interaction">Condições da interação</Label>
          <NativeSelect
            id="demoralize-interaction"
            className="block rounded border bg-background p-2"
            value={interaction}
            onChange={(event) =>
              setInteraction(event.target.value as typeof interaction)
            }
          >
            <option value="">O GM precisa confirmar</option>
            <option value="understands">Alvo percebe e compreende</option>
            <option value="cannot-understand">
              Percebe, mas não ouve ou não compreende (−5)
            </option>
            <option value="unaware">Não percebe o autor</option>
            <option value="immune">Imune a esta interação</option>
          </NativeSelect>
          <Label htmlFor="demoralize-leverage">Circunstância adicional</Label>
          <NativeSelect
            id="demoralize-leverage"
            className="block rounded border bg-background p-2"
            value={leverage}
            onChange={(event) =>
              setLeverage(Number(event.target.value) as typeof leverage)
            }
          >
            <option value={-5}>Desvantagem maior (−5)</option>
            <option value={-2}>Desvantagem menor (−2)</option>
            <option value={0}>Nenhuma</option>
            <option value={2}>Vantagem menor (+2)</option>
            <option value={5}>Vantagem maior (+5)</option>
          </NativeSelect>
        </>}
        {cannotAct && <p role="status" className="text-sm text-muted-foreground">Uma condição impede esta ficha de agir.</p>}
        <Button type="submit" disabled={!ready || isApplying}>
          Resolver desmoralização
        </Button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {last && (
        <p role="status" className="mt-3 text-sm">
          Rodada {last.round}:{" "}
          {encounter.state.participants[last.actorId]?.label ?? last.actorId}
          {" → "}
          {encounter.state.participants[last.targetId]?.label ??
            last.targetId}. {outcomeLabels[last.outcome]}
          {last.checkTotal !== undefined
            ? ` (${last.checkTotal} × ${last.resistanceTotal})`
            : ""}
          .
        </p>
      )}
    </details>
  );
}
