"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { EncounterGmBadge } from "./encounter-gm-badge";
import { getEncounterParticipantRole } from "./encounter-ui";
import { createCharacterEncounterParticipantId } from "@/modules/encounter-state";
import type {
  CreateEncounterInput, EncounterCharacterOption, EncounterDocument, TabletopCommand, TabletopGuest, TabletopSheetOffer,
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
        <Label htmlFor="new-tabletop-name">Nome da mesa</Label>
        <Input id="new-tabletop-name" value={title} onChange={(event) => setTitle(event.target.value)}
          required maxLength={120} placeholder="Ex.: Invasão ao laboratório" />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="min-h-11" disabled={busy || !title.trim()}>
        {busy ? "Criando…" : "Criar mesa"}
      </Button>
    </form>
  );
}

export function TabletopRoster({
  encounter, uid, host, canInvite, loadCharacters, loadGuests, loadOffers, update,
}: {
  encounter: EncounterDocument;
  uid: string;
  host: boolean;
  canInvite: boolean;
  loadCharacters: () => Promise<EncounterCharacterOption[]>;
  loadGuests: () => Promise<TabletopGuest[]>;
  loadOffers: () => Promise<TabletopSheetOffer[]>;
  update: (command: TabletopCommand) => Promise<unknown>;
}) {
  const [options, setOptions] = useState<EncounterCharacterOption[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [guests, setGuests] = useState<TabletopGuest[] | null>(null);
  const [guestError, setGuestError] = useState(false);
  const [guestRetry, setGuestRetry] = useState(0);
  const [offers, setOffers] = useState<TabletopSheetOffer[] | null>(null);
  const [offerError, setOfferError] = useState(false);
  const [offerRetry, setOfferRetry] = useState(0);
  const [offerChoice, setOfferChoice] = useState("");
  const [email, setEmail] = useState("");
  const [characterId, setCharacterId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [objectName, setObjectName] = useState("");
  const [objectMaterial, setObjectMaterial] = useState<Extract<TabletopCommand, { type: "add-object" }>["material"]>("wood");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const started = encounter.state.started;
  const guestKey = JSON.stringify(encounter.participantUserIds);
  useEffect(() => {
    if (!host || !canInvite) return;
    let active = true;
    void loadGuests().then(
      (result) => {
        if (!active) return;
        setGuests(result);
        setGuestError(false);
      },
      () => { if (active) setGuestError(true); },
    );
    return () => { active = false; };
  }, [host, canInvite, loadGuests, guestKey, guestRetry]);

  useEffect(() => {
    if (!canInvite) return;
    let active = true;
    void loadOffers().then(
      (rows) => { if (active) { setOffers(rows); setOfferError(false); } },
      () => { if (active) { setOffers(null); setOfferError(true); } },
    );
    return () => { active = false; };
  }, [canInvite, loadOffers, encounter.version, offerRetry]);

  useEffect(() => {
    let active = true;
    void loadCharacters().then(
      (result) => { if (active) setOptions(result); },
      () => { if (active) setLoadError(true); },
    );
    return () => { active = false; };
  }, [loadCharacters, retry]);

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
          {host ? "Convide quem vai jogar e escolha as fichas que o grupo disponibilizou para esta mesa." : "Adicione uma ficha sua ou disponibilize-a para o mestre escolher."}
        </p>
      </div>
      {started && <p className="text-sm text-muted-foreground">Novas fichas entram na cena sem interromper o combate.</p>}
      {loadError ? (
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
            started ? "Ficha adicionada à cena, fora do combate." : "Ficha adicionada à mesa.")) {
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
      {host && canInvite && (
        <form className="space-y-2" onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          if (await submit({ type: "invite", email }, "A mesa está disponível para essa conta.")) setEmail("");
        }}>
          <div className="flex flex-wrap items-center gap-2">
            <Label htmlFor="tabletop-guest">E-mail do participante</Label>
            <EncounterGmBadge />
          </div>
          <div className="flex flex-wrap gap-2">
            <Input id="tabletop-guest" className="min-w-0 flex-1" autoComplete="off" type="email"
              maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} required />
            <Button type="submit" variant="outline" className="min-h-11" disabled={busy || !email.trim()}>
              Compartilhar
            </Button>
          </div>
        </form>
      )}
      {host && canInvite && (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-medium">Pessoas com acesso</h4>
            <EncounterGmBadge />
          </div>
          {guestError ? (
            <Button type="button" variant="outline" className="min-h-11"
              onClick={() => { setGuestError(false); setGuestRetry((value) => value + 1); }}>
              Tentar carregar a lista novamente
            </Button>
          ) : guests === null ? (
            <p className="text-sm text-muted-foreground" role="status">Carregando acessos…</p>
          ) : (
            <ul aria-label="Contas convidadas" className="divide-y text-sm">
              {guests.filter(({ userId }) => encounter.participantUserIds.includes(userId)).map(({ userId, label }) => (
                <li key={userId} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 break-words">{label}</span>
                  <Button type="button" variant="ghost" className="min-h-11" disabled={busy}
                    aria-label={"Remover acesso de " + label}
                    onClick={() => void submit({ type: "revoke", userId }, "Essa conta não tem mais acesso.")}>
                    Remover acesso
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {guests && !guestError && encounter.participantUserIds.every((id) => id === uid) && (
            <p className="text-sm text-muted-foreground">Só você tem acesso por enquanto.</p>
          )}
        </div>
      )}
      {canInvite && (
        <div className="space-y-2 rounded-md border p-3">
          <h4 className="text-sm font-medium">{host ? "Fichas disponíveis ao mestre" : "Fichas que você disponibilizou"}</h4>
          {offerError ? (
            <Button type="button" variant="outline" onClick={() => setOfferRetry((value) => value + 1)}>
              Recarregar fichas compartilhadas
            </Button>
          ) : !offers ? <p role="status" className="text-sm text-muted-foreground">Carregando fichas compartilhadas.</p> : host ? (
            offers.filter((offer) => offer.userId !== uid && !Object.hasOwn(encounter.state.participants,
              createCharacterEncounterParticipantId(offer.userId, offer.characterId))).length === 0
              ? <p className="text-sm text-muted-foreground">Nenhum jogador disponibilizou uma ficha para você ainda.</p>
              : <ul className="space-y-2">
                  {offers.filter((offer) => offer.userId !== uid && !Object.hasOwn(encounter.state.participants,
                    createCharacterEncounterParticipantId(offer.userId, offer.characterId))).map((offer) => (
                    <li key={createCharacterEncounterParticipantId(offer.userId, offer.characterId)}
                      className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm">{offer.label} <span className="text-muted-foreground">
                        ({guests?.find(({ userId }) => userId === offer.userId)?.label ?? "Jogador"})
                      </span></span>
                      <Button type="button" variant="outline" className="min-h-11" disabled={busy}
                        aria-label={`Adicionar ${offer.label} à mesa`}
                        onClick={() => void submit({ type: "add-offered-sheet", userId: offer.userId, characterId: offer.characterId },
                          started ? "Ficha adicionada à cena, fora do combate." : "Ficha adicionada à mesa.")}>Adicionar ficha</Button>
                    </li>
                  ))}
                </ul>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Só o mestre vê esta lista. Você continua sendo o titular da ficha.</p>
              {offers.filter((offer) => offer.userId === uid).map((offer) => (
                <div key={offer.characterId} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm">{offer.label}</span>
                  <Button type="button" variant="ghost" disabled={busy} aria-label={`Retirar autorização de ${offer.label}`}
                    onClick={() => void submit({ type: "withdraw-sheet", characterId: offer.characterId }, "Autorização retirada.")}>
                    Retirar
                  </Button>
                </div>
              ))}
              <form className="space-y-2" onSubmit={async (event) => {
                event.preventDefault();
                if (busy || !offerChoice || !available?.some(({ id }) => id === offerChoice)) return;
                if (await submit({ type: "offer-sheet", characterId: offerChoice }, "Ficha disponível para o mestre nesta mesa."))
                  setOfferChoice("");
              }}>
                <Label htmlFor="tabletop-sheet-offer">Disponibilizar uma ficha ao mestre</Label>
                <NativeSelect id="tabletop-sheet-offer" className="min-h-11" value={offerChoice}
                  onChange={(event) => setOfferChoice(event.target.value)}>
                  <option value="">Selecione uma ficha</option>
                  {available?.filter(({ id }) => !offers.some((offer) => offer.characterId === id)).map(({ id, label }) =>
                    <option key={id} value={id}>{label}</option>)}
                </NativeSelect>
                <Button type="submit" variant="outline" className="min-h-11" disabled={busy || !offerChoice}>Disponibilizar ficha</Button>
              </form>
            </>
          )}
        </div>
      )}
      {host && (
        <details className="rounded-md border p-3">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">Adicionar objeto à cena</summary>
          <form className="space-y-2" onSubmit={async (event) => {
            event.preventDefault();
            if (busy || !objectName.trim()) return;
            if (await submit({ type: "add-object", label: objectName, material: objectMaterial },
              "Objeto adicionado em Peças fora do mapa.")) setObjectName("");
          }}>
            <Label htmlFor="tabletop-object-name">Nome do objeto</Label>
            <Input id="tabletop-object-name" maxLength={80} required placeholder="Ex.: Caixote" value={objectName}
              onChange={(event) => setObjectName(event.target.value)} />
            <Label htmlFor="tabletop-object-material">Material</Label>
            <NativeSelect id="tabletop-object-material" className="min-h-11" value={objectMaterial}
              onChange={(event) => setObjectMaterial(event.target.value as typeof objectMaterial)}>
              <option value="wood">Madeira</option>
              <option value="stone">Pedra</option>
              <option value="glass">Vidro</option>
              <option value="steel">Aço</option>
              <option value="rope">Corda</option>
              <option value="reinforced-concrete">Concreto armado</option>
            </NativeSelect>
            <Button type="submit" variant="outline" className="min-h-11" disabled={busy || !objectName.trim()}>Adicionar objeto</Button>
          </form>
        </details>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
      <div className="grid gap-3">
        {(["own", "other"] as const).map((group) => {
          const participants = Object.values(encounter.state.participants).filter((participant) =>
            participant.kind !== "object" &&
            (getEncounterParticipantRole(participant, uid) === "own") === (group === "own"),
          );
          if (group === "other" && participants.length === 0) return null;
          const label = group === "own" ? "Minhas fichas" : "Outros participantes";
          return (
            <div key={group} className="space-y-1">
              <h4 className="text-sm font-medium">{label}</h4>
              {participants.length === 0 ? (
                <p className="text-sm text-muted-foreground">Você ainda não adicionou uma ficha nesta mesa.</p>
              ) : (
                <ul aria-label={label} className="divide-y text-sm">
                  {participants.map((participant) => (
                    <li key={participant.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 break-words py-2">
                      <span>{participant.label}{participant.vehicleLabel ? " · " + participant.vehicleLabel : ""}</span>
                      {group === "own" && <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">Sua ficha</span>}
                      {participant.npcCampaignId && <span className="rounded-md border px-1.5 py-0.5 text-xs font-medium text-muted-foreground">NPC</span>}
                      {started && participant.sceneOnly && (
                        <>
                          <span className="text-xs text-muted-foreground">Fora do combate</span>
                          {host && participant.initiativeProfile && (
                            <Button type="button" variant="outline" className="min-h-11" disabled={busy}
                              aria-label={`Colocar ${participant.label} no combate`}
                              onClick={() => void submit({
                                type: "join-combat", participantId: participant.id, expectedVersion: encounter.version,
                              }, encounter.state.surpriseRound ? "Iniciativa rolada. A ficha entra na rodada normal." : "Iniciativa rolada. A ficha entra na ordem sem interromper o turno atual.")}>
                              Entrar no combate
                            </Button>
                          )}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
