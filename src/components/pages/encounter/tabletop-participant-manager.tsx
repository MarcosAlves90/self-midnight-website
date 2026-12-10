"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addTabletopAccount, findTabletopAccount, listTabletopAccountSheets, openTabletopAccountSheet } from "@/lib/tabletop-account-client";
import type { TabletopAccount, TabletopAccountSheet, TabletopAccountSheetView } from "@/lib/tabletop-account-contract";
import { EncounterGmBadge } from "./encounter-gm-badge";

export function TabletopParticipantManager({ encounterId, creatorId, memberIds }: { encounterId: string; creatorId: string; memberIds: readonly string[] }) {
  const [email, setEmail] = useState("");
  const [account, setAccount] = useState<TabletopAccount>();
  const [sheets, setSheets] = useState<TabletopAccountSheet[]>();
  const [sheet, setSheet] = useState<TabletopAccountSheetView>();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [addedWith, setAddedWith] = useState<{ id: string; roster: string }>();
  const roster = JSON.stringify(memberIds);
  const member = !!account && (creatorId === account.userId || memberIds.includes(account.userId) ||
    (addedWith?.id === account.userId && addedWith.roster === roster));

  async function run(work: () => Promise<void>) {
    if (pending) return;
    setPending(true);
    setError("");
    setNotice("");
    try { await work(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível concluir esta ação."); }
    finally { setPending(false); }
  }

  function find(event: FormEvent) {
    event.preventDefault();
    if (!email.trim() || pending) return;
    setAccount(undefined);
    setSheets(undefined);
    setSheet(undefined);
    void run(async () => {
      const found = await findTabletopAccount(encounterId, email);
      setAccount(found);
      setAddedWith(found.member ? { id: found.userId, roster } : undefined);
      setEmail("");
    });
  }

  return (
    <section aria-label="Gerenciar participantes" className="space-y-3 rounded-md border p-3">
      <header className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-medium">Gerenciar participantes</h4><EncounterGmBadge />
      </header>
      <form className="space-y-2" onSubmit={find}>
        <Label htmlFor="tabletop-account-email">E-mail exato da conta</Label>
        <div className="flex flex-wrap gap-2">
          <Input id="tabletop-account-email" type="email" maxLength={254} required autoComplete="off"
            value={email} onChange={(event) => setEmail(event.target.value)} disabled={pending}
            className="min-h-11 min-w-36 flex-1" />
          <Button type="submit" variant="outline" className="min-h-11" disabled={pending || !email.trim()}>Buscar conta</Button>
        </div>
      </form>
      {account && (
        <div className="space-y-3">
          <p className="break-words text-sm"><strong>{account.displayName}</strong>
            <span className="text-muted-foreground"> · {account.identifier}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="min-h-11" disabled={pending || member} onClick={() => {
              void run(async () => {
                const added = await addTabletopAccount(encounterId, account.userId);
                setAddedWith({ id: account.userId, roster });
                setNotice(added ? "Participante adicionado. Nenhuma peça foi colocada no mapa." : "Esta conta já tem acesso à mesa.");
              });
            }}>{member ? "Já tem acesso" : "Adicionar participante"}</Button>
            <Button type="button" variant="outline" className="min-h-11" disabled={pending} onClick={() => {
              setSheet(undefined);
              setSheets(undefined);
              void run(async () => setSheets(await listTabletopAccountSheets(encounterId, account.userId)));
            }}>Consultar fichas</Button>
          </div>
        </div>
      )}
      {pending && <p role="status" className="text-sm text-muted-foreground">Aguarde…</p>}
      {notice && <p role="status" className="text-sm">{notice}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {sheets && (
        <section aria-label="Fichas da conta" className="space-y-2">
          <h5 className="text-sm font-medium">Fichas da conta</h5>
          {sheets.length === 0 ? <p className="text-sm text-muted-foreground">Esta conta não tem fichas disponíveis.</p> : (
            <ul className="divide-y">
              {sheets.map((entry) => (
                <li key={entry.characterId} className="flex flex-wrap items-center justify-between gap-2 py-1">
                  <span className="break-all text-sm">{entry.label}</span>
                  <Button type="button" variant="ghost" className="min-h-11" disabled={pending}
                    aria-label={"Abrir ficha de " + entry.label} onClick={() => {
                      setSheet(undefined);
                      void run(async () => setSheet(await openTabletopAccountSheet(encounterId, entry.userId, entry.characterId)));
                    }}>Abrir ficha</Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {sheet && <ReadOnlySheet sheet={sheet} />}
    </section>
  );
}

function ReadOnlySheet({ sheet }: { sheet: TabletopAccountSheetView }) {
  return (
    <article aria-label={sheet.label + " (somente leitura)"} className="space-y-3 rounded-md border p-3 text-sm">
      <div>
        <h5 className="break-words font-semibold">{sheet.label}</h5>
        <p className="text-muted-foreground">Nível de poder {sheet.powerLevel} · Somente leitura</p>
      </div>
      {([["Características", sheet.attributes], ["Defesas", sheet.defenses], ["Perícias", sheet.skills]] as const)
        .filter(([, rows]) => rows.length).map(([heading, rows]) => (
          <section key={heading}>
            <h6 className="font-medium">{heading}</h6>
            <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 break-words">
              {rows.map(({ label, rank }, index) => <div key={index} className="contents capitalize"><dt>{label}</dt><dd>{rank}</dd></div>)}
            </dl>
          </section>
        ))}
      {([["Poderes", sheet.powers], ["Vantagens", sheet.advantages]] as const)
        .filter(([, rows]) => rows.length).map(([heading, rows]) => (
          <section key={heading}><h6 className="font-medium">{heading}</h6><ul>{rows.map((name, index) => <li key={index}>{name}</li>)}</ul></section>
        ))}
    </article>
  );
}
