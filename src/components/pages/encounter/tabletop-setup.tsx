"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { createCharacterEncounterParticipantId } from "@/modules/encounter-state";
import type {
  CreateEncounterInput, EncounterCharacterOption, EncounterDocument, TabletopCommand,
} from "@/services/repository/encounter-repo";

export function CreateTabletopForm({
  busy, onCreate,
}: { busy: boolean; onCreate: (input: CreateEncounterInput) => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  return (
    <form className="space-y-4" onSubmit={async (event) => {
      event.preventDefault();
      if (busy || !title.trim()) return;
      setError("");
      try { await onCreate({ title, participants: [], tabletop: true }); }
      catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível criar a mesa."); }
    }}>
      <div className="space-y-2">
        <Label htmlFor="new-tabletop-name">Nome do mapa</Label>
        <Input id="new-tabletop-name" value={title} onChange={(event) => setTitle(event.target.value)}
          required maxLength={120} placeholder="Ex.: Invasão ao laboratório" />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="min-h-11" disabled={busy || !title.trim()}>
        {busy ? "Criando…" : "Criar mapa"}
      </Button>
    </form>
  );
}

export function TabletopRoster({
  encounter, uid, host, canInvite, loadCharacters, update,
}: {
  encounter: EncounterDocument;
  uid: string;
  host: boolean;
  canInvite: boolean;
  loadCharacters: () => Promise<EncounterCharacterOption[]>;
  update: (command: TabletopCommand) => Promise<unknown>;
}) {
  const [options, setOptions] = useState<EncounterCharacterOption[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [email, setEmail] = useState("");
  const [characterId, setCharacterId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const started = encounter.state.started;

  useEffect(() => {
    if (started) return;
    let active = true;
    void loadCharacters().then(
      (result) => { if (active) setOptions(result); },
      () => { if (active) setLoadError(true); },
    );
    return () => { active = false; };
  }, [loadCharacters, retry, started]);

  const available = options?.filter(({ id }) => !Object.hasOwn(
    encounter.state.participants, createCharacterEncounterParticipantId(uid, id),
  ));
  const selected = available?.find(({ id }) => characterId === id);
  const vehicles = selected?.vehicles.filter((vehicle) => vehicle.campaignId === undefined) ?? [];
  const submit = async (command: TabletopCommand, success: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try { await update(command); setNotice(success); return true; }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível atualizar a mesa."); return false; }
    finally { setBusy(false); }
  };

  return (
    <section className="space-y-4 rounded-lg border bg-card p-3 sm:p-4" aria-label="Participantes e fichas">
      <div>
        <h3 className="text-sm font-semibold">Participantes e fichas</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {host ? "Convide quem vai jogar. Cada pessoa pode adicionar as próprias fichas e veículos." : "Adicione uma ficha sua e, se quiser, um veículo dela."}
        </p>
      </div>
      {host && canInvite && (
        <form className="space-y-2" onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
          const revoke = button?.value === "revoke";
          if (await submit(
            { type: revoke ? "revoke" : "invite", email },
            revoke ? "Essa conta não tem mais acesso." : "A mesa está disponível para essa conta.",
          )) setEmail("");
        }}>
          <Label htmlFor="tabletop-guest">E-mail do participante</Label>
          <div className="flex flex-wrap gap-2">
            <Input id="tabletop-guest" className="min-w-0 flex-1" autoComplete="off" type="email"
              maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} required />
            <Button type="submit" value="invite" variant="outline" className="min-h-11" disabled={busy || !email.trim()}>
              Compartilhar
            </Button>
          </div>
          {encounter.participantUserIds.some((id) => id !== uid) && (
            <Button type="submit" value="revoke" variant="ghost" className="min-h-11" disabled={busy || !email.trim()}>
              Remover acesso
            </Button>
          )}
        </form>
      )}
      {started ? (
        <p className="text-sm text-muted-foreground">O combate já começou. As fichas desta rodada estão definidas.</p>
      ) : loadError ? (
        <Button type="button" variant="outline" onClick={() => { setLoadError(false); setRetry((value) => value + 1); }}>
          Tentar carregar fichas novamente
        </Button>
      ) : !available ? (
        <p role="status" className="text-sm text-muted-foreground">Carregando suas fichas…</p>
      ) : available.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {options?.length ? "Todas as suas fichas já estão na mesa." : "Você ainda não tem uma ficha. Crie uma na Galeria."}
        </p>
      ) : (
        <form className="space-y-2" onSubmit={async (event) => {
          event.preventDefault();
          if (busy || !selected) return;
          const vehicleAssetId = vehicles.find(({ id }) => id === vehicleId)?.id;
          if (await submit({ type: "add-character", characterId: selected.id, ...(vehicleAssetId ? { vehicleAssetId } : {}) },
            "Ficha adicionada à mesa.")) {
            setCharacterId("");
            setVehicleId("");
          }
        }}>
          <Label htmlFor="tabletop-character">Sua ficha</Label>
          <NativeSelect id="tabletop-character" className="min-h-11" value={selected?.id ?? ""}
            onChange={(event) => { setCharacterId(event.target.value); setVehicleId(""); }}>
            <option value="">Selecione uma ficha</option>
            {available.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </NativeSelect>
          {vehicles.length > 0 && (
            <>
              <Label htmlFor="tabletop-vehicle">Veículo (opcional)</Label>
              <NativeSelect id="tabletop-vehicle" className="min-h-11" value={vehicleId}
                onChange={(event) => setVehicleId(event.target.value)}>
                <option value="">Sem veículo</option>
                {vehicles.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </NativeSelect>
            </>
          )}
          <Button type="submit" className="min-h-11" disabled={busy || !selected}>Adicionar ficha</Button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
      <ul aria-label="Fichas na mesa" className="divide-y text-sm">
        {Object.values(encounter.state.participants).map((participant) => (
          <li key={participant.id} className="break-words py-2">
            {participant.label}{participant.vehicleLabel ? " · " + participant.vehicleLabel : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}
