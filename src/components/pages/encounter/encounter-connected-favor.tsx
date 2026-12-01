"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ConnectedFavorCommand } from "@/modules/encounter-session-state/application/execute-connected-favor";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterConnectedFavor({ encounter, onApply, isApplying }: {
  encounter: EncounterDocument; onApply: (command: ConnectedFavorCommand) => Promise<void>; isApplying?: boolean;
}) {
  const [actorId, setActorId] = useState("");
  const [contactId, setContactId] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [consent, setConsent] = useState(false);
  const [automatic, setAutomatic] = useState(false);
  const [difficulty, setDifficulty] = useState("10");
  if (encounter.status !== "active" || !encounter.session) return null;
  const people = Object.values(encounter.state.participants).filter((person) => person.characterId && person.kind !== "object");
  if (people.length < 2) return null;
  const actor = people.find((person) => person.id === actorId);
  const contact = people.find((person) => person.id === contactId && person.id !== actorId);
  const dc = Number(difficulty);
  const disabled = !!isApplying || !!encounter.state.interposeWindow;
  const ready = !!actor && !!contact && confirmed && !disabled && (automatic ? consent : Number.isSafeInteger(dc) && dc >= 10 && dc <= 100);
  const receipt = encounter.state.lastConnectedFavor;
  const input = "border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 text-sm";
  return (
    <details className="min-w-0 rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-medium">Conectado: pedir um favor</summary>
      <form className="mt-3 grid min-w-0 gap-3" onSubmit={(event) => {
        event.preventDefault();
        if (!ready || !actor || !contact) return;
        const common = { type: "connected-favor", expectedVersion: encounter.version, participantId: actor.id,
          contactId: contact.id, establishedContact: true, sufficientSceneTime: true } as const;
        void onApply(automatic ? { ...common, method: "hero-point", playerAuthorized: true }
          : { ...common, method: "persuasion", difficulty: dc });
        setConfirmed(false); setConsent(false);
      }}>
        <p className="text-xs text-muted-foreground">
          O mestre pode vetar o pedido e decide o favor disponível. O teste não entrega dinheiro, informação ou serviços automaticamente.
        </p>
        <div className="grid min-w-0 gap-2 sm:grid-cols-2">
          <label className="grid gap-1 text-xs">Quem pede
            <NativeSelect disabled={disabled} className={input} value={actor?.id ?? ""} onChange={(event) => {
              setActorId(event.target.value); setContactId(""); setConfirmed(false); setConsent(false);
            }}>
              <option value="">Selecione</option>
              {people.map((person) => <option key={person.id} value={person.id}>{person.label}</option>)}
            </NativeSelect>
          </label>
          <label className="grid gap-1 text-xs">Aliado registrado
            <NativeSelect disabled={disabled || !actor} className={input} value={contact?.id ?? ""} onChange={(event) => {
              setContactId(event.target.value); setConfirmed(false); setConsent(false);
            }}>
              <option value="">Selecione</option>
              {people.filter((person) => person.id !== actorId).map((person) => <option key={person.id} value={person.id}>{person.label}</option>)}
            </NativeSelect>
          </label>
        </div>
        {contact && <>
          <label className="flex items-start gap-2 text-xs">
            <Checkbox className="mt-0.5" checked={confirmed} disabled={disabled}
              onCheckedChange={(state) => setConfirmed((state === true))} />
            Confirmo que é um contato apropriado e que há um meio de falar com ele e alguns minutos de cena.
          </label>
          <label className="grid gap-1 text-xs">Forma de pedir
            <NativeSelect className={input} disabled={disabled} value={automatic ? "automatic" : "roll"}
              onChange={(event) => { setAutomatic(event.target.value === "automatic"); setConsent(false); }}>
              <option value="roll">Teste de Persuasão</option><option value="automatic">Obter com 1 ponto heroico</option>
            </NativeSelect>
          </label>
          {automatic ? <label className="flex items-start gap-2 text-xs">
            <Checkbox className="mt-0.5" checked={consent} disabled={disabled} onCheckedChange={(state) => setConsent((state === true))} />
            O jogador autorizou o gasto e, como mestre, permito obter este favor.
          </label> : <label className="grid gap-1 text-xs">CD de Persuasão (simples: 10, difícil: 25 ou mais)
            <Input className={input} type="number" inputMode="numeric" min={10} max={100} step={1} value={difficulty}
              disabled={disabled} onChange={(event) => setDifficulty(event.target.value)} />
          </label>}
        </>}
        <Button type="submit" variant="outline" className="min-h-11 justify-self-start" disabled={!ready}>Resolver pedido</Button>
        {receipt && <p role="status" className="break-words rounded-md bg-muted/40 p-2 text-xs">
          {receipt.outcome === "secured" ? "Pedido aceito. O mestre adjudica o favor." : "O teste não garantiu o favor."}
          {receipt.total === undefined ? "" : ` ${receipt.total} contra CD ${receipt.difficulty}.`}
        </p>}
      </form>
    </details>
  );
}
