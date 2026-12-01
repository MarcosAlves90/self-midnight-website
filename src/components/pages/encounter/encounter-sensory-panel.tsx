"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import React, { useEffect, useState } from "react";
import { EncounterSensoryActionFields } from "./encounter-sensory-action-fields";
import type { SensoryEncounterCommand } from "@/modules/encounter-session-state/application/sensory-encounter-command";
import { Button } from "@/components/ui/button";
import type { EncounterSensoryOptions } from "@/modules/encounter-session-state/application/execute-sensory-contact";
import type { SensoryReceiptView } from "@/modules/encounter-session-state/application/sensory-private-receipt";
import type { EncounterDocument, EncounterRepository } from "@/services/repository/encounter-repo";

type Props = {
  encounter: EncounterDocument;
  userId: string;
  repository: Pick<EncounterRepository, "listSensoryActionOptions" | "listSensoryReceipts" | "executeSensoryAction">;
};

const field = "min-h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm";
const contactLabels = {
  surface: "Pensamentos superficiais", personal: "Pensamentos pessoais", memory: "Memórias",
  subconscious: "Subconsciente", resisted: "O alvo resistiu",
};

function resultText({ outcome }: SensoryReceiptView) {
  switch (outcome.kind) {
    case "communication": return outcome.text;
    case "comprehend": return outcome.interpretable ? "A opção da ficha permite este uso." : "A opção da ficha não permite este uso.";
    case "mind-reading": return contactLabels[outcome.contact];
    case "observation": return ({
      detected: "Você notou um sinal, sem localizar sua origem com precisão.",
      pinpointed: "O sentido conseguiu localizar a origem.",
      unconfirmed: "Não foi possível confirmar uma origem.", concealed: "O sentido escolhido não detectou a origem.",
    })[outcome.result];
    case "sustained-effect": return outcome.status === "active" ? "Efeito mantido." : "Efeito encerrado.";
    case "illusion": return outcome.recognition === "recognized" ? "A ilusão foi reconhecida." : "A ilusão não foi reconhecida.";
  }
}

export function EncounterSensoryPanel({ encounter, userId, repository }: Props) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<EncounterSensoryOptions>();
  const [chosenActor, setChosenActor] = useState("");
  const [powerId, setPowerId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [message, setMessage] = useState("");
  const [accepts, setAccepts] = useState(false);
  const [language, setLanguage] = useState(false);
  const [channel, setChannel] = useState<"clear" | "blocked" | "unknown">("unknown");
  const [scale, setScale] = useState<"regional" | "planetary" | "same-plane" | undefined>();
  const [direction, setDirection] = useState<"speaking" | "understanding" | "reading">("understanding");
  const [hasLanguage, setHasLanguage] = useState(false);
  const [inbox, setInbox] = useState<{ version: number; views: readonly SensoryReceiptView[] }>();
  const [fresh, setFresh] = useState<SensoryReceiptView>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [inboxError, setInboxError] = useState(false);

  const { id, version, state, adminId, participantUserIds, status } = encounter;
  const canManage = adminId === userId;
  const canReceive = canManage || participantUserIds.includes(userId);
  const links = Object.values(state.participants).filter((part) => part.kind !== "object" && part.characterId);
  const actorId = chosenActor || state.activeParticipantId || "";
  const optionsCurrent = options?.actorId === actorId && options.encounterVersion === version;
  const sources = optionsCurrent ? options.powers : [];
  const source = sources.find((row) => row.powerId === powerId);
  const views = inbox?.version === version ? inbox.views : [];
  const receiptList = fresh && fresh.encounterVersion > version ? [fresh, ...views] : views;

  useEffect(() => {
    if (!open || !canReceive || version < 1) return;
    let disposed = false;
    const versions = Array.from({ length: Math.min(version, 15) }, (_, index) => version - index);
    void repository.listSensoryReceipts(id, versions).then(
      (rows) => { if (!disposed) { setInbox({ version, views: rows }); setInboxError(false); } },
      () => { if (!disposed) { setInbox(undefined); setInboxError(true); } },
    );
    return () => { disposed = true; };
  }, [canReceive, id, open, repository, version]);

  if (!canReceive || !state.started) return null;
  const resetContact = () => { setTargetId(""); setAccepts(false); setLanguage(false); setChannel("unknown"); setScale(undefined); };
  const load = async () => {
    setBusy(true);
    setError(undefined);
    setOptions(undefined);
    setPowerId("");
    try { setOptions(await repository.listSensoryActionOptions(id, actorId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível consultar a ficha."); }
    finally { setBusy(false); }
  };
  const submit = async (command?: SensoryEncounterCommand) => {
    if (!source || !canManage || (!command && source.effect !== "comunicacao" && source.effect !== "compreender")) return;
    setBusy(true);
    setError(undefined);
    const common = { actorId, powerId: source.powerId, expectedVersion: version };
    try {
      const saved = await repository.executeSensoryAction(id, command ?? (source.effect === "comunicacao"
        ? { ...common, kind: "communicate", targetId, message, accepts, sharedLanguage: language, channel,
          ...(scale ? { scale } : {}) }
        : { ...common, kind: "interpret", languageDirection: direction, subjectHasLanguage: hasLanguage }));
      setFresh(saved);
      setMessage("");
      setOptions(undefined);
      resetContact();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível registrar esta ação.");
    } finally { setBusy(false); }
  };

  return <details className="min-w-0 rounded-md border px-3 py-2" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-sm font-medium">Sentidos e mensagens privadas</summary>
    <div className="mt-3 grid min-w-0 gap-4">
      {canManage && status === "active" && links.length > 0 && <form className="grid min-w-0 gap-3"
        onSubmit={(event) => { event.preventDefault(); if (!busy) void submit(); }}>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <label className="grid min-w-0 gap-1 text-sm">Quem usa o poder
            <NativeSelect className={field} value={actorId} disabled={busy} onChange={({ target }) => {
              setChosenActor(target.value); setOptions(undefined); setPowerId(""); setMessage(""); setError(undefined); resetContact();
            }}>
              <option value="">Selecione</option>
              {links.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </NativeSelect>
          </label>
          <Button type="button" variant="outline" disabled={!actorId || busy} onClick={() => void load()}>Consultar ficha</Button>
        </div>
        {optionsCurrent && (
          sources.length ? <label className="grid min-w-0 gap-1 text-sm">Poder
            <NativeSelect className={field} value={powerId} disabled={busy} onChange={({ target }) => {
              setPowerId(target.value); setMessage(""); resetContact();
            }}>
              <option value="">Selecione</option>
              {sources.map((row) => <option key={row.powerId} value={row.powerId}>{row.name} · {row.rank}</option>)}
            </NativeSelect>
          </label> : <p className="text-sm text-muted-foreground">Nenhuma opção sensorial automatizada está disponível nesta ficha.</p>
        )}
        {source?.effect === "comunicacao" && <>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1 text-sm">Destinatário
              <NativeSelect className={field} value={targetId} onChange={({ target }) => { setTargetId(target.value); setAccepts(false); }}>
                <option value="">Selecione</option>
                {links.filter((item) => item.id !== actorId).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </NativeSelect>
            </label>
            <label className="grid min-w-0 gap-1 text-sm">Canal de comunicação
              <NativeSelect className={field} value={channel} onChange={({ target }) =>
                setChannel(target.value === "clear" ? "clear" : target.value === "blocked" ? "blocked" : "unknown")}>
                <option value="unknown">Ainda não confirmado</option>
                <option value="clear">Disponível</option><option value="blocked">Bloqueado</option>
              </NativeSelect>
            </label>
          </div>
          {source.rank >= 3 && <label className="grid gap-1 text-sm">Alcance confirmado na cena
            <NativeSelect className={field} value={scale ?? ""} onChange={({ target }) => {
              switch (target.value) {
                case "regional": case "planetary": case "same-plane": setScale(target.value); break;
                default: setScale(undefined);
              }
            }}>
              <option value="">Ainda não confirmado</option>
              <option value="regional">Dentro da região</option>
              <option value="planetary">No mesmo planeta</option>
              <option value="same-plane">No mesmo plano</option>
            </NativeSelect>
          </label>}
          <label className="flex items-start gap-2 text-sm"><Checkbox checked={accepts} onCheckedChange={(state) => setAccepts((state === true))} />
            O destinatário aceita o contato.</label>
          <label className="flex items-start gap-2 text-sm"><Checkbox checked={language} onCheckedChange={(state) => setLanguage((state === true))} />
            Eles falam um idioma em comum.</label>
          <label className="grid min-w-0 gap-1 text-sm">Mensagem privada
            <Textarea className={field + " min-h-20 py-2"} maxLength={1000} value={message} onChange={({ target }) => setMessage(target.value)} />
          </label>
          <Button type="submit" disabled={busy || !targetId || !message.trim() || !accepts || channel !== "clear"}>Enviar mensagem</Button>
        </>}
        {source?.effect === "compreender" && <>
          <label className="grid gap-1 text-sm">O que o personagem tenta fazer
            <NativeSelect className={field} value={direction} onChange={({ target }) =>
              setDirection(target.value === "reading" ? "reading" : target.value === "speaking" ? "speaking" : "understanding")}>
              <option value="understanding">Compreender</option><option value="speaking">Falar</option><option value="reading">Ler</option>
            </NativeSelect>
          </label>
          <label className="flex items-start gap-2 text-sm"><Checkbox checked={hasLanguage} onCheckedChange={(state) => setHasLanguage((state === true))} />
            O interlocutor usa um idioma.</label>
          <Button type="submit" disabled={busy}>Verificar compreensão</Button>
        </>}
        {source && <EncounterSensoryActionFields key={actorId + ":" + source.powerId}
          effect={source.effect} powerId={source.powerId} actorId={actorId} version={version} rank={source.rank} senseId={source.senseId}
          participants={links} busy={busy} onSend={(command) => { if (!busy) void submit(command); }} />}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </form>}
      <section aria-label="Resultados privados" className="grid min-w-0 gap-2 border-t pt-3">
        <h3 className="text-sm font-medium">Para você</h3>
        {inboxError && <p role="alert" className="text-sm text-destructive">Não foi possível consultar os resultados privados.</p>}
        {receiptList.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum resultado privado recente.</p> : (
          <ul className="divide-y rounded-md border" aria-live="polite">
            {receiptList.map((row) => <li key={row.encounterVersion} className="min-w-0 px-3 py-2">
              <p className="text-xs text-muted-foreground">{state.participants[row.actorId]?.label ?? "Personagem"}</p>
              <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{resultText(row)}</p>
            </li>)}
          </ul>
        )}
      </section>
    </div>
  </details>;
}
