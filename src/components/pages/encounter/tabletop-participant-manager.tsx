"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { addTabletopAccount, listTabletopAccounts, listTabletopInviteCandidates, listTabletopAccountSheets, openTabletopAccountSheet } from "@/lib/tabletop-account-client";
import type { TabletopAccount, TabletopAccountSheet, TabletopAccountSheetView } from "@/lib/tabletop-account-contract";
import { TabletopAccountPicker } from "./tabletop-account-picker";

export function TabletopParticipantManager({ encounterId, creatorId, memberIds, onAdded }: {
  encounterId: string; creatorId: string; memberIds: readonly string[]; onAdded: () => void;
}) {
  const loadAccounts = useCallback(async (name: string, cursor?: string) => {
    const result = await listTabletopInviteCandidates(encounterId, name, cursor);
    return { ...result, accounts: result.accounts.filter((account) =>
      !account.member && account.userId !== creatorId) };
  }, [encounterId, creatorId]);
  const [open, setOpen] = useState(false);
  const [account, setAccount] = useState<TabletopAccount>();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const member = account && memberIds.includes(account.userId);
  return (
    <>
      <Dialog open={open} onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        setAccount(undefined);
        setError("");
        if (next) setNotice("");
      }}>
        <DialogTrigger asChild><Button type="button" className="min-h-11">Adicionar participante</Button></DialogTrigger>
        <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogTitle>Adicionar participante</DialogTitle>
          <DialogDescription>Procure um jogador pelo nome para liberar seu acesso. Administradores têm acesso pelo cargo quando a mesa permite. Isso não coloca uma peça no mapa.</DialogDescription>
          <TabletopAccountPicker load={loadAccounts} selectedId={account?.userId} disabled={pending}
            onSelect={(found) => { setAccount(found); setError(""); }}
            onSearch={() => { setAccount(undefined); setError(""); }} onEdit={() => { setAccount(undefined); setError(""); }} />
          {account && <p className="break-words text-sm"><strong>{account.displayName}</strong>
            <span className="text-muted-foreground"> · {account.identifier}</span></p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" className="min-h-11" disabled={pending} onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="button" className="min-h-11" disabled={!account || member || pending} onClick={async () => {
              if (!account || member || pending) return;
              setPending(true);
              setError("");
              try {
                const added = await addTabletopAccount(encounterId, account.userId);
                setNotice(added ? account.displayName + " agora tem acesso à mesa." : "Esta conta já tem acesso à mesa.");
                setOpen(false);
                onAdded();
              } catch (cause) {
                setError(cause instanceof Error ? cause.message : "Não foi possível adicionar este participante.");
              } finally {
                setPending(false);
              }
            }}>{pending ? "Adicionando…" : "Confirmar acesso"}</Button>
          </div>
        </DialogContent>
      </Dialog>
      {notice && <p role="status" className="text-sm">{notice}</p>}
    </>
  );
}

/** Sheet inspection is a GM scene tool, not account management. */
export function TabletopSheetLookup({ encounterId }: { encounterId: string }) {
  const load = useCallback((name: string, cursor?: string) => listTabletopAccounts(encounterId, name, cursor), [encounterId]);
  const [account, setAccount] = useState<TabletopAccount>();
  const [sheets, setSheets] = useState<TabletopAccountSheet[]>();
  const [sheet, setSheet] = useState<TabletopAccountSheetView>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const reset = (next?: TabletopAccount) => {
    setAccount(next);
    setSheets(undefined);
    setSheet(undefined);
    setError("");
  };
  async function run(work: () => Promise<void>) {
    if (pending) return;
    setPending(true);
    setError("");
    try { await work(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível consultar a ficha."); }
    finally { setPending(false); }
  }
  return (
    <section aria-label="Consultar fichas" className="space-y-2">
      <TabletopAccountPicker load={load} selectedId={account?.userId} disabled={pending}
        onSelect={reset} onSearch={() => reset()} onEdit={() => reset()} />
      {account && <Button variant="outline" className="min-h-11" disabled={pending} onClick={() => {
        setSheet(undefined);
        setSheets(undefined);
        void run(async () => setSheets(await listTabletopAccountSheets(encounterId, account.userId)));
      }}>Ver fichas de {account.displayName}</Button>}
      {pending && <p role="status" className="text-sm text-muted-foreground">Carregando fichas.</p>}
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
