"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { getEncounterParticipantUserId, type EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterPersonalPowerOptions } from "@/modules/encounter-session-state/application/personal-power-options";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

type Props = {
  encounter: EncounterDocument; userId: string; isAdmin: boolean; isApplying: boolean;
  onLoad?: () => Promise<EncounterPersonalPowerOptions>;
  onApply: (command: EncounterEventCommand) => Promise<void>;
};

export function EncounterPersonalPowers({ encounter, userId, isAdmin, isApplying, onLoad, onApply }: Props) {
  const [options, setOptions] = useState<EncounterPersonalPowerOptions>();
  const [ward, setWard] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const actorId = encounter.state.activeParticipantId;
  const actor = actorId ? encounter.state.participants[actorId] : undefined;
  const participant = actorId ? encounter.session?.participants[actorId] : undefined;
  if (!actorId || !actor?.characterId || !participant || !encounter.state.started || !onLoad ||
      (!(isAdmin && encounter.adminId === userId) && getEncounterParticipantUserId(actor) !== userId)) return null;
  const load = async () => {
    setLoading(true);
    setError(undefined);
    try {
      const data = await onLoad();
      if (data.actorId !== actorId) throw new Error("O turno mudou. Atualize os poderes.");
      setOptions(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível consultar os poderes.");
    } finally { setLoading(false); }
  };
  const optionsCurrent = options?.actorId === actorId;
  const powers = optionsCurrent ? options?.powers ?? [] : [];
  const activeEffect = (powerId: string) => [participant.activePersonalSize, participant.activePersonalForm, ...(participant.activeEnhancedTraits ?? [])]
    .find((entry) => entry?.powerId === powerId);
  return (
    <details className="min-w-0 rounded-md border px-3 py-2" aria-label="Poderes pessoais">
      <summary className="cursor-pointer text-sm font-medium">Poderes pessoais</summary>
      <div className="mt-2 space-y-2">
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="button" size="sm" variant="outline" disabled={loading || isApplying} onClick={() => void load()}>
          {loading ? "Consultando…" : optionsCurrent ? "Atualizar poderes" : "Consultar poderes"}
        </Button>
        {optionsCurrent && !powers.length && <p className="text-sm text-muted-foreground">A ficha não tem poderes pessoais compatíveis disponíveis.</p>}
        {!!powers.length && (
          <ul className="divide-y rounded-md border" aria-label="Poderes disponíveis">
            {powers.map(({ powerId, name, kind, hint }) => {
              if (kind === "prepare-deflect") {
                const targets = Object.values(encounter.state.participants).filter((entry) => entry.kind !== "object" && entry.characterId && entry.position);
                return (
                  <li key={powerId} className="space-y-2 px-2 py-2">
                    <p className="text-sm font-medium">{name}</p>
                    <p className="text-xs text-muted-foreground">{hint}{participant.activeDeflect ? " · Preparada" : ""}</p>
                    {!participant.activeDeflect && <div className="flex flex-wrap items-end gap-2">
                      <label className="grid gap-1 text-xs">
                        Proteger personagem
                        <select className="h-9 max-w-full rounded-md border bg-background px-2" value={ward} onChange={(event) => setWard(event.target.value)}>
                          <option value="">Selecione</option>
                          {targets.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
                        </select>
                      </label>
                      <Button type="button" size="sm" disabled={isApplying || !targets.some((entry) => ward === entry.id)}
                        onClick={() => void onApply({ type: "prepare-deflect", participantId: actorId, powerId, targetId: ward, expectedVersion: encounter.version })}>
                        Preparar Deflexão
                      </Button>
                    </div>}
                  </li>
                );
              }
              const active = activeEffect(powerId);
              const command = (operation: "activate" | "maintain" | "end") =>
                void onApply({ type: kind, participantId: actorId, powerId, operation, expectedVersion: encounter.version });
              return (
                <li key={powerId} className="flex flex-wrap items-center justify-between gap-2 px-2 py-2">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium">{name}</p>
                    <p className="break-words text-xs text-muted-foreground">{hint}{active ? " · Ativo" : ""}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!active ? <Button type="button" size="sm" disabled={isApplying} onClick={() => command("activate")} aria-label={`Ativar ${name}`}>Ativar</Button> : <>
                      {active.maintainedRound < encounter.state.round &&
                        <Button type="button" size="sm" disabled={isApplying} onClick={() => command("maintain")} aria-label={`Manter ${name}`}>Manter</Button>}
                      <Button type="button" size="sm" variant="outline" disabled={isApplying} onClick={() => command("end")} aria-label={`Encerrar ${name}`}>Encerrar</Button>
                    </>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </details>
  );
}
