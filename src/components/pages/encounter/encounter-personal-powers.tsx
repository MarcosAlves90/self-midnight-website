"use client";

import { SECOND_CHANCE_EFFECTS, SECOND_CHANCE_MANEUVERS, secondChanceFocusKey } from "@/modules/advantages/domain/second-chance";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { EncounterSceneConditions } from "./encounter-scene-conditions";
import { EncounterScenePowerOption } from "./encounter-scene-power-options";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import { canPlayEncounterParticipant } from "./encounter-ui";
import { EncounterGmBadge } from "./encounter-gm-badge";
import type { EncounterPersonalPowerOptions } from "@/modules/encounter-session-state/application/personal-power-options";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

type Props = {
  encounter: EncounterDocument; userId: string; isAdmin: boolean; isApplying: boolean;
  adjudicationOnly?: boolean;
  scopedParticipantId?: string;
  onLoad?: (actorId?: string) => Promise<EncounterPersonalPowerOptions>;
  onApply: (command: EncounterEventCommand) => Promise<void>;
};

export function EncounterPersonalPowers({ encounter, userId, isAdmin, isApplying, adjudicationOnly = false, scopedParticipantId, onLoad, onApply }: Props) {
  const [options, setOptions] = useState<EncounterPersonalPowerOptions>();
  const [donor, setDonor] = useState("");
  const [recipient, setRecipient] = useState("");
  const [perception, setPerception] = useState(false);
  const [ward, setWard] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const isGm = isAdmin && encounter.adminId === userId;
  const validActors = Object.values(encounter.state.participants).filter((entry) => entry.kind !== "object" && entry.characterId);
  const actorId = adjudicationOnly
    ? (validActors.find(({ id }) => id === donor)?.id ??
      validActors.find(({ id }) => id === encounter.state.activeParticipantId)?.id ??
      validActors[0]?.id)
    : encounter.state.activeParticipantId;
  const actor = actorId ? encounter.state.participants[actorId] : undefined;
  const participant = actorId ? encounter.session?.participants[actorId] : undefined;
  if (!actorId || !actor?.characterId || !participant || !encounter.state.started || !onLoad ||
      (adjudicationOnly ? !isGm : scopedParticipantId !== actorId && !canPlayEncounterParticipant(actor, userId, isGm))) return null;
  const load = async () => {
    setLoading(true);
    setError(undefined);
    try {
      const data = await onLoad(actorId);
      if (data.actorId !== actorId) throw new Error("O turno mudou. Atualize os poderes.");
      setOptions(data);
    } catch (cause) {
      setOptions(undefined);
      setError(cause instanceof Error ? cause.message : "Não foi possível consultar os poderes.");
    } finally { setLoading(false); }
  };
  const optionsCurrent = options?.actorId === actorId;
  const sceneListStale = optionsCurrent && options.version !== encounter.version;
  const scenePowers = optionsCurrent && options?.version === encounter.version
    ? (options.scenePowers ?? []).filter((entry) =>
        adjudicationOnly ? entry.kind === "summon" && entry.canConfirmRecovery : entry.kind === "environment" || isGm)
    : [];
  const powers = optionsCurrent && (!scopedParticipantId || !sceneListStale)
    ? (options?.powers ?? []).filter((entry) =>
        adjudicationOnly ? entry.kind === "bestow-hero-point" : entry.kind !== "bestow-hero-point")
    : [];
  const activeEffect = (powerId: string) => [participant.activePersonalSize, participant.activePersonalForm, ...(participant.activeEnhancedTraits ?? [])]
    .find((entry) => entry?.powerId === powerId);
  return (
    <details className="min-w-0 rounded-md border px-3 py-2" aria-label={adjudicationOnly ? "Aprovações de poderes" : "Poderes pessoais"}>
      <summary className="cursor-pointer text-sm font-medium">
        {adjudicationOnly ? <span className="inline-flex flex-wrap items-center gap-2">Aprovações de poderes <EncounterGmBadge /></span> : "Poderes pessoais"}
      </summary>
      <div className="mt-2 space-y-2">
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {adjudicationOnly && <label className="grid gap-1 text-xs">
          Titular do poder
          <NativeSelect className="h-9 max-w-full rounded-md border bg-background px-2" value={actorId} onChange={(event) => {
            setDonor(event.target.value); setOptions(undefined); setRecipient(""); setPerception(false);
          }}>
            {validActors.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
          </NativeSelect>
        </label>}
        <Button type="button" size="sm" variant="outline" disabled={loading || isApplying} onClick={() => void load()}>
          {loading ? "Consultando…" : optionsCurrent ? "Atualizar poderes" : "Consultar poderes"}
        </Button>
        {optionsCurrent && !powers.length && !scenePowers.length && (!adjudicationOnly || !options.secondChance?.length) && (
          <p className="text-sm text-muted-foreground">
            {adjudicationOnly ? "Nada para o mestre confirmar nesta ficha." : "A ficha não tem poderes pessoais compatíveis disponíveis."}
          </p>
        )}
        {sceneListStale && !!options.scenePowers?.length &&
          <p className="text-xs text-muted-foreground">O encontro mudou. Atualize os poderes para continuar.</p>}
        {adjudicationOnly && optionsCurrent && !sceneListStale && !!options.secondChance?.length && (
          <section aria-label="Aprovações de Segunda Chance" className="space-y-2">
            <h3 className="text-sm font-medium">Segunda Chance</h3>
            {options.secondChance.map(({ focus, approved }) => (
              <div key={secondChanceFocusKey(focus)} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs">{focus.kind === "maneuver" ? SECOND_CHANCE_MANEUVERS[focus.maneuver]
                  : SECOND_CHANCE_EFFECTS[focus.effectId] + " (" + focus.descriptor + ")"}</span>
                <Button type="button" size="sm" variant="outline" disabled={isApplying}
                  onClick={() => void onApply({ type: "approve-second-chance-focus", participantId: actorId,
                    expectedVersion: encounter.version, focus, approved: !approved })}>
                  {approved ? "Revogar aprovação" : "Aprovar foco"}
                </Button>
              </div>
            ))}
          </section>
        )}
        {!adjudicationOnly && <EncounterSceneConditions encounter={encounter} actorId={actorId} isGM={isGm} />}
        {scenePowers.length > 0 && <section aria-label="Poderes de cena" className="grid gap-2">
          <h3 className="text-sm font-medium">Poderes de cena</h3>
          <ul className="divide-y rounded-md border">
            {scenePowers.map((option) => <EncounterScenePowerOption key={actorId + ":" + option.powerId}
              option={option} actorId={actorId} version={encounter.version} disabled={isApplying}
              onApply={(event) => { void onApply(event); }} />)}
          </ul>
        </section>}
        {!!powers.length && (
          <ul className="divide-y rounded-md border" aria-label="Poderes disponíveis">
            {powers.map(({ powerId, name, kind, hint }) => {
              if (kind === "bestow-hero-point") {
                const candidates = validActors.filter((entry) => entry.id !== actorId && entry.position);
                return (
                  <li key={powerId} className="space-y-2 px-2 py-2">
                    <p className="text-sm font-medium">{name}</p>
                    <p className="text-xs text-muted-foreground">{hint} · saldo: {participant.heroPoints}</p>
                    <label className="grid gap-1 text-xs">
                      Destinatário
                      <NativeSelect className="h-9 max-w-full rounded-md border bg-background px-2" value={recipient} onChange={(event) => {
                        setRecipient(event.target.value); setPerception(false);
                      }}>
                        <option value="">Selecione</option>
                        {candidates.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
                      </NativeSelect>
                    </label>
                    <label className="flex items-start gap-2 text-xs">
                      <Checkbox checked={perception} onCheckedChange={(state) => setPerception((state === true))} />
                      O doador confirmou e percebe o destinatário com precisão.
                    </label>
                    <Button type="button" size="sm" disabled={isApplying || !perception || participant.heroPoints < 1 || !candidates.some((entry) => entry.id === recipient)}
                      onClick={() => { setPerception(false); void onApply({ type: "bestow-hero-point", participantId: actorId, powerId, targetId: recipient,
                        expectedVersion: encounter.version, perceptionConfirmed: true }); }}>
                      Conceder ponto heróico
                    </Button>
                  </li>
                );
              }
              if (kind === "manual-enhanced-trait") {
                return <li key={powerId} className="space-y-1 px-2 py-2">
                  <p className="break-words text-sm font-medium">{name}</p>
                  <p className="break-words text-xs text-muted-foreground">{hint}</p>
                </li>;
              }
              if (kind === "prepare-deflect") {
                const targets = Object.values(encounter.state.participants).filter((entry) => entry.kind !== "object" && entry.characterId && entry.position);
                return (
                  <li key={powerId} className="space-y-2 px-2 py-2">
                    <p className="text-sm font-medium">{name}</p>
                    <p className="text-xs text-muted-foreground">{hint}{participant.activeDeflect ? " · Preparada" : ""}</p>
                    {!participant.activeDeflect && <div className="flex flex-wrap items-end gap-2">
                      <label className="grid gap-1 text-xs">
                        Proteger personagem
                        <NativeSelect className="h-9 max-w-full rounded-md border bg-background px-2" value={ward} onChange={(event) => setWard(event.target.value)}>
                          <option value="">Selecione</option>
                          {targets.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
                        </NativeSelect>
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
