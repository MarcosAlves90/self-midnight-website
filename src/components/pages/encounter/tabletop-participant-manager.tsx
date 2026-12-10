"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addTabletopAccount, listTabletopAccounts, listTabletopAccountSheets, openTabletopAccountSheet } from "@/lib/tabletop-account-client";
import type { TabletopAccount, TabletopAccountDirectory, TabletopAccountSheet, TabletopAccountSheetView } from "@/lib/tabletop-account-contract";
import { EncounterGmBadge } from "./encounter-gm-badge";

export function TabletopParticipantManager({ encounterId, creatorId, memberIds }: { encounterId: string; creatorId: string; memberIds: readonly string[] }) {
  const searchInput = useId();
  const [name, setName] = useState("");
  const [query, setQuery] = useState({ name: "" });
  const [directory, setDirectory] = useState<{ query: typeof query; encounterId: string; page: TabletopAccountDirectory }>();
  const [directoryError, setDirectoryError] = useState<{ query: typeof query; encounterId: string; message: string }>();
  useEffect(() => {
    let current = true;
    listTabletopAccounts(encounterId, query.name).then(
      (page) => { if (current) setDirectory({ query, encounterId, page }); },
      (cause) => { if (current) setDirectoryError({ query, encounterId, message: cause instanceof Error ? cause.message : "Não foi possível carregar os participantes." }); },
    );
    return () => { current = false; };
  }, [encounterId, query]);
  const directoryPage = directory?.query === query && directory.encounterId === encounterId ? directory.page : undefined;
  const loadError = directoryError?.query === query && directoryError.encounterId === encounterId ? directoryError.message : undefined;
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

  function search(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setQuery({ name: name.trim() });
    setAccount(undefined);
    setSheets(undefined);
    setSheet(undefined);
    setNotice("");
    setError("");
  }

  function select(found: TabletopAccount) {
    setAccount(found);
    setSheets(undefined);
    setSheet(undefined);
    setNotice("");
    setError("");
    setAddedWith(found.member ? { id: found.userId, roster } : undefined);
  }

  function loadMore(cursor: string) {
    void run(async () => {
      const page = await listTabletopAccounts(encounterId, query.name, cursor);
      setDirectory((current) => {
        if (current?.query !== query || current.encounterId !== encounterId) return current;
        const accounts = new Map(current.page.accounts.map((entry) => [entry.userId, entry]));
        for (const entry of page.accounts) accounts.set(entry.userId, entry);
        return { encounterId, query, page: { ...page, accounts: [...accounts.values()]
          .sort((a, b) => a.displayName.localeCompare(b.displayName, "pt-BR") || a.identifier.localeCompare(b.identifier)) } };
      });
    });
  }

  return (
    <section aria-label="Gerenciar participantes" className="space-y-3 rounded-md border p-3">
      <header className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-medium">Gerenciar participantes</h4><EncounterGmBadge />
      </header>
      <form className="space-y-2" onSubmit={search}>
        <Label htmlFor={searchInput}>Buscar pelo nome</Label>
        <div className="flex flex-wrap gap-2">
          <Input id={searchInput} type="search" maxLength={80} autoComplete="off"
            value={name} onChange={(event) => setName(event.target.value)} disabled={pending}
            className="min-h-11 min-w-36 flex-1" />
          <Button type="submit" variant="outline" className="min-h-11" disabled={pending}>Buscar</Button>
        </div>
      </form>
      {loadError ? <p role="alert" className="text-sm text-destructive">{loadError}</p> :
        !directoryPage ? <p role="status" className="text-sm text-muted-foreground">Carregando contas.</p> : (
          <div className="space-y-2">
            {directoryPage.accounts.length ? <ul aria-label="Contas do MidNight" className="max-h-52 space-y-1 overflow-auto">
              {directoryPage.accounts.map((entry) => (
                <li key={entry.userId}>
                  <Button type="button" variant={entry.userId === account?.userId ? "secondary" : "ghost"}
                    aria-pressed={entry.userId === account?.userId} disabled={pending}
                    className="h-auto min-h-11 w-full flex-wrap justify-start gap-1 text-left"
                    onClick={() => select(entry)}>{entry.displayName}
                    <span className="text-xs text-muted-foreground">· {entry.identifier}</span>
                  </Button>
                </li>
              ))}
            </ul> : <p className="text-sm text-muted-foreground">{directoryPage.nextCursor
              ? "Nenhuma conta nesta página. Continue buscando para ver mais."
              : "Nenhuma conta encontrada."}</p>}
            {directoryPage.nextCursor && <Button type="button" variant="outline" disabled={pending}
              className="min-h-11" onClick={() => loadMore(directoryPage.nextCursor!)}>Ver mais contas</Button>}
          </div>
        )}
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
